/**
 * Cloud Functions Index — IIC Events Management Platform
 * Exports all 2nd Generation Firebase Cloud Functions
 */

import * as functionsV2 from "firebase-functions/v2";
import { auth } from "./shared/admin";
import { processNewUser } from "./auth/authFunctions";

// Configure global options for 2nd gen functions
functionsV2.setGlobalOptions({
  region: "us-central1",
  concurrency: 80,
  maxInstances: 10,
});

// ── Auth Functions ─────────────────────────────────────────────────────────────

export { setAdminRole, removeAdminRole, getAdmins } from "./auth/authFunctions";

// Auth onCreate trigger (1st gen style via firebase-functions v2 auth trigger)
import * as functions from "firebase-functions/v1";
export const onUserCreate = functions.auth.user().onCreate(async (user) => {
  await processNewUser(user);
});

// ── Event Functions ────────────────────────────────────────────────────────────

export {
  createEvent,
  updateEvent,
  deleteEvent,
  saveFormFields,
  getStats,
} from "./events/eventFunctions";

// ── Registration Functions ────────────────────────────────────────────────────

export { registerForEvent, registerTeam } from "./registration/registrationFunctions";

// ── Attendance Functions ──────────────────────────────────────────────────────

export {
  toggleAttendance,
  uploadAttendance,
  exportAttendance,
} from "./attendance/attendanceFunctions";

// ── Certificate Functions ─────────────────────────────────────────────────────

export {
  generateCertificates,
  verifyCertificate,
  queueCertEmails,
  uploadCertificateTemplate,
  saveCertificatePlaceholders,
} from "./certificates/certificateFunctions";

// ── Email Functions ───────────────────────────────────────────────────────────

export {
  processCertEmailQueue,
  sendRegistrationEmail,
} from "./email/emailFunctions";
