import { onCall, HttpsError } from "firebase-functions/v2/https";
import { db, storage, Timestamp } from "../shared/admin";
import {
  generateId,
  logAdminAction,
  isValidDate,
  dateStringToTimestamp,
  getCallerIp,
} from "../shared/utils";
import {
  EventDoc,
  CreateEventRequest,
  FormFieldDoc,
  FieldType,
} from "../shared/types";

const VALID_CATEGORIES = [
  "Hackathon",
  "Workshop",
  "Talk",
  "Makeathon",
  "Ideathon",
  "Conclave",
  "Expo",
];
const MAX_TITLE_LEN = 150;
const MAX_VENUE_LEN = 150;

// ── createEvent ───────────────────────────────────────────────────────────────

export const createEvent = onCall(
  { enforceAppCheck: false, region: "us-central1", timeoutSeconds: 120 },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Authentication required.");
    }
    const role = request.auth.token.role as string;
    if (!["admin", "super_admin"].includes(role)) {
      throw new HttpsError("permission-denied", "Admin access required.");
    }

    const data = request.data as CreateEventRequest;

    // ── Validation ────────────────────────────────────────────────────────────
    if (!data.title?.trim()) {
      throw new HttpsError("invalid-argument", "Title is required.");
    }
    if (data.title.length > MAX_TITLE_LEN) {
      throw new HttpsError("invalid-argument", `Title must be ≤ ${MAX_TITLE_LEN} chars.`);
    }
    if (!data.description?.trim()) {
      throw new HttpsError("invalid-argument", "Description is required.");
    }
    if (!data.venue?.trim()) {
      throw new HttpsError("invalid-argument", "Venue is required.");
    }
    if (data.venue.length > MAX_VENUE_LEN) {
      throw new HttpsError("invalid-argument", `Venue must be ≤ ${MAX_VENUE_LEN} chars.`);
    }
    if (!isValidDate(data.eventDate)) {
      throw new HttpsError("invalid-argument", "Invalid event_date (YYYY-MM-DD).");
    }
    if (!isValidDate(data.toDate || data.eventDate)) {
      throw new HttpsError("invalid-argument", "Invalid to_date (YYYY-MM-DD).");
    }
    if (!VALID_CATEGORIES.includes(data.category)) {
      throw new HttpsError("invalid-argument", `Invalid category. Must be one of: ${VALID_CATEGORIES.join(", ")}.`);
    }
    if (!["INDIVIDUAL", "TEAM"].includes(data.eventMode)) {
      throw new HttpsError("invalid-argument", "eventMode must be INDIVIDUAL or TEAM.");
    }
    if (data.eventMode === "TEAM") {
      if (!data.minTeamSize || !data.maxTeamSize) {
        throw new HttpsError("invalid-argument", "Team events require minTeamSize and maxTeamSize.");
      }
      if (data.minTeamSize < 2 || data.maxTeamSize < data.minTeamSize) {
        throw new HttpsError("invalid-argument", "Invalid team size configuration.");
      }
    }
    if (!["FREE", "PAID"].includes(data.feeType)) {
      throw new HttpsError("invalid-argument", "feeType must be FREE or PAID.");
    }
    if (data.feeType === "PAID" && (!data.feeAmount || data.feeAmount <= 0)) {
      throw new HttpsError("invalid-argument", "Paid events require a valid fee amount.");
    }

    const eventId = generateId();

    // ── Handle poster upload (base64) ─────────────────────────────────────────
    let posterUrl: string | null = null;
    if (data.posterBase64 && data.posterMimeType) {
      const allowedMimes = ["image/jpeg", "image/png", "image/gif", "image/webp"];
      if (!allowedMimes.includes(data.posterMimeType)) {
        throw new HttpsError("invalid-argument", "Invalid poster MIME type.");
      }
      const buffer = Buffer.from(data.posterBase64, "base64");
      if (buffer.length > 5 * 1024 * 1024) {
        throw new HttpsError("invalid-argument", "Poster exceeds 5 MB limit.");
      }
      const ext = data.posterMimeType.split("/")[1];
      const filename = `posters/${eventId}/${generateId()}.${ext}`;
      const file = storage.bucket().file(filename);
      await file.save(buffer, {
        contentType: data.posterMimeType,
        metadata: { cacheControl: "public,max-age=31536000" },
      });
      await file.makePublic();
      posterUrl = file.publicUrl();
    }

    // ── Build event document ──────────────────────────────────────────────────
    const eventDoc: EventDoc = {
      eventId,
      title: data.title.trim(),
      description: data.description.trim(),
      eventDate: dateStringToTimestamp(data.eventDate),
      toDate: data.toDate ? dateStringToTimestamp(data.toDate) : null,
      fromTime: data.fromTime,
      toTime: data.toTime || null,
      venue: data.venue.trim(),
      category: data.category,
      eventType: data.eventType || "EXTERNAL",
      eventMode: data.eventMode,
      minTeamSize: data.eventMode === "TEAM" ? (data.minTeamSize || null) : null,
      maxTeamSize: data.eventMode === "TEAM" ? (data.maxTeamSize || null) : null,
      status: "UPCOMING",
      posterUrl,
      maxCapacity: data.maxCapacity || null,
      registrationDeadline: data.registrationDeadline
        ? dateStringToTimestamp(data.registrationDeadline)
        : null,
      feeType: data.feeType,
      feeAmount: data.feeType === "PAID" ? (data.feeAmount || null) : null,
      emailTemplate: data.emailTemplate || null,
      emailSubject: data.emailSubject || null,
      facultyCoordinators: data.facultyCoordinators || [],
      studentCoordinators: data.studentCoordinators || [],
      createdBy: request.auth.uid,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
      deletedAt: null,
      registrationCount: 0,
    };

    await db.collection("events").doc(eventId).set(eventDoc);

    await logAdminAction(
      request.auth.uid,
      request.auth.token.email || "",
      `Created event '${data.title}'`,
      eventId,
      "event"
    );

    return { success: true, eventId, message: "Event created successfully." };
  }
);

// ── updateEvent ───────────────────────────────────────────────────────────────

export const updateEvent = onCall(
  { enforceAppCheck: false, region: "us-central1", timeoutSeconds: 120 },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Authentication required.");
    }
    const role = request.auth.token.role as string;
    if (!["admin", "super_admin"].includes(role)) {
      throw new HttpsError("permission-denied", "Admin access required.");
    }

    const { eventId, ...updates } = request.data as { eventId: string } & Partial<CreateEventRequest>;

    if (!eventId) {
      throw new HttpsError("invalid-argument", "eventId is required.");
    }

    const eventRef = db.collection("events").doc(eventId);
    const eventSnap = await eventRef.get();
    if (!eventSnap.exists || eventSnap.data()?.deletedAt) {
      throw new HttpsError("not-found", "Event not found.");
    }

    // Build update payload (only include provided fields)
    const updatePayload: Record<string, any> = { updatedAt: Timestamp.now() };

    if (updates.title !== undefined) updatePayload.title = updates.title.trim();
    if (updates.description !== undefined) updatePayload.description = updates.description.trim();
    if (updates.venue !== undefined) updatePayload.venue = updates.venue.trim();
    if (updates.eventDate !== undefined) updatePayload.eventDate = dateStringToTimestamp(updates.eventDate);
    if (updates.toDate !== undefined) updatePayload.toDate = updates.toDate ? dateStringToTimestamp(updates.toDate) : null;
    if (updates.fromTime !== undefined) updatePayload.fromTime = updates.fromTime;
    if (updates.toTime !== undefined) updatePayload.toTime = updates.toTime || null;
    if (updates.category !== undefined) updatePayload.category = updates.category;
    if (updates.eventType !== undefined) updatePayload.eventType = updates.eventType;
    if (updates.eventMode !== undefined) updatePayload.eventMode = updates.eventMode;
    if (updates.minTeamSize !== undefined) updatePayload.minTeamSize = updates.minTeamSize;
    if (updates.maxTeamSize !== undefined) updatePayload.maxTeamSize = updates.maxTeamSize;
    if (updates.maxCapacity !== undefined) updatePayload.maxCapacity = updates.maxCapacity;
    if (updates.registrationDeadline !== undefined) {
      updatePayload.registrationDeadline = updates.registrationDeadline
        ? dateStringToTimestamp(updates.registrationDeadline)
        : null;
    }
    if (updates.feeType !== undefined) updatePayload.feeType = updates.feeType;
    if (updates.feeAmount !== undefined) updatePayload.feeAmount = updates.feeAmount;
    if (updates.emailTemplate !== undefined) updatePayload.emailTemplate = updates.emailTemplate;
    if (updates.emailSubject !== undefined) updatePayload.emailSubject = updates.emailSubject;
    if (updates.facultyCoordinators !== undefined) updatePayload.facultyCoordinators = updates.facultyCoordinators;
    if (updates.studentCoordinators !== undefined) updatePayload.studentCoordinators = updates.studentCoordinators;

    // Handle new poster upload
    if (updates.posterBase64 && updates.posterMimeType) {
      const buffer = Buffer.from(updates.posterBase64, "base64");
      const ext = updates.posterMimeType.split("/")[1];
      const filename = `posters/${eventId}/${generateId()}.${ext}`;
      const file = storage.bucket().file(filename);
      await file.save(buffer, { contentType: updates.posterMimeType });
      await file.makePublic();
      updatePayload.posterUrl = file.publicUrl();
    }

    await eventRef.update(updatePayload);

    await logAdminAction(
      request.auth.uid,
      request.auth.token.email || "",
      `Updated event '${eventId}'`,
      eventId,
      "event"
    );

    return { success: true, message: "Event updated successfully." };
  }
);

// ── deleteEvent ───────────────────────────────────────────────────────────────

export const deleteEvent = onCall(
  { enforceAppCheck: false, region: "us-central1" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Authentication required.");
    }
    const role = request.auth.token.role as string;
    if (role !== "super_admin") {
      throw new HttpsError("permission-denied", "Only SUPER_ADMIN can delete events.");
    }

    const { eventId } = request.data as { eventId: string };
    if (!eventId) {
      throw new HttpsError("invalid-argument", "eventId is required.");
    }

    const eventRef = db.collection("events").doc(eventId);
    const eventSnap = await eventRef.get();
    if (!eventSnap.exists) {
      throw new HttpsError("not-found", "Event not found.");
    }

    const eventTitle = eventSnap.data()?.title || eventId;

    // Soft delete
    await eventRef.update({ deletedAt: Timestamp.now(), status: "ARCHIVED" });

    await logAdminAction(
      request.auth.uid,
      request.auth.token.email || "",
      `Deleted event '${eventTitle}'`,
      eventId,
      "event"
    );

    return { success: true, message: "Event deleted successfully." };
  }
);

// ── saveFormFields ────────────────────────────────────────────────────────────

export const saveFormFields = onCall(
  { enforceAppCheck: false, region: "us-central1" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Authentication required.");
    }
    const role = request.auth.token.role as string;
    if (!["admin", "super_admin"].includes(role)) {
      throw new HttpsError("permission-denied", "Admin access required.");
    }

    const { eventId, fields } = request.data as {
      eventId: string;
      fields: Array<{ label: string; type: string; isRequired: boolean; options?: string[] }>;
    };

    if (!eventId) throw new HttpsError("invalid-argument", "eventId is required.");

    const validTypes: FieldType[] = ["TEXT", "NUMBER", "DROPDOWN", "CHECKBOX", "EMAIL", "TEL", "TEXTAREA"];

    // Delete existing form fields subcollection
    const existingFields = await db
      .collection("events")
      .doc(eventId)
      .collection("formFields")
      .get();

    const batch = db.batch();
    existingFields.docs.forEach((doc) => batch.delete(doc.ref));

    // Add new fields
    fields.forEach((f, index) => {
      const fType = f.type?.toUpperCase() as FieldType;
      if (!validTypes.includes(fType)) return;

      const fieldId = generateId();
      const fieldDoc: FormFieldDoc = {
        fieldId,
        label: f.label?.trim() || `Field ${index + 1}`,
        type: fType,
        isRequired: !!f.isRequired,
        options: f.options || null,
        order: index,
      };
      const ref = db.collection("events").doc(eventId).collection("formFields").doc(fieldId);
      batch.set(ref, fieldDoc);
    });

    await batch.commit();

    return { success: true, message: "Form fields saved successfully." };
  }
);

// ── getStats ──────────────────────────────────────────────────────────────────

export const getStats = onCall(
  { enforceAppCheck: false, region: "us-central1" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Authentication required.");
    }
    const role = request.auth.token.role as string;
    if (!["admin", "super_admin"].includes(role)) {
      throw new HttpsError("permission-denied", "Admin access required.");
    }

    try {
      const [eventsSnap, regsSnap, certsSnap, upcomingSnap] = await Promise.all([
        db.collection("events").where("deletedAt", "==", null).count().get(),
        db.collection("registrations").where("status", "==", "ACTIVE").count().get(),
        db.collection("certificates").where("generatedStatus", "==", "YES").count().get(),
        db
          .collection("events")
          .where("deletedAt", "==", null)
          .where("status", "==", "UPCOMING")
          .count()
          .get(),
      ]);

      return {
        success: true,
        totalEvents: eventsSnap.data().count,
        totalRegistrations: regsSnap.data().count,
        certificatesGenerated: certsSnap.data().count,
        upcomingEvents: upcomingSnap.data().count,
      };
    } catch (err: any) {
      console.error("[getStats] Error:", err);
      throw new HttpsError("internal", err.message || "Failed to get stats");
    }
  }
);
