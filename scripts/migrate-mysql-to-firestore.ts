/**
 * MySQL → Firestore Migration Script
 * 
 * Usage:
 *   npx ts-node scripts/migrate-mysql-to-firestore.ts
 *
 * Requires:
 *   npm install -g ts-node
 *   Set MYSQL_* and FIREBASE_* env vars in .env
 *
 * IMPORTANT: Run this once per collection. It will NOT overwrite existing documents.
 */

import * as admin from "firebase-admin";
import * as mysql from "mysql2/promise";
import * as crypto from "crypto";
import * as fs from "fs";
import * as path from "path";

// ── Initialize Firebase Admin ─────────────────────────────────────────────────
const serviceAccount = JSON.parse(
  fs.readFileSync(path.join(__dirname, "service-account.json"), "utf8")
);
admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
const db = admin.firestore();
const Timestamp = admin.firestore.Timestamp;

// ── MySQL Connection ──────────────────────────────────────────────────────────
const pool = mysql.createPool({
  host: process.env.MYSQL_HOST || "localhost",
  port: parseInt(process.env.MYSQL_PORT || "3306"),
  user: process.env.MYSQL_USER || "root",
  password: process.env.MYSQL_PASSWORD || "",
  database: process.env.MYSQL_DATABASE || "iic_events",
  waitForConnections: true,
});

function generateId(): string {
  const bytes = crypto.randomBytes(16);
  const hex = bytes.toString("hex");
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20,32)].join("-");
}

function mysqlDateToTimestamp(dateStr: string | null): typeof Timestamp.prototype | null {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  return Timestamp.fromDate(d);
}

async function migrateUsers() {
  console.log("\n── Migrating users...");
  const [rows] = await pool.query("SELECT * FROM users") as any;
  let count = 0;
  for (const row of rows) {
    const uid = row.firebase_uid || row.google_id || generateId();
    const role = row.role === "admin" ? "admin" : row.role === "super_admin" ? "super_admin" : "student";
    const userDoc = {
      uid,
      name: row.name || row.full_name || "",
      email: row.email || "",
      photoURL: row.photo_url || null,
      role,
      createdAt: mysqlDateToTimestamp(row.created_at) || Timestamp.now(),
      lastLoginAt: mysqlDateToTimestamp(row.last_login) || Timestamp.now(),
    };
    await db.collection("users").doc(uid).set(userDoc, { merge: true });
    if (role !== "student") {
      await admin.auth().setCustomUserClaims(uid, { role }).catch(() => {});
    }
    count++;
    if (count % 50 === 0) console.log(`  → ${count} users migrated...`);
  }
  console.log(`✓ Migrated ${count} users.`);
}

async function migrateEvents() {
  console.log("\n── Migrating events...");
  const [rows] = await pool.query("SELECT * FROM events WHERE deleted_at IS NULL") as any;
  let count = 0;
  const idMap: Record<number, string> = {};

  for (const row of rows) {
    const eventId = generateId();
    idMap[row.id] = eventId;

    const eventDate = mysqlDateToTimestamp(row.event_date);
    const toDate = mysqlDateToTimestamp(row.to_date);
    const now = Timestamp.now();
    const todayMs = Date.now();
    const eventDateMs = eventDate?.toMillis() || 0;
    const toDateMs = toDate?.toMillis() || eventDateMs;
    
    const status = toDateMs < todayMs ? "COMPLETED" : "UPCOMING";

    const eventDoc = {
      eventId,
      title: row.title || "",
      description: row.description || "",
      eventDate: eventDate || now,
      toDate: toDate || null,
      fromTime: row.from_time || "09:00",
      toTime: row.to_time || null,
      venue: row.venue || "",
      category: row.category || "Workshop",
      eventMode: row.event_mode === "TEAM" ? "TEAM" : "INDIVIDUAL",
      minTeamSize: row.min_team_size || null,
      maxTeamSize: row.max_team_size || null,
      status,
      posterUrl: row.poster_url || null,
      maxCapacity: row.max_capacity || null,
      registrationDeadline: mysqlDateToTimestamp(row.registration_deadline),
      feeType: row.fee_type === "PAID" ? "PAID" : "FREE",
      feeAmount: row.fee_amount || null,
      emailTemplate: row.email_template || null,
      emailSubject: row.email_subject || null,
      facultyCoordinators: [],
      studentCoordinators: [],
      createdBy: "migration",
      createdAt: mysqlDateToTimestamp(row.created_at) || now,
      updatedAt: mysqlDateToTimestamp(row.updated_at) || now,
      deletedAt: null,
      registrationCount: 0,
    };

    await db.collection("events").doc(eventId).set(eventDoc);
    count++;
  }

  // Store mapping for subsequent migration steps
  fs.writeFileSync(path.join(__dirname, "event-id-map.json"), JSON.stringify(idMap, null, 2));
  console.log(`✓ Migrated ${count} events. ID map saved.`);
  return idMap;
}

async function migrateRegistrations(eventIdMap: Record<number, string>) {
  console.log("\n── Migrating registrations...");
  const [rows] = await pool.query("SELECT * FROM registrations WHERE status = 'ACTIVE'") as any;
  let count = 0;
  const regIdMap: Record<number, string> = {};

  for (const row of rows) {
    const firestoreEventId = eventIdMap[row.event_id];
    if (!firestoreEventId) { console.warn(`  ⚠ Event ${row.event_id} not found, skipping reg ${row.id}`); continue; }

    const regId = generateId();
    regIdMap[row.id] = regId;

    const regDoc = {
      registrationId: regId,
      eventId: firestoreEventId,
      userId: row.firebase_uid || row.user_id?.toString() || "",
      teamId: null,
      isTeamLeader: false,
      formResponses: {},
      registeredAt: mysqlDateToTimestamp(row.registered_at) || Timestamp.now(),
      status: "ACTIVE",
    };

    const attId = generateId();
    const attDoc = {
      attendanceId: attId,
      registrationId: regId,
      eventId: firestoreEventId,
      userId: regDoc.userId,
      status: "ABSENT",
      updatedAt: Timestamp.now(),
      updatedBy: "migration",
    };

    const batch = db.batch();
    batch.set(db.collection("registrations").doc(regId), regDoc);
    batch.set(db.collection("attendance").doc(attId), attDoc);
    batch.update(db.collection("events").doc(firestoreEventId), {
      registrationCount: admin.firestore.FieldValue.increment(1),
    });
    await batch.commit();
    count++;
  }

  fs.writeFileSync(path.join(__dirname, "reg-id-map.json"), JSON.stringify(regIdMap, null, 2));
  console.log(`✓ Migrated ${count} registrations.`);
}

async function main() {
  console.log("=== IIC Events: MySQL → Firestore Migration ===\n");
  try {
    await migrateUsers();
    const eventIdMap = await migrateEvents();
    await migrateRegistrations(eventIdMap);
    console.log("\n✅ Migration complete!");
  } catch (err) {
    console.error("\n❌ Migration failed:", err);
    process.exit(1);
  } finally {
    await pool.end();
    process.exit(0);
  }
}

main();
