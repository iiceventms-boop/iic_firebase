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
exports.getAdmins = exports.removeAdminRole = exports.setAdminRole = exports.handleUserCreate = exports.onUserCreated = void 0;
exports.processNewUser = processNewUser;
const https_1 = require("firebase-functions/v2/https");
const firestore_1 = require("firebase-functions/v2/firestore");
const admin = __importStar(require("firebase-admin"));
const admin_1 = require("../shared/admin");
const utils_1 = require("../shared/utils");
const ALLOWED_EMAIL_DOMAIN = process.env.ALLOWED_EMAIL_DOMAIN || "vitstudent.ac.in";
// ── onUserCreate: Domain restriction + create Firestore user doc ───────────────
exports.onUserCreated = (0, firestore_1.onDocumentCreated)(
// We listen to Auth user creation via a separate trigger below
// This is the Firestore version — kept for completeness
"users/{uid}", async (event) => {
    // No-op — handled by the Auth trigger below
});
/**
 * Firebase Auth onCreate trigger.
 * - Enforce @vitstudent.ac.in domain for Google Sign-In
 * - Set custom claim role: 'student'
 * - Create Firestore /users/{uid} document
 */
exports.handleUserCreate = admin.apps.length
    ? undefined
    : null;
// Export as a named function for the index to use
async function processNewUser(user) {
    const email = user.email || "";
    const isGoogleProvider = user.providerData?.some((p) => p.providerId === "google.com");
    // Enforce domain restriction for Google Sign-In
    if (isGoogleProvider) {
        const domain = email.split("@")[1]?.toLowerCase();
        if (domain !== ALLOWED_EMAIL_DOMAIN) {
            // Disable the account immediately
            await admin_1.auth.updateUser(user.uid, { disabled: true });
            console.warn(`[Auth] Blocked non-VIT Google login: ${email} (domain: ${domain})`);
            return;
        }
    }
    // Set default role claim
    await admin_1.auth.setCustomUserClaims(user.uid, { role: "student" });
    // Create Firestore user document
    const userDoc = {
        uid: user.uid,
        name: user.displayName || email.split("@")[0],
        email,
        photoURL: user.photoURL || null,
        role: "student",
        createdAt: admin_1.Timestamp.now(),
        lastLoginAt: admin_1.Timestamp.now(),
    };
    await admin_1.db.collection("users").doc(user.uid).set(userDoc);
    console.log(`[Auth] User created: ${email} (uid: ${user.uid})`);
}
// ── setAdminRole: SUPER_ADMIN sets another user's role ────────────────────────
exports.setAdminRole = (0, https_1.onCall)({ enforceAppCheck: false, region: "us-central1" }, async (request) => {
    // Must be authenticated
    if (!request.auth) {
        throw new https_1.HttpsError("unauthenticated", "Authentication required.");
    }
    const callerRole = request.auth.token.role;
    if (callerRole !== "super_admin") {
        throw new https_1.HttpsError("permission-denied", "Only SUPER_ADMIN can manage admin roles.");
    }
    const { targetUid, role } = request.data;
    if (!targetUid || !role) {
        throw new https_1.HttpsError("invalid-argument", "targetUid and role are required.");
    }
    const allowedRoles = ["student", "admin", "super_admin"];
    if (!allowedRoles.includes(role)) {
        throw new https_1.HttpsError("invalid-argument", "Invalid role value.");
    }
    // Cannot downgrade yourself
    if (targetUid === request.auth.uid && role !== "super_admin") {
        throw new https_1.HttpsError("failed-precondition", "You cannot change your own role.");
    }
    // Set Firebase Auth custom claim
    await admin_1.auth.setCustomUserClaims(targetUid, { role });
    // Update Firestore user doc
    await admin_1.db.collection("users").doc(targetUid).update({
        role,
        updatedAt: admin_1.Timestamp.now(),
    });
    // Audit log
    const callerRecord = await admin_1.auth.getUser(request.auth.uid);
    await (0, utils_1.logAdminAction)(request.auth.uid, callerRecord.email || "", `Set role '${role}' on user ${targetUid}`, targetUid, "user");
    return { success: true, message: `Role '${role}' assigned successfully.` };
});
// ── removeAdminRole: SUPER_ADMIN removes admin from a user ────────────────────
exports.removeAdminRole = (0, https_1.onCall)({ enforceAppCheck: false, region: "us-central1" }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError("unauthenticated", "Authentication required.");
    }
    const callerRole = request.auth.token.role;
    if (callerRole !== "super_admin") {
        throw new https_1.HttpsError("permission-denied", "Only SUPER_ADMIN can remove admin roles.");
    }
    const { targetUid } = request.data;
    if (!targetUid) {
        throw new https_1.HttpsError("invalid-argument", "targetUid is required.");
    }
    if (targetUid === request.auth.uid) {
        throw new https_1.HttpsError("failed-precondition", "You cannot remove your own admin role.");
    }
    // Revert to student
    await admin_1.auth.setCustomUserClaims(targetUid, { role: "student" });
    await admin_1.db.collection("users").doc(targetUid).update({
        role: "student",
        updatedAt: admin_1.Timestamp.now(),
    });
    const callerRecord = await admin_1.auth.getUser(request.auth.uid);
    await (0, utils_1.logAdminAction)(request.auth.uid, callerRecord.email || "", `Removed admin role from user ${targetUid}`, targetUid, "user");
    return { success: true, message: "Admin role removed successfully." };
});
// ── getAdmins: List all admin users ──────────────────────────────────────────
exports.getAdmins = (0, https_1.onCall)({ enforceAppCheck: false, region: "us-central1" }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError("unauthenticated", "Authentication required.");
    }
    const callerRole = request.auth.token.role;
    if (!["admin", "super_admin"].includes(callerRole)) {
        throw new https_1.HttpsError("permission-denied", "Admin access required.");
    }
    const snapshot = await admin_1.db
        .collection("users")
        .where("role", "in", ["admin", "super_admin"])
        .orderBy("createdAt", "desc")
        .get();
    const admins = snapshot.docs.map((doc) => {
        const data = doc.data();
        return {
            uid: data.uid,
            name: data.name,
            email: data.email,
            role: data.role,
            createdAt: data.createdAt?.toDate()?.toISOString() || null,
        };
    });
    return { success: true, admins };
});
//# sourceMappingURL=authFunctions.js.map