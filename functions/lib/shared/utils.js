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
exports.generateId = generateId;
exports.now = now;
exports.logAdminAction = logAdminAction;
exports.verifyRole = verifyRole;
exports.computeEventStatus = computeEventStatus;
exports.isValidEmail = isValidEmail;
exports.isValidDate = isValidDate;
exports.dateStringToTimestamp = dateStringToTimestamp;
exports.getCallerIp = getCallerIp;
const admin_1 = require("../shared/admin");
const crypto = __importStar(require("crypto"));
/** Generate a Firestore-safe UUID v4 */
function generateId() {
    const bytes = crypto.randomBytes(16);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = bytes.toString("hex");
    return [
        hex.slice(0, 8),
        hex.slice(8, 12),
        hex.slice(12, 16),
        hex.slice(16, 20),
        hex.slice(20, 32),
    ].join("-");
}
/** Get current timestamp */
function now() {
    return admin_1.Timestamp.now();
}
/** Log an admin action to audit_logs collection */
async function logAdminAction(adminId, adminEmail, action, targetId = null, targetType = null, ipAddress = "0.0.0.0") {
    const logId = generateId();
    const log = {
        logId,
        adminId,
        adminEmail,
        action,
        targetId,
        targetType,
        ipAddress,
        createdAt: admin_1.Timestamp.now(),
    };
    await admin_1.db.collection("auditLogs").doc(logId).set(log);
}
/** Verify that a calling user has the required role */
function verifyRole(callerRole, requiredRoles) {
    if (!callerRole)
        return false;
    return requiredRoles.includes(callerRole);
}
/** Compute event status from dates (matches PHP computeStatus behavior) */
function computeEventStatus(eventDateMs, toDateMs) {
    const todayIST = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
    todayIST.setHours(0, 0, 0, 0);
    const today = todayIST.getTime();
    const end = toDateMs ?? eventDateMs;
    if (today >= eventDateMs && today <= end)
        return "TODAY";
    if (end < today)
        return "COMPLETED";
    return "UPCOMING";
}
/** Validate email format */
function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
/** Check if a date string is a valid YYYY-MM-DD */
function isValidDate(dateStr) {
    return /^\d{4}-\d{2}-\d{2}$/.test(dateStr);
}
/** Parse a YYYY-MM-DD string to a Firestore Timestamp at midnight IST */
function dateStringToTimestamp(dateStr) {
    const [year, month, day] = dateStr.split("-").map(Number);
    // Store as IST midnight (UTC+5:30)
    const d = new Date(Date.UTC(year, month - 1, day, 18, 30, 0)); // 00:00 IST = 18:30 previous day UTC
    return admin_1.Timestamp.fromDate(d);
}
/** Get caller IP from Firebase Functions context */
function getCallerIp(rawRequest) {
    return (rawRequest?.headers?.["x-forwarded-for"]?.split(",")[0]?.trim() ||
        rawRequest?.ip ||
        "0.0.0.0");
}
//# sourceMappingURL=utils.js.map