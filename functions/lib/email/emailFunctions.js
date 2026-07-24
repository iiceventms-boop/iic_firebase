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
exports.sendRegistrationEmail = exports.processCertEmailQueue = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const firestore_1 = require("firebase-functions/v2/firestore");
const admin_1 = require("../shared/admin");
const nodemailer = __importStar(require("nodemailer"));
const SMTP_HOST = process.env.SMTP_HOST || "smtp.gmail.com";
const SMTP_PORT = parseInt(process.env.SMTP_PORT || "587");
const SMTP_USERNAME = process.env.SMTP_USERNAME || "";
const SMTP_PASSWORD = process.env.SMTP_PASSWORD || "";
const SMTP_FROM_NAME = process.env.SMTP_FROM_NAME || "IIC Innovation Cell, VIT Vellore";
const MAX_RETRY = 3;
const BATCH_SIZE = 50;
function getTransporter() {
    return nodemailer.createTransport({
        host: SMTP_HOST,
        port: SMTP_PORT,
        secure: false,
        auth: {
            user: SMTP_USERNAME,
            pass: SMTP_PASSWORD,
        },
    });
}
// ── processCertEmailQueue (Scheduled: every 1 minute) ─────────────────────────
exports.processCertEmailQueue = (0, scheduler_1.onSchedule)({
    schedule: "every 1 minutes",
    region: "us-central1",
    timeoutSeconds: 540,
    memory: "512MiB",
}, async () => {
    const snap = await admin_1.db
        .collection("emailQueue")
        .where("status", "==", "PENDING")
        .orderBy("createdAt", "asc")
        .limit(BATCH_SIZE)
        .get();
    if (snap.empty) {
        console.log("[emailQueue] No pending emails.");
        return;
    }
    const transporter = getTransporter();
    let sent = 0;
    let failed = 0;
    for (const queueDoc of snap.docs) {
        const queue = queueDoc.data();
        try {
            // Load certificate
            const certSnap = await admin_1.db
                .collection("certificates")
                .doc(queue.certificateId)
                .get();
            if (!certSnap.exists) {
                await queueDoc.ref.update({ status: "FAILED" });
                failed++;
                continue;
            }
            const cert = certSnap.data();
            // Load user
            const userSnap = await admin_1.db.collection("users").doc(queue.userId).get();
            if (!userSnap.exists) {
                await queueDoc.ref.update({ status: "FAILED" });
                failed++;
                continue;
            }
            const user = userSnap.data();
            // Load event
            const eventSnap = await admin_1.db.collection("events").doc(queue.eventId).get();
            const event = eventSnap.data();
            // Build email HTML
            const emailHtml = buildCertificateEmailHtml({
                studentName: user.name,
                eventName: event?.title || "the event",
                certNumber: cert.certificateNumber,
                certUrl: cert.certificateUrl || "",
                verificationToken: cert.verificationToken,
            });
            // Send email
            await transporter.sendMail({
                from: `"${SMTP_FROM_NAME}" <${SMTP_USERNAME}>`,
                to: user.email,
                subject: `Your Certificate from IIC VIT — ${event?.title || ""}`,
                html: emailHtml,
            });
            // Update statuses
            const batch = admin_1.db.batch();
            batch.update(queueDoc.ref, {
                status: "SENT",
                sentAt: admin_1.Timestamp.now(),
            });
            batch.update(admin_1.db.collection("certificates").doc(cert.certificateId), {
                emailSent: "YES",
            });
            await batch.commit();
            sent++;
        }
        catch (err) {
            console.error(`[emailQueue] Failed to send to ${queue.userId}:`, err);
            const newRetry = (queue.retryCount || 0) + 1;
            if (newRetry >= MAX_RETRY) {
                await queueDoc.ref.update({ status: "FAILED", retryCount: newRetry });
            }
            else {
                await queueDoc.ref.update({ retryCount: newRetry });
            }
            failed++;
        }
    }
    console.log(`[emailQueue] Sent: ${sent}, Failed: ${failed}`);
});
// ── sendRegistrationEmail (Firestore trigger on new registration) ──────────────
exports.sendRegistrationEmail = (0, firestore_1.onDocumentCreated)({ document: "registrations/{registrationId}", region: "us-central1" }, async (event) => {
    const registration = event.data?.data();
    if (!registration)
        return;
    try {
        const [userSnap, eventSnap] = await Promise.all([
            admin_1.db.collection("users").doc(registration.userId).get(),
            admin_1.db.collection("events").doc(registration.eventId).get(),
        ]);
        if (!userSnap.exists || !eventSnap.exists)
            return;
        const user = userSnap.data();
        const evt = eventSnap.data();
        const transporter = getTransporter();
        const emailHtml = buildRegistrationConfirmationHtml({
            studentName: user.name,
            eventName: evt.title,
            eventDate: evt.eventDate?.toDate()?.toLocaleDateString("en-IN", {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
            }) || "",
            eventVenue: evt.venue,
            fromTime: evt.fromTime,
            toTime: evt.toTime,
            feeType: evt.feeType,
            feeAmount: evt.feeAmount,
        });
        await transporter.sendMail({
            from: `"${SMTP_FROM_NAME}" <${SMTP_USERNAME}>`,
            to: user.email,
            subject: `Registration Confirmed — ${evt.title}`,
            html: emailHtml,
        });
        console.log(`[regEmail] Sent to ${user.email} for event ${evt.title}`);
    }
    catch (err) {
        // Non-fatal: log but don't fail registration
        console.error("[regEmail] Failed to send registration email:", err);
    }
});
// ── Email HTML Builders ───────────────────────────────────────────────────────
function buildRegistrationConfirmationHtml(opts) {
    const { studentName, eventName, eventDate, eventVenue, fromTime, toTime, feeType, feeAmount } = opts;
    const timeStr = fromTime
        ? `${fromTime}${toTime ? ` – ${toTime}` : ""}`
        : "";
    return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Registration Confirmed</title>
</head>
<body style="margin:0;padding:0;background:#f8fafc;font-family:'Poppins',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;padding:40px 20px;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);max-width:600px;width:100%;">
        <!-- Header -->
        <tr>
          <td style="background:linear-gradient(135deg,#1B005D,#3730A3);padding:36px 40px;text-align:center;">
            <h1 style="color:#fff;margin:0;font-size:26px;font-weight:700;letter-spacing:-0.5px;">Registration Confirmed! 🎉</h1>
            <p style="color:rgba(255,255,255,0.8);margin:8px 0 0;font-size:14px;">IIC Innovation Cell, VIT Vellore</p>
          </td>
        </tr>
        <!-- Body -->
        <tr>
          <td style="padding:40px;">
            <p style="color:#1e293b;font-size:16px;margin:0 0 24px;">Hi <strong>${studentName}</strong>,</p>
            <p style="color:#475569;font-size:14px;line-height:1.7;margin:0 0 28px;">
              You're all set! Your registration for <strong>${eventName}</strong> has been confirmed.
            </p>
            <!-- Event Details Card -->
            <div style="background:#f1f5f9;border-radius:12px;padding:24px;margin-bottom:28px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr><td style="padding-bottom:12px;">
                  <span style="font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;font-weight:600;">Event</span><br>
                  <span style="font-size:15px;color:#0f172a;font-weight:600;">${eventName}</span>
                </td></tr>
                <tr><td style="padding-bottom:12px;">
                  <span style="font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;font-weight:600;">Date</span><br>
                  <span style="font-size:15px;color:#0f172a;">${eventDate}</span>
                </td></tr>
                ${timeStr ? `<tr><td style="padding-bottom:12px;">
                  <span style="font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;font-weight:600;">Time</span><br>
                  <span style="font-size:15px;color:#0f172a;">${timeStr}</span>
                </td></tr>` : ""}
                <tr><td>
                  <span style="font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;font-weight:600;">Venue</span><br>
                  <span style="font-size:15px;color:#0f172a;">${eventVenue}</span>
                </td></tr>
              </table>
            </div>
            <p style="color:#475569;font-size:13px;line-height:1.6;margin:0 0 24px;">
              Please carry your VIT ID card and arrive 15 minutes early.<br>
              ${feeType === "PAID" && feeAmount ? `Entry fee: ₹${feeAmount} (payable at the venue)` : "Entry is free."}
            </p>
          </td>
        </tr>
        <!-- Footer -->
        <tr>
          <td style="background:#f8fafc;padding:24px 40px;border-top:1px solid #e2e8f0;text-align:center;">
            <p style="color:#94a3b8;font-size:12px;margin:0;">
              IIC Innovation Cell, VIT Vellore | iic@vit.ac.in<br>
              © ${new Date().getFullYear()} VIT Vellore. All rights reserved.
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}
function buildCertificateEmailHtml(opts) {
    const { studentName, eventName, certNumber, certUrl, verificationToken } = opts;
    const PUBLIC_APP_URL = process.env.NEXT_PUBLIC_PUBLIC_APP_URL || "https://iic-events.web.app";
    const verifyUrl = `${PUBLIC_APP_URL}/verify?token=${verificationToken}`;
    return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Your Certificate</title>
</head>
<body style="margin:0;padding:0;background:#f8fafc;font-family:'Poppins',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;padding:40px 20px;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);max-width:600px;width:100%;">
        <tr>
          <td style="background:linear-gradient(135deg,#1B005D,#7C3AED);padding:36px 40px;text-align:center;">
            <h1 style="color:#fff;margin:0;font-size:26px;font-weight:700;">Your Certificate is Ready! 🏅</h1>
            <p style="color:rgba(255,255,255,0.8);margin:8px 0 0;font-size:14px;">IIC Innovation Cell, VIT Vellore</p>
          </td>
        </tr>
        <tr>
          <td style="padding:40px;">
            <p style="color:#1e293b;font-size:16px;margin:0 0 16px;">Hi <strong>${studentName}</strong>,</p>
            <p style="color:#475569;font-size:14px;line-height:1.7;margin:0 0 28px;">
              Congratulations on participating in <strong>${eventName}</strong>! Your certificate of participation is now available.
            </p>
            <div style="background:#f1f5f9;border-radius:12px;padding:20px;margin-bottom:28px;text-align:center;">
              <p style="color:#64748b;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;margin:0 0 6px;font-weight:600;">Certificate ID</p>
              <code style="font-size:18px;color:#1B005D;font-weight:700;">${certNumber}</code>
            </div>
            <div style="text-align:center;margin-bottom:28px;">
              <a href="${certUrl}" style="display:inline-block;background:#1B005D;color:#fff;padding:14px 32px;border-radius:10px;text-decoration:none;font-weight:600;font-size:15px;margin-right:12px;">Download Certificate (PDF)</a>
              <a href="${verifyUrl}" style="display:inline-block;background:#f1f5f9;color:#1B005D;padding:14px 32px;border-radius:10px;text-decoration:none;font-weight:600;font-size:15px;border:2px solid #1B005D;">Verify Certificate</a>
            </div>
          </td>
        </tr>
        <tr>
          <td style="background:#f8fafc;padding:24px 40px;border-top:1px solid #e2e8f0;text-align:center;">
            <p style="color:#94a3b8;font-size:12px;margin:0;">
              IIC Innovation Cell, VIT Vellore | iic@vit.ac.in<br>
              © ${new Date().getFullYear()} VIT Vellore. All rights reserved.
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}
//# sourceMappingURL=emailFunctions.js.map