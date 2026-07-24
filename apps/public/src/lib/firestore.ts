import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  Timestamp,
  QueryConstraint,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "@/lib/firebase";
import type { Event, FormField, Registration, Attendance, Certificate, DashboardStats } from "@/types";

// ── Helper: convert Firestore doc to plain object with ISO strings ─────────────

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

// ── Compute live event status from dates (replaces stored status for reads) ───

export function computeStatus(eventDate: string, toDate: string | null): "UPCOMING" | "COMPLETED" | "TODAY" {
  const todayIST = new Date(
    new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" })
  );
  todayIST.setHours(0, 0, 0, 0);
  const today = todayIST.getTime();

  const start = new Date(eventDate);
  start.setHours(0, 0, 0, 0);
  const end = toDate ? new Date(toDate) : new Date(eventDate);
  end.setHours(23, 59, 59, 999);

  if (today >= start.getTime() && today <= end.getTime()) return "TODAY";
  if (today > end.getTime()) return "COMPLETED";
  return "UPCOMING";
}

// ── Events ────────────────────────────────────────────────────────────────────

export async function getEvents(opts: {
  status?: string;
  limitN?: number;
} = {}): Promise<Event[]> {
  const constraints: QueryConstraint[] = [
    where("deletedAt", "==", null),
    orderBy("eventDate", "desc"),
  ];

  if (opts.limitN) constraints.push(limit(opts.limitN));

  const snap = await getDocs(query(collection(db, "events"), ...constraints));
  return snap.docs
    .map((d) => {
      const e = docToEvent(d.data());
      e.status = computeStatus(e.eventDate, e.toDate) as any;
      return e;
    })
    .filter((e) => {
      if (!opts.status) return true;
      return e.status === opts.status;
    });
}

export async function getEvent(eventId: string): Promise<Event | null> {
  const snap = await getDoc(doc(db, "events", eventId));
  if (!snap.exists()) return null;
  const e = docToEvent(snap.data());
  e.status = computeStatus(e.eventDate, e.toDate) as any;
  return e;
}

export async function getFormFields(eventId: string): Promise<FormField[]> {
  const snap = await getDocs(
    query(
      collection(db, "events", eventId, "formFields"),
      orderBy("order", "asc")
    )
  );
  return snap.docs.map((d) => d.data() as FormField);
}

// ── User Registrations ────────────────────────────────────────────────────────

export async function getUserRegistrations(userId: string): Promise<Registration[]> {
  const snap = await getDocs(
    query(
      collection(db, "registrations"),
      where("userId", "==", userId),
      where("status", "==", "ACTIVE"),
      orderBy("registeredAt", "desc")
    )
  );

  const regs = snap.docs.map((d) => ({
    ...d.data(),
    registeredAt: tsToString(d.data().registeredAt) || "",
  })) as Registration[];

  // Enrich with event data
  await Promise.all(
    regs.map(async (reg) => {
      const eventSnap = await getDoc(doc(db, "events", reg.eventId));
      if (eventSnap.exists()) {
        const e = docToEvent(eventSnap.data());
        reg.eventTitle = e.title;
        reg.eventDate = e.eventDate;
        reg.eventVenue = e.venue;
        reg.posterUrl = e.posterUrl;
      }
    })
  );

  return regs;
}

export async function checkAlreadyRegistered(
  eventId: string,
  userId: string
): Promise<boolean> {
  const snap = await getDocs(
    query(
      collection(db, "registrations"),
      where("eventId", "==", eventId),
      where("userId", "==", userId),
      where("status", "==", "ACTIVE"),
      limit(1)
    )
  );
  return !snap.empty;
}

// ── Cloud Function Callers ────────────────────────────────────────────────────

export const callRegisterForEvent = (data: {
  eventId: string;
  formResponses: Record<string, string>;
}) => httpsCallable(functions, "registerForEvent")(data);

export const callRegisterTeam = (data: {
  eventId: string;
  members: any[];
  formResponses: Record<string, string>;
}) => httpsCallable(functions, "registerTeam")(data);

// ── Certificate Verification (public) ────────────────────────────────────────

export async function verifyCertificate(token: string): Promise<any> {
  const fnUrl = process.env.NEXT_PUBLIC_FUNCTIONS_URL || "";
  const res = await fetch(
    `${fnUrl}/verifyCertificate?token=${encodeURIComponent(token)}`
  );
  return res.json();
}
