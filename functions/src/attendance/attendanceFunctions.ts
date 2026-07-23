import { onCall, HttpsError } from "firebase-functions/v2/https";
import { db, Timestamp } from "../shared/admin";
import { generateId, logAdminAction } from "../shared/utils";
import {
  AttendanceDoc,
  AttendanceStatus,
  ToggleAttendanceRequest,
} from "../shared/types";
import * as XLSX from "xlsx";
import { parse } from "csv-parse/sync";

// ── toggleAttendance ──────────────────────────────────────────────────────────

export const toggleAttendance = onCall(
  { enforceAppCheck: false, region: "us-central1" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Authentication required.");
    }
    const role = request.auth.token.role as string;
    if (!["admin", "super_admin"].includes(role)) {
      throw new HttpsError("permission-denied", "Admin access required.");
    }

    const { attendanceId, status } = request.data as ToggleAttendanceRequest;

    if (!attendanceId) {
      throw new HttpsError("invalid-argument", "attendanceId is required.");
    }
    if (!["PRESENT", "ABSENT"].includes(status)) {
      throw new HttpsError("invalid-argument", "status must be PRESENT or ABSENT.");
    }

    const attRef = db.collection("attendance").doc(attendanceId);
    const attSnap = await attRef.get();
    if (!attSnap.exists) {
      throw new HttpsError("not-found", "Attendance record not found.");
    }

    await attRef.update({
      status,
      updatedAt: Timestamp.now(),
      updatedBy: request.auth.uid,
    });

    return { success: true, message: `Attendance marked as ${status}.` };
  }
);

// ── uploadAttendance (bulk CSV/XLSX via base64) ────────────────────────────────

export const uploadAttendance = onCall(
  {
    enforceAppCheck: false,
    region: "us-central1",
    timeoutSeconds: 300,
    memory: "512MiB",
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Authentication required.");
    }
    const role = request.auth.token.role as string;
    if (!["admin", "super_admin"].includes(role)) {
      throw new HttpsError("permission-denied", "Admin access required.");
    }

    const {
      eventId,
      fileBase64,
      fileExt,
    } = request.data as {
      eventId: string;
      fileBase64: string;
      fileExt: string;
    };

    if (!eventId) throw new HttpsError("invalid-argument", "eventId is required.");
    if (!fileBase64) throw new HttpsError("invalid-argument", "File data is required.");

    const validExts = ["csv", "txt", "xlsx", "xls"];
    const ext = fileExt?.toLowerCase();
    if (!validExts.includes(ext)) {
      throw new HttpsError(
        "invalid-argument",
        "Invalid file type. Allowed: csv, txt, xlsx, xls."
      );
    }

    // Decode base64
    const buffer = Buffer.from(fileBase64, "base64");
    if (buffer.length > 5 * 1024 * 1024) {
      throw new HttpsError("invalid-argument", "File exceeds 5 MB limit.");
    }

    // Verify event exists
    const eventSnap = await db.collection("events").doc(eventId).get();
    if (!eventSnap.exists) {
      throw new HttpsError("not-found", "Event not found.");
    }

    // ── Parse file → extract emails ───────────────────────────────────────────
    let emails: string[] = [];

    if (ext === "xlsx" || ext === "xls") {
      const workbook = XLSX.read(buffer, { type: "buffer" });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows: string[][] = XLSX.utils.sheet_to_json(sheet, { header: 1 });
      emails = extractEmailsFromRows(rows);
    } else {
      // CSV / TXT
      const content = buffer.toString("utf-8");
      let rows: string[][];
      try {
        rows = parse(content, { skip_empty_lines: true }) as string[][];
      } catch {
        // Fallback: split by newline
        rows = content.split("\n").map((line) => line.split(","));
      }
      emails = extractEmailsFromRows(rows);
    }

    if (emails.length === 0) {
      throw new HttpsError(
        "invalid-argument",
        "No valid email addresses found in the uploaded file."
      );
    }

    // ── Find matching registrations ────────────────────────────────────────────
    // Step 1: look up user IDs from emails
    const userSnaps = await Promise.all(
      chunk(emails, 30).map((batch) =>
        db.collection("users").where("email", "in", batch).get()
      )
    );

    const userIdMap: Record<string, string> = {}; // email → uid
    for (const snap of userSnaps) {
      for (const doc of snap.docs) {
        const data = doc.data();
        userIdMap[data.email.toLowerCase()] = data.uid;
      }
    }

    const matchedUids = Object.values(userIdMap);
    if (matchedUids.length === 0) {
      return {
        success: true,
        matchedCount: 0,
        totalEmails: emails.length,
        message: "No matching users found for the provided emails.",
      };
    }

    // Step 2: find attendance records for this event + those users
    const attSnaps = await Promise.all(
      chunk(matchedUids, 30).map((batch) =>
        db
          .collection("attendance")
          .where("eventId", "==", eventId)
          .where("userId", "in", batch)
          .get()
      )
    );

    const attDocs = attSnaps.flatMap((s) => s.docs);

    if (attDocs.length === 0) {
      return {
        success: true,
        matchedCount: 0,
        totalEmails: emails.length,
        message: "No registrations found for the provided emails.",
      };
    }

    // Step 3: bulk update all matched attendance records in a batch
    const batchSize = 400; // Firestore batch limit is 500
    let matchedCount = 0;

    for (const chunk_ of chunk(attDocs, batchSize)) {
      const writeBatch = db.batch();
      for (const doc of chunk_) {
        writeBatch.update(doc.ref, {
          status: "PRESENT" as AttendanceStatus,
          updatedAt: Timestamp.now(),
          updatedBy: request.auth.uid,
        });
        matchedCount++;
      }
      await writeBatch.commit();
    }

    await logAdminAction(
      request.auth.uid,
      request.auth.token.email || "",
      `Uploaded attendance for event ${eventId}: ${matchedCount}/${emails.length} matched`,
      eventId,
      "attendance"
    );

    return {
      success: true,
      totalEmails: emails.length,
      matchedCount,
      message: `Attendance updated: ${matchedCount} of ${emails.length} emails matched.`,
    };
  }
);

// ── exportAttendance ──────────────────────────────────────────────────────────

export const exportAttendance = onCall(
  { enforceAppCheck: false, region: "us-central1" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Authentication required.");
    }
    const role = request.auth.token.role as string;
    if (!["admin", "super_admin"].includes(role)) {
      throw new HttpsError("permission-denied", "Admin access required.");
    }

    const { eventId } = request.data as { eventId: string };
    if (!eventId) throw new HttpsError("invalid-argument", "eventId is required.");

    // Get all attendance for this event
    const attSnap = await db
      .collection("attendance")
      .where("eventId", "==", eventId)
      .get();

    const userIds = [...new Set(attSnap.docs.map((d) => d.data().userId))];

    // Fetch user details
    const userMap: Record<string, { name: string; email: string }> = {};
    for (const batch of chunk(userIds, 30)) {
      const snap = await db
        .collection("users")
        .where("uid", "in", batch)
        .get();
      for (const doc of snap.docs) {
        const u = doc.data();
        userMap[u.uid] = { name: u.name, email: u.email };
      }
    }

    const rows = attSnap.docs.map((doc) => {
      const d = doc.data();
      const user = userMap[d.userId] || { name: "Unknown", email: d.userId };
      return {
        Name: user.name,
        Email: user.email,
        Status: d.status,
        UpdatedAt: d.updatedAt?.toDate()?.toISOString() || "",
      };
    });

    // Build CSV
    const headers = Object.keys(rows[0] || { Name: "", Email: "", Status: "", UpdatedAt: "" });
    const csv =
      headers.join(",") +
      "\n" +
      rows
        .map((r) =>
          headers.map((h) => `"${String((r as any)[h]).replace(/"/g, '""')}"`).join(",")
        )
        .join("\n");

    return { success: true, csv, count: rows.length };
  }
);

// ── Helpers ───────────────────────────────────────────────────────────────────

function extractEmailsFromRows(rows: any[][]): string[] {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const emails = new Set<string>();
  for (const row of rows) {
    for (const cell of row) {
      const val = String(cell || "").trim().toLowerCase();
      if (emailRegex.test(val)) {
        emails.add(val);
      }
    }
  }
  return [...emails];
}

function chunk<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}
