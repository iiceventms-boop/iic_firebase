import { db, auth, Timestamp } from "../shared/admin";
import { AuditLogDoc } from "../shared/types";
import * as crypto from "crypto";

/** Generate a Firestore-safe UUID v4 */
export function generateId(): string {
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
export function now() {
  return Timestamp.now();
}

/** Log an admin action to audit_logs collection */
export async function logAdminAction(
  adminId: string,
  adminEmail: string,
  action: string,
  targetId: string | null = null,
  targetType: string | null = null,
  ipAddress = "0.0.0.0"
): Promise<void> {
  const logId = generateId();
  const log: AuditLogDoc = {
    logId,
    adminId,
    adminEmail,
    action,
    targetId,
    targetType,
    ipAddress,
    createdAt: Timestamp.now(),
  };
  await db.collection("auditLogs").doc(logId).set(log);
}

/** Verify that a calling user has the required role */
export function verifyRole(
  callerRole: string | undefined,
  requiredRoles: string[]
): boolean {
  if (!callerRole) return false;
  return requiredRoles.includes(callerRole);
}

/** Compute event status from dates (matches PHP computeStatus behavior) */
export function computeEventStatus(
  eventDateMs: number,
  toDateMs: number | null
): "UPCOMING" | "COMPLETED" | "TODAY" {
  const todayIST = new Date(
    new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" })
  );
  todayIST.setHours(0, 0, 0, 0);
  const today = todayIST.getTime();

  const end = toDateMs ?? eventDateMs;

  if (today >= eventDateMs && today <= end) return "TODAY";
  if (end < today) return "COMPLETED";
  return "UPCOMING";
}

/** Validate email format */
export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** Check if a date string is a valid YYYY-MM-DD */
export function isValidDate(dateStr: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(dateStr);
}

/** Parse a YYYY-MM-DD string to a Firestore Timestamp at midnight IST */
export function dateStringToTimestamp(dateStr: string): typeof Timestamp.prototype {
  const [year, month, day] = dateStr.split("-").map(Number);
  // Store as IST midnight (UTC+5:30)
  const d = new Date(Date.UTC(year, month - 1, day, 18, 30, 0)); // 00:00 IST = 18:30 previous day UTC
  return Timestamp.fromDate(d);
}

/** Get caller IP from Firebase Functions context */
export function getCallerIp(rawRequest: any): string {
  return (
    rawRequest?.headers?.["x-forwarded-for"]?.split(",")[0]?.trim() ||
    rawRequest?.ip ||
    "0.0.0.0"
  );
}
