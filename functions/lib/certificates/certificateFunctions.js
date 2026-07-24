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
exports.saveCertificatePlaceholders = exports.uploadCertificateTemplate = exports.queueCertEmails = exports.verifyCertificate = exports.generateCertificates = void 0;
const https_1 = require("firebase-functions/v2/https");
const admin_1 = require("../shared/admin");
const utils_1 = require("../shared/utils");
const crypto = __importStar(require("crypto"));
const pdf_lib_1 = require("pdf-lib");
const QRCode = __importStar(require("qrcode"));
const canvas_1 = require("@napi-rs/canvas");
const PUBLIC_APP_URL = process.env.NEXT_PUBLIC_PUBLIC_APP_URL || "https://iic-events.web.app";
const MAX_BATCH_SIZE = 50; // Process 50 certs per call
// ── generateCertificates ──────────────────────────────────────────────────────
exports.generateCertificates = (0, https_1.onCall)({
    enforceAppCheck: false,
    region: "us-central1",
    timeoutSeconds: 540, // 9 min
    memory: "2GiB",
}, async (request) => {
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
    // Load event
    const eventSnap = await admin_1.db.collection("events").doc(eventId).get();
    if (!eventSnap.exists)
        throw new https_1.HttpsError("not-found", "Event not found.");
    const event = eventSnap.data();
    // Load certificate template
    const templateSnap = await admin_1.db
        .collection("certificateTemplates")
        .doc(eventId)
        .get();
    if (!templateSnap.exists) {
        throw new https_1.HttpsError("not-found", "No certificate template found for this event. Upload a template first.");
    }
    const template = templateSnap.data();
    // Download template image from Storage
    const bucket = admin_1.storage.bucket();
    const templatePath = template.templateUrl.replace(`https://storage.googleapis.com/${bucket.name}/`, "");
    const [templateBuffer] = await bucket.file(templatePath).download();
    const templateBase64 = `data:image/png;base64,${templateBuffer.toString("base64")}`;
    // Get PRESENT attendees without certificates
    const attSnap = await admin_1.db
        .collection("attendance")
        .where("eventId", "==", eventId)
        .where("status", "==", "PRESENT")
        .get();
    const existingCertSnap = await admin_1.db
        .collection("certificates")
        .where("eventId", "==", eventId)
        .where("generatedStatus", "==", "YES")
        .get();
    const existingUserIds = new Set(existingCertSnap.docs.map((d) => d.data().userId));
    const eligibleAttendance = attSnap.docs
        .map((d) => d.data())
        .filter((d) => !existingUserIds.has(d.userId));
    if (eligibleAttendance.length === 0) {
        return {
            success: true,
            generated: 0,
            message: "All present attendees already have certificates.",
        };
    }
    // Load user data for eligible attendees
    const userIds = eligibleAttendance.map((a) => a.userId);
    const userMap = {};
    for (const batch of chunkArray(userIds, 30)) {
        const usersSnap = await admin_1.db.collection("users").where("uid", "in", batch).get();
        for (const doc of usersSnap.docs) {
            const u = doc.data();
            userMap[u.uid] = { name: u.name, email: u.email };
        }
    }
    let generated = 0;
    for (const att of eligibleAttendance.slice(0, MAX_BATCH_SIZE)) {
        const user = userMap[att.userId];
        if (!user)
            continue;
        const regSnap = await admin_1.db
            .collection("registrations")
            .where("eventId", "==", eventId)
            .where("userId", "==", att.userId)
            .where("status", "==", "ACTIVE")
            .limit(1)
            .get();
        if (regSnap.empty)
            continue;
        const reg = regSnap.docs[0].data();
        // Generate certificate PDF
        const certId = (0, utils_1.generateId)();
        const verificationToken = crypto.randomBytes(32).toString("hex");
        const certNumber = generateCertNumber(eventId);
        const verifyUrl = `${PUBLIC_APP_URL}/verify?token=${verificationToken}`;
        try {
            const pdfBytes = await buildCertificatePdf({
                templateBase64,
                studentName: user.name,
                eventName: event.title,
                eventDate: event.eventDate?.toDate()?.toLocaleDateString("en-IN", {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                }) || "",
                certNumber,
                verifyUrl,
                placeholders: template.placeholders,
            });
            // Upload PDF to Storage
            const pdfPath = `certificates/${eventId}/${certId}.pdf`;
            const pdfFile = bucket.file(pdfPath);
            await pdfFile.save(Buffer.from(pdfBytes), {
                contentType: "application/pdf",
                metadata: { userId: att.userId },
            });
            const [signedUrl] = await pdfFile.getSignedUrl({
                action: "read",
                expires: Date.now() + 365 * 24 * 60 * 60 * 1000, // 1 year
            });
            // Save certificate document
            const certDoc = {
                certificateId: certId,
                registrationId: reg.registrationId,
                eventId,
                userId: att.userId,
                studentName: user.name,
                certificateNumber: certNumber,
                verificationToken,
                certificateUrl: signedUrl,
                generatedStatus: "YES",
                emailSent: "NO",
                issuedAt: admin_1.Timestamp.now(),
            };
            await admin_1.db.collection("certificates").doc(certId).set(certDoc);
            generated++;
        }
        catch (err) {
            console.error(`[cert] Failed to generate for ${user.email}:`, err);
        }
    }
    await (0, utils_1.logAdminAction)(request.auth.uid, request.auth.token.email || "", `Generated ${generated} certificates for event ${eventId}`, eventId, "certificate");
    return {
        success: true,
        generated,
        total: eligibleAttendance.length,
        message: `Generated ${generated} certificates.`,
    };
});
// ── verifyCertificate (public HTTP) ──────────────────────────────────────────
exports.verifyCertificate = (0, https_1.onRequest)({ region: "us-central1", cors: true }, async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Content-Type", "application/json");
    const token = req.query.token;
    const certId = req.query.id;
    if (!token && !certId) {
        res.status(400).json({
            success: false,
            verified: false,
            message: "Missing token or certificate ID.",
        });
        return;
    }
    try {
        let certSnap;
        if (token) {
            const snap = await admin_1.db
                .collection("certificates")
                .where("verificationToken", "==", token)
                .where("generatedStatus", "==", "YES")
                .limit(1)
                .get();
            certSnap = snap.docs[0] || null;
        }
        else {
            const snap = await admin_1.db.collection("certificates").doc(certId).get();
            certSnap =
                snap.exists && snap.data()?.generatedStatus === "YES" ? snap : null;
        }
        if (!certSnap) {
            res.status(404).json({
                success: false,
                verified: false,
                status: "INVALID",
                message: "Certificate not found or invalid. This certificate may not exist or has been revoked.",
            });
            return;
        }
        const cert = certSnap.data();
        // Get event details
        const eventSnap = await admin_1.db.collection("events").doc(cert.eventId).get();
        const event = eventSnap.data();
        res.status(200).json({
            success: true,
            verified: true,
            status: "VERIFIED",
            message: "This certificate is valid and verified.",
            certificate: {
                certificate_id: cert.certificateNumber,
                student_name: cert.studentName,
                event_name: event?.title || "",
                event_date: event?.eventDate?.toDate()?.toLocaleDateString("en-IN") || "",
                venue: event?.venue || "",
                issue_date: cert.issuedAt?.toDate()?.toISOString() || "",
                certificate_url: cert.certificateUrl,
            },
        });
    }
    catch (err) {
        console.error("[verify] Error:", err);
        res.status(500).json({
            success: false,
            verified: false,
            message: "Verification failed due to a server error.",
        });
    }
});
// ── queueCertEmails ───────────────────────────────────────────────────────────
exports.queueCertEmails = (0, https_1.onCall)({ enforceAppCheck: false, region: "us-central1" }, async (request) => {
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
    // Find certificates that are generated but not yet queued/sent
    const certsSnap = await admin_1.db
        .collection("certificates")
        .where("eventId", "==", eventId)
        .where("generatedStatus", "==", "YES")
        .where("emailSent", "==", "NO")
        .get();
    if (certsSnap.empty) {
        return { success: true, queued: 0, message: "No certificates to queue." };
    }
    const batch = admin_1.db.batch();
    let queued = 0;
    for (const certDoc of certsSnap.docs) {
        const cert = certDoc.data();
        const queueId = (0, utils_1.generateId)();
        batch.set(admin_1.db.collection("emailQueue").doc(queueId), {
            queueId,
            certificateId: cert.certificateId,
            userId: cert.userId,
            eventId,
            status: "PENDING",
            createdAt: admin_1.Timestamp.now(),
            sentAt: null,
            retryCount: 0,
        });
        // Mark certificate as QUEUED
        batch.update(certDoc.ref, { emailSent: "QUEUED" });
        queued++;
    }
    await batch.commit();
    return {
        success: true,
        queued,
        message: `${queued} emails queued for sending.`,
    };
});
// ── uploadCertificateTemplate ─────────────────────────────────────────────────
exports.uploadCertificateTemplate = (0, https_1.onCall)({ enforceAppCheck: false, region: "us-central1", timeoutSeconds: 120 }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError("unauthenticated", "Authentication required.");
    }
    const role = request.auth.token.role;
    if (!["admin", "super_admin"].includes(role)) {
        throw new https_1.HttpsError("permission-denied", "Admin access required.");
    }
    const { eventId, fileBase64, mimeType } = request.data;
    if (!eventId)
        throw new https_1.HttpsError("invalid-argument", "eventId is required.");
    if (!fileBase64)
        throw new https_1.HttpsError("invalid-argument", "File data is required.");
    const allowedMimes = ["image/png", "image/jpeg"];
    if (!allowedMimes.includes(mimeType)) {
        throw new https_1.HttpsError("invalid-argument", "Template must be PNG or JPEG.");
    }
    const buffer = Buffer.from(fileBase64, "base64");
    if (buffer.length > 10 * 1024 * 1024) {
        throw new https_1.HttpsError("invalid-argument", "Template exceeds 10 MB limit.");
    }
    const ext = mimeType.split("/")[1];
    const filename = `certificate-templates/${eventId}/template.${ext}`;
    const file = admin_1.storage.bucket().file(filename);
    await file.save(buffer, { contentType: mimeType });
    const templateUrl = `https://storage.googleapis.com/${admin_1.storage.bucket().name}/${filename}`;
    // Save/update template document (preserve placeholders if exist)
    const existingSnap = await admin_1.db
        .collection("certificateTemplates")
        .doc(eventId)
        .get();
    const existingPlaceholders = existingSnap.data()?.placeholders || {};
    await admin_1.db.collection("certificateTemplates").doc(eventId).set({
        eventId,
        templateUrl,
        placeholders: existingPlaceholders,
        uploadedAt: admin_1.Timestamp.now(),
    }, { merge: true });
    return { success: true, templateUrl, message: "Template uploaded successfully." };
});
// ── saveCertificatePlaceholders ───────────────────────────────────────────────
exports.saveCertificatePlaceholders = (0, https_1.onCall)({ enforceAppCheck: false, region: "us-central1" }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError("unauthenticated", "Authentication required.");
    }
    const role = request.auth.token.role;
    if (!["admin", "super_admin"].includes(role)) {
        throw new https_1.HttpsError("permission-denied", "Admin access required.");
    }
    const { eventId, placeholders } = request.data;
    if (!eventId)
        throw new https_1.HttpsError("invalid-argument", "eventId is required.");
    await admin_1.db.collection("certificateTemplates").doc(eventId).update({
        placeholders,
        updatedAt: admin_1.Timestamp.now(),
    });
    return { success: true, message: "Placeholders saved successfully." };
});
async function buildCertificatePdf(opts) {
    const { templateBase64, studentName, eventName, eventDate, certNumber, verifyUrl, placeholders, } = opts;
    // 1. Load template onto canvas to get dimensions
    const templateImg = await (0, canvas_1.loadImage)(templateBase64);
    const W = templateImg.width;
    const H = templateImg.height;
    // 2. Draw template + text on canvas
    const canvas = (0, canvas_1.createCanvas)(W, H);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(templateImg, 0, 0, W, H);
    // 3. Render text placeholders
    const textMap = {
        student_name: studentName,
        event_name: eventName,
        event_date: eventDate,
        cert_number: certNumber,
    };
    for (const [key, config] of Object.entries(placeholders)) {
        if (key === "qr_code")
            continue;
        if (!config)
            continue;
        const pc = config;
        const text = textMap[key] || "";
        if (!text)
            continue;
        ctx.font = `${pc.fontSize || 24}px "${pc.fontFamily || "Poppins"}"`;
        ctx.fillStyle = pc.fontColor || "#000000";
        ctx.textAlign = pc.alignment || "center";
        ctx.fillText(text, pc.x, pc.y);
    }
    // 4. Render QR code
    if (placeholders.qr_code) {
        const qrConfig = placeholders.qr_code;
        const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
            width: qrConfig.width,
            margin: 1,
            errorCorrectionLevel: "H",
        });
        const qrImg = await (0, canvas_1.loadImage)(qrDataUrl);
        ctx.drawImage(qrImg, qrConfig.x - qrConfig.width / 2, qrConfig.y - qrConfig.height / 2, qrConfig.width, qrConfig.height);
    }
    // 5. Get canvas PNG bytes
    const pngBuffer = canvas.toBuffer("image/png");
    // 6. Embed PNG into a PDF document
    const pdfDoc = await pdf_lib_1.PDFDocument.create();
    const pngImage = await pdfDoc.embedPng(pngBuffer);
    const { width: pngW, height: pngH } = pngImage;
    // Use landscape A4 if certificate is wider than tall, else portrait
    const isLandscape = pngW > pngH;
    const page = pdfDoc.addPage(isLandscape ? [841.89, 595.28] : [595.28, 841.89]);
    const { width: pageW, height: pageH } = page.getSize();
    page.drawImage(pngImage, {
        x: 0,
        y: 0,
        width: pageW,
        height: pageH,
    });
    // 7. Serialize PDF
    return pdfDoc.save();
}
// ── Helpers ───────────────────────────────────────────────────────────────────
function generateCertNumber(eventId) {
    const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
    return `IIC-${date}-${rand}`;
}
function chunkArray(arr, size) {
    const chunks = [];
    for (let i = 0; i < arr.length; i += size) {
        chunks.push(arr.slice(i, i + size));
    }
    return chunks;
}
//# sourceMappingURL=certificateFunctions.js.map