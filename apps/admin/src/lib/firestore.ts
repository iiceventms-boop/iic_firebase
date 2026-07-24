import {
  collection, doc, getDoc, getDocs, query, where, orderBy,
  limit, Timestamp, QueryConstraint,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { ref, uploadBytesResumable, getDownloadURL } from "firebase/storage";
import { db, functions, storage } from "@/lib/firebase";
import type {
  Event, FormField, Registration, Attendance, Certificate,
  CertificateTemplate, AdminUser, DashboardStats,
} from "@/types";

// ── Timestamp serializer ──────────────────────────────────────────────────────
function tsToString(val: any): string | null {
  if (!val) return null;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (val?.seconds !== undefined) return new Timestamp(val.seconds, val.nanoseconds).toDate().toISOString();
  return String(val);
}

function docToEvent(data: any): Event {
  return {
    ...data,
    eventDate: tsToString(data.eventDate) || "",
    toDate: tsToString(data.toDate),
    registrationDeadline: tsToString(data.registrationDeadline),
    createdAt: tsToString(data.createdAt) || "",
    updatedAt: tsToString(data.updatedAt) || "",
    deletedAt: tsToString(data.deletedAt),
    facultyCoordinators: data.facultyCoordinators || [],
    studentCoordinators: data.studentCoordinators || [],
  } as Event;
}

// ── Events ────────────────────────────────────────────────────────────────────
export async function getAdminEvents(): Promise<Event[]> {
  const snap = await getDocs(
    query(collection(db, "events"), where("deletedAt", "==", null), orderBy("eventDate", "desc"))
  );
  return snap.docs.map((d) => docToEvent(d.data()));
}

export async function getAdminEvent(eventId: string): Promise<Event | null> {
  const snap = await getDoc(doc(db, "events", eventId));
  return snap.exists() ? docToEvent(snap.data()) : null;
}

export async function getAdminFormFields(eventId: string): Promise<FormField[]> {
  const snap = await getDocs(
    query(collection(db, "events", eventId, "formFields"), orderBy("order", "asc"))
  );
  return snap.docs.map((d) => d.data() as FormField);
}

// ── Registrations ─────────────────────────────────────────────────────────────
export async function getEventRegistrations(eventId: string): Promise<Registration[]> {
  const snap = await getDocs(
    query(collection(db, "registrations"), where("eventId", "==", eventId), where("status", "==", "ACTIVE"), orderBy("registeredAt", "desc"))
  );
  const regs = snap.docs.map((d) => ({
    ...d.data(), registeredAt: tsToString(d.data().registeredAt) || "",
  })) as Registration[];

  // Enrich with user names/emails
  const userIds = [...new Set(regs.map((r) => r.userId))];
  const userMap: Record<string, { name: string; email: string }> = {};
  for (let i = 0; i < userIds.length; i += 30) {
    const batch = userIds.slice(i, i + 30);
    const uSnap = await getDocs(query(collection(db, "users"), where("uid", "in", batch)));
    uSnap.docs.forEach((d) => { const u = d.data(); userMap[u.uid] = { name: u.name, email: u.email }; });
  }

  return regs.map((r) => ({
    ...r,
    userName: userMap[r.userId]?.name,
    userEmail: userMap[r.userId]?.email,
  }));
}

// ── Attendance ────────────────────────────────────────────────────────────────
export async function getEventAttendance(eventId: string): Promise<Attendance[]> {
  const snap = await getDocs(
    query(collection(db, "attendance"), where("eventId", "==", eventId))
  );
  const att = snap.docs.map((d) => ({
    ...d.data(), updatedAt: tsToString(d.data().updatedAt) || "",
  })) as Attendance[];

  const userIds = [...new Set(att.map((a) => a.userId))];
  const userMap: Record<string, { name: string; email: string }> = {};
  for (let i = 0; i < userIds.length; i += 30) {
    const batch = userIds.slice(i, i + 30);
    const uSnap = await getDocs(query(collection(db, "users"), where("uid", "in", batch)));
    uSnap.docs.forEach((d) => { const u = d.data(); userMap[u.uid] = { name: u.name, email: u.email }; });
  }

  return att.map((a) => ({
    ...a,
    userName: userMap[a.userId]?.name || "Unknown",
    userEmail: userMap[a.userId]?.email || a.userId,
  }));
}

// ── Certificates ──────────────────────────────────────────────────────────────
export async function getEventCertificates(eventId: string): Promise<Certificate[]> {
  const snap = await getDocs(
    query(collection(db, "certificates"), where("eventId", "==", eventId))
  );
  return snap.docs.map((d) => ({
    ...d.data(), issuedAt: tsToString(d.data().issuedAt),
  })) as Certificate[];
}

export async function getCertificateTemplate(eventId: string): Promise<CertificateTemplate | null> {
  const snap = await getDoc(doc(db, "certificateTemplates", eventId));
  if (!snap.exists()) return null;
  return { ...snap.data(), uploadedAt: tsToString(snap.data().uploadedAt) || "" } as CertificateTemplate;
}

// ── Admins ────────────────────────────────────────────────────────────────────
export async function getAdmins(): Promise<AdminUser[]> {
  const snap = await getDocs(
    query(collection(db, "users"), where("role", "in", ["admin", "super_admin"]), orderBy("createdAt", "desc"))
  );
  return snap.docs.map((d) => ({
    ...d.data(), createdAt: tsToString(d.data().createdAt) || "",
  })) as AdminUser[];
}

// ── Dashboard Stats ───────────────────────────────────────────────────────────
export async function getDashboardStats(): Promise<DashboardStats> {
  const fn = httpsCallable(functions, "getStats");
  const result = await fn({});
  return (result.data as any) as DashboardStats;
}

// ── Upcoming Events for Dashboard ────────────────────────────────────────────
export async function getUpcomingEvents(n = 5): Promise<Event[]> {
  const snap = await getDocs(
    query(collection(db, "events"), where("deletedAt", "==", null), where("status", "==", "UPCOMING"), orderBy("eventDate", "asc"), limit(n))
  );
  return snap.docs.map((d) => docToEvent(d.data()));
}

export async function getCompletedEvents(n = 5): Promise<Event[]> {
  const snap = await getDocs(
    query(collection(db, "events"), where("deletedAt", "==", null), where("status", "==", "COMPLETED"), orderBy("eventDate", "desc"), limit(n))
  );
  return snap.docs.map((d) => docToEvent(d.data()));
}

export async function getRecentRegistrations(n = 10): Promise<Registration[]> {
  const snap = await getDocs(
    query(collection(db, "registrations"), where("status", "==", "ACTIVE"), orderBy("registeredAt", "desc"), limit(n))
  );
  return snap.docs.map((d) => ({
    ...d.data(), registeredAt: tsToString(d.data().registeredAt) || "",
  })) as Registration[];
}

// ── Cloud Function Callers ────────────────────────────────────────────────────
export const callCreateEvent = (data: any) => httpsCallable(functions, "createEvent")(data);
export const callUpdateEvent = (data: any) => httpsCallable(functions, "updateEvent")(data);
export const callDeleteEvent = (data: { eventId: string }) => httpsCallable(functions, "deleteEvent")(data);
export const callSaveFormFields = (data: any) => httpsCallable(functions, "saveFormFields")(data);
export const callToggleAttendance = (data: any) => httpsCallable(functions, "toggleAttendance")(data);
export const callUploadAttendance = (data: any) => httpsCallable(functions, "uploadAttendance", { timeout: 300000 })(data);
export const callExportAttendance = (data: any) => httpsCallable(functions, "exportAttendance")(data);
export const callGenerateCertificates = (data: any) => httpsCallable(functions, "generateCertificates", { timeout: 540000 })(data);
export const callQueueCertEmails = (data: any) => httpsCallable(functions, "queueCertEmails")(data);
export const callUploadCertTemplate = (data: any) => httpsCallable(functions, "uploadCertificateTemplate", { timeout: 120000 })(data);
export const callSaveCertPlaceholders = (data: any) => httpsCallable(functions, "saveCertificatePlaceholders")(data);
export const callSetAdminRole = (data: any) => httpsCallable(functions, "setAdminRole")(data);
export const callRemoveAdminRole = (data: any) => httpsCallable(functions, "removeAdminRole")(data);
