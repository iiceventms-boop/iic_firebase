// ── Date & Time Utilities (matches existing PHP/JS behavior) ─────────────────

const IST_LOCALE = "en-IN";
const IST_TZ = { timeZone: "Asia/Kolkata" };

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString(IST_LOCALE, {
    ...IST_TZ,
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function formatDateRange(
  startStr: string | null,
  endStr: string | null | undefined
): string {
  if (!startStr) return "";
  const start = new Date(startStr);
  if (!endStr || endStr === startStr) return formatDate(startStr);
  const end = new Date(endStr);

  const sDay = start.toLocaleDateString(IST_LOCALE, { ...IST_TZ, day: "numeric" });
  const eDay = end.toLocaleDateString(IST_LOCALE, { ...IST_TZ, day: "numeric" });
  const sMonth = start.toLocaleDateString(IST_LOCALE, { ...IST_TZ, month: "long" });
  const eMonth = end.toLocaleDateString(IST_LOCALE, { ...IST_TZ, month: "long" });
  const sYear = start.toLocaleDateString(IST_LOCALE, { ...IST_TZ, year: "numeric" });
  const eYear = end.toLocaleDateString(IST_LOCALE, { ...IST_TZ, year: "numeric" });

  if (sYear === eYear && sMonth === eMonth) {
    return `${sDay} – ${eDay} ${sMonth} ${sYear}`;
  }
  if (sYear === eYear) {
    return `${sDay} ${sMonth} – ${eDay} ${eMonth} ${sYear}`;
  }
  return `${formatDate(startStr)} – ${formatDate(endStr)}`;
}

export function formatTime(timeStr: string | null | undefined): string {
  if (!timeStr) return "";
  const [h, m] = timeStr.split(":");
  const hours = parseInt(h, 10);
  const suffix = hours >= 12 ? "PM" : "AM";
  const h12 = hours % 12 || 12;
  return `${h12}:${m} ${suffix}`;
}

export function formatDateTime(isoStr: string | null | undefined): string {
  if (!isoStr) return "";
  const d = new Date(isoStr);
  return d.toLocaleString(IST_LOCALE, {
    ...IST_TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function isDeadlinePassed(deadline: string | null | undefined): boolean {
  if (!deadline) return false;
  const d = new Date(deadline);
  d.setHours(23, 59, 59, 999);
  return new Date() > d;
}

// ── String Utilities ──────────────────────────────────────────────────────────

export function escapeHTML(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function capitalize(str: string): string {
  if (!str) return "";
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
}

export function truncate(str: string, maxLen: number): string {
  if (!str || str.length <= maxLen) return str;
  return str.slice(0, maxLen - 3) + "...";
}

export function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
}

// ── URL Utilities ─────────────────────────────────────────────────────────────

export function getParam(name: string): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get(name);
}

// ── Class Name Utility ────────────────────────────────────────────────────────

export function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(" ");
}

// ── Status Badge Helpers ──────────────────────────────────────────────────────

export function getStatusBadgeClass(status: string): string {
  switch (status?.toUpperCase()) {
    case "UPCOMING": return "badge badge-primary";
    case "TODAY": return "badge badge-success";
    case "COMPLETED": return "badge badge-secondary";
    case "ARCHIVED": return "badge";
    default: return "badge";
  }
}

export function getFeeLabel(feeType: string, feeAmount: number | null): string {
  if (feeType === "PAID" && feeAmount) return `₹${feeAmount}`;
  return "Free";
}
