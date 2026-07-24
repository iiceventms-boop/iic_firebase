import { onCall, HttpsError } from "firebase-functions/v2/https";
import { db, Timestamp } from "../shared/admin";
import { generateId } from "../shared/utils";
import {
  RegistrationDoc,
  AttendanceDoc,
  TeamDoc,
  TeamMember,
  RegisterIndividualRequest,
  RegisterTeamRequest,
  EventDoc,
} from "../shared/types";

// ── registerForEvent (Individual) ─────────────────────────────────────────────

export const registerForEvent = onCall(
  { enforceAppCheck: false, region: "us-central1" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Login required to register.");
    }

    const { eventId, formResponses } = request.data as RegisterIndividualRequest;

    if (!eventId) {
      throw new HttpsError("invalid-argument", "eventId is required.");
    }

    const uid = request.auth.uid;

    // ── Load event ────────────────────────────────────────────────────────────
    const eventSnap = await db.collection("events").doc(eventId).get();
    if (!eventSnap.exists || eventSnap.data()?.deletedAt) {
      throw new HttpsError("not-found", "Event not found.");
    }
    const event = eventSnap.data() as EventDoc;

    if (event.status === "ARCHIVED") {
      throw new HttpsError("failed-precondition", "Registration is not open for archived events.");
    }

    // ── Check registration deadline ───────────────────────────────────────────
    if (event.registrationDeadline) {
      const deadline = event.registrationDeadline.toDate();
      deadline.setHours(23, 59, 59, 999);
      if (new Date() > deadline) {
        throw new HttpsError("failed-precondition", "Registration deadline has passed.");
      }
    }

    // ── Check capacity ────────────────────────────────────────────────────────
    if (event.maxCapacity !== null) {
      const currentCount = event.registrationCount || 0;
      if (currentCount >= event.maxCapacity) {
        throw new HttpsError("resource-exhausted", "This event has reached maximum capacity.");
      }
    }

    // ── Check if event is team-only ───────────────────────────────────────────
    if (event.eventMode === "TEAM") {
      throw new HttpsError(
        "failed-precondition",
        "This is a team event. Use team registration."
      );
    }

    // ── Check INTERNAL event type email restriction ───────────────────────────
    if (event.eventType === "INTERNAL") {
      const userEmail = request.auth.token.email || "";
      if (!userEmail.toLowerCase().endsWith("@vitstudent.ac.in")) {
        throw new HttpsError(
          "permission-denied",
          "Internal events are restricted to VIT students (@vitstudent.ac.in)."
        );
      }
    }

    // ── Check duplicate registration ──────────────────────────────────────────
    const dupSnap = await db
      .collection("registrations")
      .where("eventId", "==", eventId)
      .where("userId", "==", uid)
      .where("status", "==", "ACTIVE")
      .limit(1)
      .get();

    if (!dupSnap.empty) {
      throw new HttpsError("already-exists", "You are already registered for this event.");
    }

    // ── Atomic batch write ────────────────────────────────────────────────────
    const batch = db.batch();

    const registrationId = generateId();
    const attendanceId = generateId();

    const registration: RegistrationDoc = {
      registrationId,
      eventId,
      userId: uid,
      teamId: null,
      isTeamLeader: false,
      formResponses: formResponses || {},
      registeredAt: Timestamp.now(),
      status: "ACTIVE",
    };

    const attendance: AttendanceDoc = {
      attendanceId,
      registrationId,
      eventId,
      userId: uid,
      status: "ABSENT",
      updatedAt: Timestamp.now(),
      updatedBy: "system",
    };

    // Registration doc
    batch.set(db.collection("registrations").doc(registrationId), registration);
    // Attendance doc (default ABSENT)
    batch.set(db.collection("attendance").doc(attendanceId), attendance);
    // Increment event counter
    batch.update(db.collection("events").doc(eventId), {
      registrationCount: (Timestamp as any).__proto__.constructor.increment
        ? db.collection("events").doc(eventId) // placeholder
        : event.registrationCount + 1,
    });

    await batch.commit();

    // Update counter via FieldValue.increment (cannot be inside batch with other data)
    await db.collection("events").doc(eventId).update({
      registrationCount: require("firebase-admin").firestore.FieldValue.increment(1),
    });

    return {
      success: true,
      registrationId,
      message: "Registered successfully.",
    };
  }
);

// ── registerTeam ──────────────────────────────────────────────────────────────

export const registerTeam = onCall(
  { enforceAppCheck: false, region: "us-central1" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Login required.");
    }

    const { eventId, members, formResponses } = request.data as RegisterTeamRequest;

    if (!eventId) throw new HttpsError("invalid-argument", "eventId is required.");
    if (!members || !Array.isArray(members) || members.length === 0) {
      throw new HttpsError("invalid-argument", "Team members are required.");
    }

    const uid = request.auth.uid;

    // ── Load event ────────────────────────────────────────────────────────────
    const eventSnap = await db.collection("events").doc(eventId).get();
    if (!eventSnap.exists || eventSnap.data()?.deletedAt) {
      throw new HttpsError("not-found", "Event not found.");
    }
    const event = eventSnap.data() as EventDoc;

    if (event.eventMode !== "TEAM") {
      throw new HttpsError("failed-precondition", "This is an individual event.");
    }

    const minSize = event.minTeamSize || 2;
    const maxSize = event.maxTeamSize || 10;

    if (members.length < minSize || members.length > maxSize) {
      throw new HttpsError(
        "invalid-argument",
        `Team size must be between ${minSize} and ${maxSize} members.`
      );
    }

    // ── Check INTERNAL event type email restriction ───────────────────────────
    if (event.eventType === "INTERNAL") {
      const allInternal = members.every(
        (m) => m.email && m.email.toLowerCase().endsWith("@vitstudent.ac.in")
      );
      if (!allInternal) {
        throw new HttpsError(
          "permission-denied",
          "Internal events are restricted to VIT students. All team members must use @vitstudent.ac.in emails."
        );
      }
    }

    // ── Check deadline ────────────────────────────────────────────────────────
    if (event.registrationDeadline) {
      const deadline = event.registrationDeadline.toDate();
      deadline.setHours(23, 59, 59, 999);
      if (new Date() > deadline) {
        throw new HttpsError("failed-precondition", "Registration deadline has passed.");
      }
    }

    // ── Check capacity ────────────────────────────────────────────────────────
    if (event.maxCapacity !== null) {
      const currentCount = event.registrationCount || 0;
      if (currentCount + members.length > event.maxCapacity) {
        throw new HttpsError(
          "resource-exhausted",
          "Not enough capacity for this team size."
        );
      }
    }

    // ── Check for duplicate registrations for any member ─────────────────────
    const memberUids = members.map((m) => m.userId).filter(Boolean);
    if (memberUids.length > 0) {
      const dupSnap = await db
        .collection("registrations")
        .where("eventId", "==", eventId)
        .where("userId", "in", memberUids)
        .where("status", "==", "ACTIVE")
        .get();

      if (!dupSnap.empty) {
        const dupUser = dupSnap.docs[0].data().userId;
        throw new HttpsError(
          "already-exists",
          `User ${dupUser} is already registered for this event.`
        );
      }
    }

    // ── Atomic batch write for all team members ───────────────────────────────
    const batch = db.batch();
    const teamId = generateId();
    const now = Timestamp.now();

    // Team document
    const teamDoc: TeamDoc = {
      teamId,
      eventId,
      leaderId: uid,
      members,
      createdAt: now,
    };
    batch.set(db.collection("teams").doc(teamId), teamDoc);

    // Registration + Attendance for each member
    const registrationIds: string[] = [];
    for (let i = 0; i < members.length; i++) {
      const member = members[i];
      const memberId = member.userId || generateId();
      const registrationId = generateId();
      const attendanceId = generateId();
      const isLeader = member.userId === uid || i === 0;

      const reg: RegistrationDoc = {
        registrationId,
        eventId,
        userId: memberId,
        teamId,
        isTeamLeader: isLeader,
        formResponses: formResponses || {},
        registeredAt: now,
        status: "ACTIVE",
      };

      const att: AttendanceDoc = {
        attendanceId,
        registrationId,
        eventId,
        userId: memberId,
        status: "ABSENT",
        updatedAt: now,
        updatedBy: "system",
      };

      batch.set(db.collection("registrations").doc(registrationId), reg);
      batch.set(db.collection("attendance").doc(attendanceId), att);
      registrationIds.push(registrationId);
    }

    await batch.commit();

    // Increment counter
    await db.collection("events").doc(eventId).update({
      registrationCount: require("firebase-admin").firestore.FieldValue.increment(
        members.length
      ),
    });

    return {
      success: true,
      teamId,
      registrationIds,
      message: `Team registered successfully (${members.length} members).`,
    };
  }
);
