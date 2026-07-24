import { Timestamp } from "firebase-admin/firestore";

// ── User & Roles ──────────────────────────────────────────────────────────────

export type UserRole = "student" | "admin" | "super_admin";

export interface UserDoc {
  uid: string;
  name: string;
  email: string;
  photoURL: string | null;
  role: UserRole;
  createdAt: Timestamp;
  lastLoginAt: Timestamp;
  disabled?: boolean;
}

// ── Events ────────────────────────────────────────────────────────────────────

export type EventCategory =
  | "Hackathon"
  | "Workshop"
  | "Talk"
  | "Makeathon"
  | "Ideathon"
  | "Conclave"
  | "Expo";

export type EventStatus = "UPCOMING" | "COMPLETED" | "ARCHIVED";
export type EventType = "INTERNAL" | "EXTERNAL" | "BOTH";
export type EventMode = "INDIVIDUAL" | "TEAM";
export type FeeType = "FREE" | "PAID";

export interface Coordinator {
  name: string;
  designation?: string;
  phone?: string;
}

export interface EventDoc {
  eventId: string;
  title: string;
  description: string;
  eventDate: Timestamp;
  toDate: Timestamp | null;
  fromTime: string;
  toTime: string | null;
  venue: string;
  category: EventCategory;
  eventType: EventType;
  eventMode: EventMode;
  minTeamSize: number | null;
  maxTeamSize: number | null;
  status: EventStatus;
  posterUrl: string | null;
  maxCapacity: number | null;
  registrationDeadline: Timestamp | null;
  feeType: FeeType;
  feeAmount: number | null;
  emailTemplate: string | null;
  emailSubject: string | null;
  facultyCoordinators: Coordinator[];
  studentCoordinators: Coordinator[];
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  deletedAt: Timestamp | null;
  registrationCount: number;
}

// ── Form Fields ───────────────────────────────────────────────────────────────

export type FieldType =
  | "TEXT"
  | "NUMBER"
  | "DROPDOWN"
  | "CHECKBOX"
  | "EMAIL"
  | "TEL"
  | "TEXTAREA";

export interface FormFieldDoc {
  fieldId: string;
  label: string;
  type: FieldType;
  isRequired: boolean;
  options: string[] | null;
  order: number;
}

// ── Registrations ─────────────────────────────────────────────────────────────

export type RegistrationStatus = "ACTIVE" | "CANCELLED";

export interface RegistrationDoc {
  registrationId: string;
  eventId: string;
  userId: string;
  teamId: string | null;
  isTeamLeader: boolean;
  formResponses: Record<string, string>;
  registeredAt: Timestamp;
  status: RegistrationStatus;
}

// ── Teams ─────────────────────────────────────────────────────────────────────

export interface TeamMember {
  userId: string;
  name: string;
  email: string;
  regNumber?: string;
}

export interface TeamDoc {
  teamId: string;
  eventId: string;
  leaderId: string;
  members: TeamMember[];
  createdAt: Timestamp;
}

// ── Attendance ────────────────────────────────────────────────────────────────

export type AttendanceStatus = "PRESENT" | "ABSENT";

export interface AttendanceDoc {
  attendanceId: string;
  registrationId: string;
  eventId: string;
  userId: string;
  status: AttendanceStatus;
  updatedAt: Timestamp;
  updatedBy: string;
}

// ── Certificates ──────────────────────────────────────────────────────────────

export type GeneratedStatus = "YES" | "NO";
export type EmailSentStatus = "YES" | "NO" | "QUEUED";

export interface CertificateDoc {
  certificateId: string;
  registrationId: string;
  eventId: string;
  userId: string;
  studentName: string;
  certificateNumber: string;
  verificationToken: string;
  certificateUrl: string | null;
  generatedStatus: GeneratedStatus;
  emailSent: EmailSentStatus;
  issuedAt: Timestamp | null;
}

// ── Certificate Templates ─────────────────────────────────────────────────────

export interface PlaceholderConfig {
  x: number;
  y: number;
  fontSize?: number;
  fontColor?: string;
  alignment?: "left" | "center" | "right";
  fontFamily?: string;
}

export interface QrPlaceholderConfig {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CertificateTemplateDoc {
  eventId: string;
  templateUrl: string;
  placeholders: {
    student_name?: PlaceholderConfig;
    reg_number?: PlaceholderConfig;
    event_name?: PlaceholderConfig;
    qr_code?: QrPlaceholderConfig;
  };
  uploadedAt: Timestamp;
}

// ── Email Queue ───────────────────────────────────────────────────────────────

export type QueueStatus = "PENDING" | "SENT" | "FAILED";

export interface EmailQueueDoc {
  queueId: string;
  certificateId: string;
  userId: string;
  eventId: string;
  status: QueueStatus;
  createdAt: Timestamp;
  sentAt: Timestamp | null;
  retryCount: number;
}

// ── Audit Logs ────────────────────────────────────────────────────────────────

export interface AuditLogDoc {
  logId: string;
  adminId: string;
  adminEmail: string;
  action: string;
  targetId: string | null;
  targetType: string | null;
  ipAddress: string;
  createdAt: Timestamp;
}

// ── Cloud Function Request/Response types ─────────────────────────────────────

export interface CreateEventRequest {
  title: string;
  description: string;
  eventDate: string; // ISO date string
  toDate: string | null;
  fromTime: string;
  toTime: string | null;
  venue: string;
  category: EventCategory;
  eventType: EventType;
  eventMode: EventMode;
  minTeamSize?: number | null;
  maxTeamSize?: number | null;
  maxCapacity?: number | null;
  registrationDeadline?: string | null;
  feeType: FeeType;
  feeAmount?: number | null;
  emailTemplate?: string | null;
  emailSubject?: string | null;
  facultyCoordinators?: Coordinator[];
  studentCoordinators?: Coordinator[];
  posterBase64?: string | null;
  posterMimeType?: string | null;
}

export interface RegisterIndividualRequest {
  eventId: string;
  formResponses: Record<string, string>;
}

export interface RegisterTeamRequest {
  eventId: string;
  members: TeamMember[];
  formResponses: Record<string, string>;
}

export interface ToggleAttendanceRequest {
  attendanceId: string;
  status: AttendanceStatus;
}

export interface GenerateCertificatesRequest {
  eventId: string;
}

export interface QueueCertEmailsRequest {
  eventId: string;
}

export interface SetAdminRoleRequest {
  targetUid: string;
  role: UserRole;
}
