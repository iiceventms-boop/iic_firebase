import { onCall, onRequest, HttpsError } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { db, storage, Timestamp } from "../shared/admin";
import { generateId, logAdminAction } from "../shared/utils";
import {
  CertificateDoc,
  CertificateTemplateDoc,
  GenerateCertificatesRequest,
  QueueCertEmailsRequest,
} from "../shared/types";
import * as crypto from "crypto";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import * as QRCode from "qrcode";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import * as path from "path";
import * as fs from "fs";

const PUBLIC_APP_URL = process.env.NEXT_PUBLIC_PUBLIC_APP_URL || "https://iic-events.web.app";
const MAX_BATCH_SIZE = 50; // Process 50 certs per call

// ── generateCertificates ──────────────────────────────────────────────────────

export const generateCertificates = onCall(
  {
    enforceAppCheck: false,
    region: "us-central1",
    timeoutSeconds: 540, // 9 min
    memory: "2GiB",
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Authentication required.");
    }
    const role = request.auth.token.role as string;
    if (!["admin", "super_admin"].includes(role)) {
      throw new HttpsError("permission-denied", "Admin access required.");
    }

    const { eventId } = request.data as GenerateCertificatesRequest;
    if (!eventId) throw new HttpsError("invalid-argument", "eventId is required.");

    // Load event
    const eventSnap = await db.collection("events").doc(eventId).get();
    if (!eventSnap.exists) throw new HttpsError("not-found", "Event not found.");
    const event = eventSnap.data()!;

    // Load certificate template
    const templateSnap = await db
      .collection("certificateTemplates")
      .doc(eventId)
      .get();
    if (!templateSnap.exists) {
      throw new HttpsError(
        "not-found",
        "No certificate template found for this event. Upload a template first."
      );
    }
    const template = templateSnap.data() as CertificateTemplateDoc;

    // Download template image from Storage
    const bucket = storage.bucket();
    const templatePath = template.templateUrl.replace(
      `https://storage.googleapis.com/${bucket.name}/`,
      ""
    );
    const [templateBuffer] = await bucket.file(templatePath).download();
    const templateBase64 = `data:image/png;base64,${templateBuffer.toString("base64")}`;

    // Get PRESENT attendees without certificates
    const attSnap = await db
      .collection("attendance")
      .where("eventId", "==", eventId)
      .where("status", "==", "PRESENT")
      .get();

    const existingCertSnap = await db
      .collection("certificates")
      .where("eventId", "==", eventId)
      .where("generatedStatus", "==", "YES")
      .get();

    const existingUserIds = new Set(
      existingCertSnap.docs.map((d) => d.data().userId)
    );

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
    const userMap: Record<string, { name: string; email: string }> = {};
    for (const batch of chunkArray(userIds, 30)) {
      const usersSnap = await db.collection("users").where("uid", "in", batch).get();
      for (const doc of usersSnap.docs) {
        const u = doc.data();
        userMap[u.uid] = { name: u.name, email: u.email };
      }
    }

    let generated = 0;

    for (const att of eligibleAttendance.slice(0, MAX_BATCH_SIZE)) {
      const user = userMap[att.userId];
      if (!user) continue;

      const regSnap = await db
        .collection("registrations")
        .where("eventId", "==", eventId)
        .where("userId", "==", att.userId)
        .where("status", "==", "ACTIVE")
        .limit(1)
        .get();

      if (regSnap.empty) continue;
      const reg = regSnap.docs[0].data();

      // Generate certificate PDF
      const certId = generateId();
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
        const certDoc: CertificateDoc = {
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
          issuedAt: Timestamp.now(),
        };

        await db.collection("certificates").doc(certId).set(certDoc);
        generated++;
      } catch (err) {
        console.error(`[cert] Failed to generate for ${user.email}:`, err);
      }
    }

    await logAdminAction(
      request.auth.uid,
      request.auth.token.email || "",
      `Generated ${generated} certificates for event ${eventId}`,
      eventId,
      "certificate"
    );

    return {
      success: true,
      generated,
      total: eligibleAttendance.length,
      message: `Generated ${generated} certificates.`,
    };
  }
);

// ── verifyCertificate (public HTTP) ──────────────────────────────────────────

export const verifyCertificate = onRequest(
  { region: "us-central1", cors: true },
  async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Content-Type", "application/json");

    const token = req.query.token as string;
    const certId = req.query.id as string;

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
        const snap = await db
          .collection("certificates")
          .where("verificationToken", "==", token)
          .where("generatedStatus", "==", "YES")
          .limit(1)
          .get();
        certSnap = snap.docs[0] || null;
      } else {
        const snap = await db.collection("certificates").doc(certId).get();
        certSnap =
          snap.exists && snap.data()?.generatedStatus === "YES" ? snap : null;
      }

      if (!certSnap) {
        res.status(404).json({
          success: false,
          verified: false,
          status: "INVALID",
          message:
            "Certificate not found or invalid. This certificate may not exist or has been revoked.",
        });
        return;
      }

      const cert = certSnap.data() as CertificateDoc;

      // Get event details
      const eventSnap = await db.collection("events").doc(cert.eventId).get();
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
    } catch (err) {
      console.error("[verify] Error:", err);
      res.status(500).json({
        success: false,
        verified: false,
        message: "Verification failed due to a server error.",
      });
    }
  }
);

// ── queueCertEmails ───────────────────────────────────────────────────────────

export const queueCertEmails = onCall(
  { enforceAppCheck: false, region: "us-central1" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Authentication required.");
    }
    const role = request.auth.token.role as string;
    if (!["admin", "super_admin"].includes(role)) {
      throw new HttpsError("permission-denied", "Admin access required.");
    }

    const { eventId } = request.data as QueueCertEmailsRequest;
    if (!eventId) throw new HttpsError("invalid-argument", "eventId is required.");

    // Find certificates that are generated but not yet queued/sent
    const certsSnap = await db
      .collection("certificates")
      .where("eventId", "==", eventId)
      .where("generatedStatus", "==", "YES")
      .where("emailSent", "==", "NO")
      .get();

    if (certsSnap.empty) {
      return { success: true, queued: 0, message: "No certificates to queue." };
    }

    const batch = db.batch();
    let queued = 0;

    for (const certDoc of certsSnap.docs) {
      const cert = certDoc.data() as CertificateDoc;
      const queueId = generateId();

      batch.set(db.collection("emailQueue").doc(queueId), {
        queueId,
        certificateId: cert.certificateId,
        userId: cert.userId,
        eventId,
        status: "PENDING",
        createdAt: Timestamp.now(),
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
  }
);

// ── uploadCertificateTemplate ─────────────────────────────────────────────────

export const uploadCertificateTemplate = onCall(
  { enforceAppCheck: false, region: "us-central1", timeoutSeconds: 120 },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Authentication required.");
    }
    const role = request.auth.token.role as string;
    if (!["admin", "super_admin"].includes(role)) {
      throw new HttpsError("permission-denied", "Admin access required.");
    }

    const { eventId, fileBase64, mimeType } = request.data as {
      eventId: string;
      fileBase64: string;
      mimeType: string;
    };

    if (!eventId) throw new HttpsError("invalid-argument", "eventId is required.");
    if (!fileBase64) throw new HttpsError("invalid-argument", "File data is required.");

    const allowedMimes = ["image/png", "image/jpeg"];
    if (!allowedMimes.includes(mimeType)) {
      throw new HttpsError("invalid-argument", "Template must be PNG or JPEG.");
    }

    const buffer = Buffer.from(fileBase64, "base64");
    if (buffer.length > 10 * 1024 * 1024) {
      throw new HttpsError("invalid-argument", "Template exceeds 10 MB limit.");
    }

    const ext = mimeType.split("/")[1];
    const filename = `certificate-templates/${eventId}/template.${ext}`;
    const file = storage.bucket().file(filename);
    await file.save(buffer, { contentType: mimeType });

    const templateUrl = `https://storage.googleapis.com/${storage.bucket().name}/${filename}`;

    // Save/update template document (preserve placeholders if exist)
    const existingSnap = await db
      .collection("certificateTemplates")
      .doc(eventId)
      .get();
    const existingPlaceholders = existingSnap.data()?.placeholders || {};

    await db.collection("certificateTemplates").doc(eventId).set(
      {
        eventId,
        templateUrl,
        placeholders: existingPlaceholders,
        uploadedAt: Timestamp.now(),
      },
      { merge: true }
    );

    return { success: true, templateUrl, message: "Template uploaded successfully." };
  }
);

// ── saveCertificatePlaceholders ───────────────────────────────────────────────

export const saveCertificatePlaceholders = onCall(
  { enforceAppCheck: false, region: "us-central1" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Authentication required.");
    }
    const role = request.auth.token.role as string;
    if (!["admin", "super_admin"].includes(role)) {
      throw new HttpsError("permission-denied", "Admin access required.");
    }

    const { eventId, placeholders } = request.data as {
      eventId: string;
      placeholders: CertificateTemplateDoc["placeholders"];
    };

    if (!eventId) throw new HttpsError("invalid-argument", "eventId is required.");

    await db.collection("certificateTemplates").doc(eventId).update({
      placeholders,
      updatedAt: Timestamp.now(),
    });

    return { success: true, message: "Placeholders saved successfully." };
  }
);

// ── PDF Generation Helper ─────────────────────────────────────────────────────

interface PdfBuildOptions {
  templateBase64: string;
  studentName: string;
  eventName: string;
  eventDate: string;
  certNumber: string;
  verifyUrl: string;
  placeholders: CertificateTemplateDoc["placeholders"];
}

async function buildCertificatePdf(opts: PdfBuildOptions): Promise<Uint8Array> {
  const {
    templateBase64,
    studentName,
    eventName,
    eventDate,
    certNumber,
    verifyUrl,
    placeholders,
  } = opts;

  // 1. Load template onto canvas to get dimensions
  const templateImg = await loadImage(templateBase64);
  const W = templateImg.width;
  const H = templateImg.height;

  // 2. Draw template + text on canvas
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(templateImg, 0, 0, W, H);

  // 3. Render text placeholders
  const textMap: Record<string, string> = {
    student_name: studentName,
    event_name: eventName,
    event_date: eventDate,
    cert_number: certNumber,
  };

  for (const [key, config] of Object.entries(placeholders)) {
    if (key === "qr_code") continue;
    if (!config) continue;
    const pc = config as {
      x: number;
      y: number;
      fontSize?: number;
      fontColor?: string;
      alignment?: string;
      fontFamily?: string;
    };
    const text = textMap[key] || "";
    if (!text) continue;

    ctx.font = `${pc.fontSize || 24}px "${pc.fontFamily || "Poppins"}"`;
    ctx.fillStyle = pc.fontColor || "#000000";
    ctx.textAlign = (pc.alignment as CanvasTextAlign) || "center";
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
    const qrImg = await loadImage(qrDataUrl);
    ctx.drawImage(
      qrImg,
      qrConfig.x - qrConfig.width / 2,
      qrConfig.y - qrConfig.height / 2,
      qrConfig.width,
      qrConfig.height
    );
  }

  // 5. Get canvas PNG bytes
  const pngBuffer = canvas.toBuffer("image/png");

  // 6. Embed PNG into a PDF document
  const pdfDoc = await PDFDocument.create();
  const pngImage = await pdfDoc.embedPng(pngBuffer);
  const { width: pngW, height: pngH } = pngImage;

  // Use landscape A4 if certificate is wider than tall, else portrait
  const isLandscape = pngW > pngH;
  const page = pdfDoc.addPage(
    isLandscape ? [841.89, 595.28] : [595.28, 841.89]
  );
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

function generateCertNumber(eventId: string): string {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `IIC-${date}-${rand}`;
}

function chunkArray<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}
