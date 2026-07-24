// ── Shared Frontend Types (mirrors Firestore schema) ─────────────────────────

export type UserRole = "student" | "admin" | "super_admin";
export type EventCategory =
  | "Hackathon" | "Workshop" | "Talk" | "Makeathon"
  | "Ideathon" | "Conclave" | "Expo";
export type EventStatus = "UPCOMING" | "COMPLETED" | "ARCHIVED" | "TODAY";
export type EventMode = "INDIVIDUAL" | "TEAM";
export type FeeType = "FREE" | "PAID";
export type AttendanceStatus = "PRESENT" | "ABSENT";
export type FieldType = "TEXT" | "NUMBER" | "DROPDOWN" | "CHECKBOX" | "EMAIL" | "TEL" | "TEXTAREA";

export interface Coordinator {
  name: string;
  designation?: string;
  phone?: string;
}

export interface Event {
  eventId: string;
  title: string;
  description: string;
  eventDate: string;      // ISO date string (from Firestore Timestamp.toDate())
  toDate: string | null;
  fromTime: string;
  toTime: string | null;
  venue: string;
  category: EventCategory;
  eventMode: EventMode;
  minTeamSize: number | null;
  maxTeamSize: number | null;
  status: EventStatus;
  posterUrl: string | null;
  maxCapacity: number | null;
  registrationDeadline: string | null;
  feeType: FeeType;
  feeAmount: number | null;
  emailTemplate: string | null;
  emailSubject: string | null;
  facultyCoordinators: Coordinator[];
  studentCoordinators: Coordinator[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  registrationCount: number;
}

export interface FormField {
  fieldId: string;
  label: string;
  type: FieldType;
  isRequired: boolean;
  options: string[] | null;
  order: number;
}

export interface Registration {
  registrationId: string;
  eventId: string;
  userId: string;
  teamId: string | null;
  isTeamLeader: boolean;
  formResponses: Record<string, string>;
  registeredAt: string;
  status: "ACTIVE" | "CANCELLED";
  // Joined fields
  eventTitle?: string;
  eventDate?: string;
  eventVenue?: string;
  posterUrl?: string | null;
  eventStatus?: string;
  attended?: boolean;
  certificateUrl?: string | null;
}

export interface Attendance {
  attendanceId: string;
  registrationId: string;
  eventId: string;
  userId: string;
  status: AttendanceStatus;
  updatedAt: string;
  updatedBy: string;
  // Joined
  userName?: string;
  userEmail?: string;
}

export interface Certificate {
  certificateId: string;
  registrationId: string;
  eventId: string;
  userId: string;
  studentName: string;
  certificateNumber: string;
  verificationToken: string;
  certificateUrl: string | null;
  generatedStatus: "YES" | "NO";
  emailSent: "YES" | "NO" | "QUEUED";
  issuedAt: string | null;
}

export interface CertificateTemplate {
  eventId: string;
  templateUrl: string;
  placeholders: {
    student_name?: PlaceholderConfig;
    reg_number?: PlaceholderConfig;
    event_name?: PlaceholderConfig;
    qr_code?: QrPlaceholderConfig;
  };
  uploadedAt: string;
}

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

export interface AdminUser {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface TeamMember {
  userId: string;
  name: string;
  email: string;
  regNumber?: string;
}

export interface DashboardStats {
  totalEvents: number;
  totalRegistrations: number;
  certificatesGenerated: number;
  upcomingEvents: number;
}
