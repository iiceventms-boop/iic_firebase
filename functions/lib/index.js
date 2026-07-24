"use strict";
/**
 * Cloud Functions Index — IIC Events Management Platform
 * Exports all 2nd Generation Firebase Cloud Functions
 */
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
exports.sendRegistrationEmail = exports.processCertEmailQueue = exports.saveCertificatePlaceholders = exports.uploadCertificateTemplate = exports.queueCertEmails = exports.verifyCertificate = exports.generateCertificates = exports.exportAttendance = exports.uploadAttendance = exports.toggleAttendance = exports.registerTeam = exports.registerForEvent = exports.getStats = exports.saveFormFields = exports.deleteEvent = exports.updateEvent = exports.createEvent = exports.onUserCreate = exports.getAdmins = exports.removeAdminRole = exports.setAdminRole = void 0;
const functionsV2 = __importStar(require("firebase-functions/v2"));
const authFunctions_1 = require("./auth/authFunctions");
// Configure global options for 2nd gen functions
functionsV2.setGlobalOptions({
    region: "us-central1",
    concurrency: 80,
    maxInstances: 10,
});
// ── Auth Functions ─────────────────────────────────────────────────────────────
var authFunctions_2 = require("./auth/authFunctions");
Object.defineProperty(exports, "setAdminRole", { enumerable: true, get: function () { return authFunctions_2.setAdminRole; } });
Object.defineProperty(exports, "removeAdminRole", { enumerable: true, get: function () { return authFunctions_2.removeAdminRole; } });
Object.defineProperty(exports, "getAdmins", { enumerable: true, get: function () { return authFunctions_2.getAdmins; } });
// Auth onCreate trigger (1st gen style via firebase-functions v2 auth trigger)
const functions = __importStar(require("firebase-functions/v1"));
exports.onUserCreate = functions.auth.user().onCreate(async (user) => {
    await (0, authFunctions_1.processNewUser)(user);
});
// ── Event Functions ────────────────────────────────────────────────────────────
var eventFunctions_1 = require("./events/eventFunctions");
Object.defineProperty(exports, "createEvent", { enumerable: true, get: function () { return eventFunctions_1.createEvent; } });
Object.defineProperty(exports, "updateEvent", { enumerable: true, get: function () { return eventFunctions_1.updateEvent; } });
Object.defineProperty(exports, "deleteEvent", { enumerable: true, get: function () { return eventFunctions_1.deleteEvent; } });
Object.defineProperty(exports, "saveFormFields", { enumerable: true, get: function () { return eventFunctions_1.saveFormFields; } });
Object.defineProperty(exports, "getStats", { enumerable: true, get: function () { return eventFunctions_1.getStats; } });
// ── Registration Functions ────────────────────────────────────────────────────
var registrationFunctions_1 = require("./registration/registrationFunctions");
Object.defineProperty(exports, "registerForEvent", { enumerable: true, get: function () { return registrationFunctions_1.registerForEvent; } });
Object.defineProperty(exports, "registerTeam", { enumerable: true, get: function () { return registrationFunctions_1.registerTeam; } });
// ── Attendance Functions ──────────────────────────────────────────────────────
var attendanceFunctions_1 = require("./attendance/attendanceFunctions");
Object.defineProperty(exports, "toggleAttendance", { enumerable: true, get: function () { return attendanceFunctions_1.toggleAttendance; } });
Object.defineProperty(exports, "uploadAttendance", { enumerable: true, get: function () { return attendanceFunctions_1.uploadAttendance; } });
Object.defineProperty(exports, "exportAttendance", { enumerable: true, get: function () { return attendanceFunctions_1.exportAttendance; } });
// ── Certificate Functions ─────────────────────────────────────────────────────
var certificateFunctions_1 = require("./certificates/certificateFunctions");
Object.defineProperty(exports, "generateCertificates", { enumerable: true, get: function () { return certificateFunctions_1.generateCertificates; } });
Object.defineProperty(exports, "verifyCertificate", { enumerable: true, get: function () { return certificateFunctions_1.verifyCertificate; } });
Object.defineProperty(exports, "queueCertEmails", { enumerable: true, get: function () { return certificateFunctions_1.queueCertEmails; } });
Object.defineProperty(exports, "uploadCertificateTemplate", { enumerable: true, get: function () { return certificateFunctions_1.uploadCertificateTemplate; } });
Object.defineProperty(exports, "saveCertificatePlaceholders", { enumerable: true, get: function () { return certificateFunctions_1.saveCertificatePlaceholders; } });
// ── Email Functions ───────────────────────────────────────────────────────────
var emailFunctions_1 = require("./email/emailFunctions");
Object.defineProperty(exports, "processCertEmailQueue", { enumerable: true, get: function () { return emailFunctions_1.processCertEmailQueue; } });
Object.defineProperty(exports, "sendRegistrationEmail", { enumerable: true, get: function () { return emailFunctions_1.sendRegistrationEmail; } });
//# sourceMappingURL=index.js.map