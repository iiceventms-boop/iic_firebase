import { onCall, HttpsError } from "firebase-functions/v2/https";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import * as admin from "firebase-admin";
import { db, auth, Timestamp } from "../shared/admin";
import { generateId, logAdminAction } from "../shared/utils";
import { UserDoc, SetAdminRoleRequest, UserRole } from "../shared/types";

const ALLOWED_EMAIL_DOMAIN = process.env.ALLOWED_EMAIL_DOMAIN || "vitstudent.ac.in";

// ── onUserCreate: Domain restriction + create Firestore user doc ───────────────

export const onUserCreated = onDocumentCreated(
  // We listen to Auth user creation via a separate trigger below
  // This is the Firestore version — kept for completeness
  "users/{uid}",
  async (event) => {
    // No-op — handled by the Auth trigger below
  }
);

/**
 * Firebase Auth onCreate trigger.
 * - Enforce @vitstudent.ac.in domain for Google Sign-In
 * - Set custom claim role: 'student'
 * - Create Firestore /users/{uid} document
 */
export const handleUserCreate = admin.apps.length
  ? undefined
  : null;

// Export as a named function for the index to use
export async function processNewUser(user: admin.auth.UserRecord): Promise<void> {
  const email = user.email || "";
  const isGoogleProvider = user.providerData?.some(
    (p) => p.providerId === "google.com"
  );

  // Enforce domain restriction for Google Sign-In
  if (isGoogleProvider) {
    const domain = email.split("@")[1]?.toLowerCase();
    if (domain !== ALLOWED_EMAIL_DOMAIN) {
      // Disable the account immediately
      await auth.updateUser(user.uid, { disabled: true });
      console.warn(
        `[Auth] Blocked non-VIT Google login: ${email} (domain: ${domain})`
      );
      return;
    }
  }

  // Set default role claim
  await auth.setCustomUserClaims(user.uid, { role: "student" });

  // Create Firestore user document
  const userDoc: UserDoc = {
    uid: user.uid,
    name: user.displayName || email.split("@")[0],
    email,
    photoURL: user.photoURL || null,
    role: "student",
    createdAt: Timestamp.now(),
    lastLoginAt: Timestamp.now(),
  };

  await db.collection("users").doc(user.uid).set(userDoc);
  console.log(`[Auth] User created: ${email} (uid: ${user.uid})`);
}

// ── setAdminRole: SUPER_ADMIN sets another user's role ────────────────────────

export const setAdminRole = onCall(
  { enforceAppCheck: false, region: "us-central1" },
  async (request) => {
    // Must be authenticated
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Authentication required.");
    }

    const callerRole = request.auth.token.role as string;
    if (callerRole !== "super_admin") {
      throw new HttpsError(
        "permission-denied",
        "Only SUPER_ADMIN can manage admin roles."
      );
    }

    const { targetUid, role } = request.data as SetAdminRoleRequest;

    if (!targetUid || !role) {
      throw new HttpsError("invalid-argument", "targetUid and role are required.");
    }

    const allowedRoles: UserRole[] = ["student", "admin", "super_admin"];
    if (!allowedRoles.includes(role)) {
      throw new HttpsError("invalid-argument", "Invalid role value.");
    }

    // Cannot downgrade yourself
    if (targetUid === request.auth.uid && role !== "super_admin") {
      throw new HttpsError(
        "failed-precondition",
        "You cannot change your own role."
      );
    }

    // Set Firebase Auth custom claim
    await auth.setCustomUserClaims(targetUid, { role });

    // Update Firestore user doc
    await db.collection("users").doc(targetUid).update({
      role,
      updatedAt: Timestamp.now(),
    });

    // Audit log
    const callerRecord = await auth.getUser(request.auth.uid);
    await logAdminAction(
      request.auth.uid,
      callerRecord.email || "",
      `Set role '${role}' on user ${targetUid}`,
      targetUid,
      "user"
    );

    return { success: true, message: `Role '${role}' assigned successfully.` };
  }
);

// ── removeAdminRole: SUPER_ADMIN removes admin from a user ────────────────────

export const removeAdminRole = onCall(
  { enforceAppCheck: false, region: "us-central1" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Authentication required.");
    }

    const callerRole = request.auth.token.role as string;
    if (callerRole !== "super_admin") {
      throw new HttpsError(
        "permission-denied",
        "Only SUPER_ADMIN can remove admin roles."
      );
    }

    const { targetUid } = request.data as { targetUid: string };

    if (!targetUid) {
      throw new HttpsError("invalid-argument", "targetUid is required.");
    }

    if (targetUid === request.auth.uid) {
      throw new HttpsError(
        "failed-precondition",
        "You cannot remove your own admin role."
      );
    }

    // Revert to student
    await auth.setCustomUserClaims(targetUid, { role: "student" });
    await db.collection("users").doc(targetUid).update({
      role: "student",
      updatedAt: Timestamp.now(),
    });

    const callerRecord = await auth.getUser(request.auth.uid);
    await logAdminAction(
      request.auth.uid,
      callerRecord.email || "",
      `Removed admin role from user ${targetUid}`,
      targetUid,
      "user"
    );

    return { success: true, message: "Admin role removed successfully." };
  }
);

// ── getAdmins: List all admin users ──────────────────────────────────────────

export const getAdmins = onCall(
  { enforceAppCheck: false, region: "us-central1" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Authentication required.");
    }

    const callerRole = request.auth.token.role as string;
    if (!["admin", "super_admin"].includes(callerRole)) {
      throw new HttpsError("permission-denied", "Admin access required.");
    }

    const snapshot = await db
      .collection("users")
      .where("role", "in", ["admin", "super_admin"])
      .orderBy("createdAt", "desc")
      .get();

    const admins = snapshot.docs.map((doc) => {
      const data = doc.data() as UserDoc;
      return {
        uid: data.uid,
        name: data.name,
        email: data.email,
        role: data.role,
        createdAt: data.createdAt?.toDate()?.toISOString() || null,
      };
    });

    return { success: true, admins };
  }
);
