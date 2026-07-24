"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.exportAttendance = exports.uploadAttendance = exports.toggleAttendance = void 0;
const https_1 = require("firebase-functions/v2/https");
const admin_1 = require("../shared/admin");
const utils_1 = require("../shared/utils");
const XLSX = __importStar(require("xlsx"));
const sync_1 = require("csv-parse/sync");
// ── toggleAttendance ──────────────────────────────────────────────────────────
exports.toggleAttendance = (0, https_1.onCall)({ enforceAppCheck: false, region: "us-central1" }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError("unauthenticated", "Authentication required.");
    }
    const role = request.auth.token.role;
    if (!["admin", "super_admin"].includes(role)) {
        throw new https_1.HttpsError("permission-denied", "Admin access required.");
    }
    const { attendanceId, status } = request.data;
    if (!attendanceId) {
        throw new https_1.HttpsError("invalid-argument", "attendanceId is required.");
    }
    if (!["PRESENT", "ABSENT"].includes(status)) {
        throw new https_1.HttpsError("invalid-argument", "status must be PRESENT or ABSENT.");
    }
    const attRef = admin_1.db.collection("attendance").doc(attendanceId);
    const attSnap = await attRef.get();
    if (!attSnap.exists) {
        throw new https_1.HttpsError("not-found", "Attendance record not found.");
    }
    await attRef.update({
        status,
        updatedAt: admin_1.Timestamp.now(),
        updatedBy: request.auth.uid,
    });
    return { success: true, message: `Attendance marked as ${status}.` };
});
// ── uploadAttendance (bulk CSV/XLSX via base64) ────────────────────────────────
exports.uploadAttendance = (0, https_1.onCall)({
    enforceAppCheck: false,
    region: "us-central1",
    timeoutSeconds: 300,
    memory: "512MiB",
}, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError("unauthenticated", "Authentication required.");
    }
    const role = request.auth.token.role;
    if (!["admin", "super_admin"].includes(role)) {
        throw new https_1.HttpsError("permission-denied", "Admin access required.");
    }
    const { eventId, fileBase64, fileExt, } = request.data;
    if (!eventId)
        throw new https_1.HttpsError("invalid-argument", "eventId is required.");
    if (!fileBase64)
        throw new https_1.HttpsError("invalid-argument", "File data is required.");
    const validExts = ["csv", "txt", "xlsx", "xls"];
    const ext = fileExt?.toLowerCase();
    if (!validExts.includes(ext)) {
        throw new https_1.HttpsError("invalid-argument", "Invalid file type. Allowed: csv, txt, xlsx, xls.");
    }
    // Decode base64
    const buffer = Buffer.from(fileBase64, "base64");
    if (buffer.length > 5 * 1024 * 1024) {
        throw new https_1.HttpsError("invalid-argument", "File exceeds 5 MB limit.");
    }
    // Verify event exists
    const eventSnap = await admin_1.db.collection("events").doc(eventId).get();
    if (!eventSnap.exists) {
        throw new https_1.HttpsError("not-found", "Event not found.");
    }
    // ── Parse file → extract emails ───────────────────────────────────────────
    let emails = [];
    if (ext === "xlsx" || ext === "xls") {
        const workbook = XLSX.read(buffer, { type: "buffer" });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });
        emails = extractEmailsFromRows(rows);
    }
    else {
        // CSV / TXT
        const content = buffer.toString("utf-8");
        let rows;
        try {
            rows = (0, sync_1.parse)(content, { skip_empty_lines: true });
        }
        catch {
            // Fallback: split by newline
            rows = content.split("\n").map((line) => line.split(","));
        }
        emails = extractEmailsFromRows(rows);
    }
    if (emails.length === 0) {
        throw new https_1.HttpsError("invalid-argument", "No valid email addresses found in the uploaded file.");
    }
    // ── Find matching registrations ────────────────────────────────────────────
    // Step 1: look up user IDs from emails
    const userSnaps = await Promise.all(chunk(emails, 30).map((batch) => admin_1.db.collection("users").where("email", "in", batch).get()));
    const userIdMap = {}; // email → uid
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
    const attSnaps = await Promise.all(chunk(matchedUids, 30).map((batch) => admin_1.db
        .collection("attendance")
        .where("eventId", "==", eventId)
        .where("userId", "in", batch)
        .get()));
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
        const writeBatch = admin_1.db.batch();
        for (const doc of chunk_) {
            writeBatch.update(doc.ref, {
                status: "PRESENT",
                updatedAt: admin_1.Timestamp.now(),
                updatedBy: request.auth.uid,
            });
            matchedCount++;
        }
        await writeBatch.commit();
    }
    await (0, utils_1.logAdminAction)(request.auth.uid, request.auth.token.email || "", `Uploaded attendance for event ${eventId}: ${matchedCount}/${emails.length} matched`, eventId, "attendance");
    return {
        success: true,
        totalEmails: emails.length,
        matchedCount,
        message: `Attendance updated: ${matchedCount} of ${emails.length} emails matched.`,
    };
});
// ── exportAttendance ──────────────────────────────────────────────────────────
exports.exportAttendance = (0, https_1.onCall)({ enforceAppCheck: false, region: "us-central1" }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError("unauthenticated", "Authentication required.");
    }
    const role = request.auth.token.role;
    if (!["admin", "super_admin"].includes(role)) {
        throw new https_1.HttpsError("permission-denied", "Admin access required.");
    }
    const { eventId } = request.data;
    if (!eventId)
        throw new https_1.HttpsError("invalid-argument", "eventId is required.");
    // Get all attendance for this event
    const attSnap = await admin_1.db
        .collection("attendance")
        .where("eventId", "==", eventId)
        .get();
    const userIds = [...new Set(attSnap.docs.map((d) => d.data().userId))];
    // Fetch user details
    const userMap = {};
    for (const batch of chunk(userIds, 30)) {
        const snap = await admin_1.db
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
    const csv = headers.join(",") +
        "\n" +
        rows
            .map((r) => headers.map((h) => `"${String(r[h]).replace(/"/g, '""')}"`).join(","))
            .join("\n");
    return { success: true, csv, count: rows.length };
});
// ── Helpers ───────────────────────────────────────────────────────────────────
function extractEmailsFromRows(rows) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const emails = new Set();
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
function chunk(arr, size) {
    const chunks = [];
    for (let i = 0; i < arr.length; i += size) {
        chunks.push(arr.slice(i, i + size));
    }
    return chunks;
}
//# sourceMappingURL=attendanceFunctions.js.map