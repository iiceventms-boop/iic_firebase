"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useAuth } from "@/contexts/AuthContext";
import { getUserRegistrations } from "@/lib/firestore";
import { formatDate, formatDateRange, formatTime } from "@/lib/utils";
import type { Registration } from "@/types";

export default function MyRegistrationsPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentFilter, setCurrentFilter] = useState("all");

  useEffect(() => {
    if (authLoading) return;
    if (!user) { router.push("/login"); return; }

    getUserRegistrations(user.uid)
      .then((regs) => setRegistrations(regs))
      .catch(() => setRegistrations([]))
      .finally(() => setLoading(false));
  }, [user, authLoading, router]);

  const filtered = registrations.filter(reg => {
    const status = (reg.eventStatus || "UPCOMING").toLowerCase();
    if (currentFilter === "all") return true;
    return status === currentFilter;
  });

  if (authLoading || loading) {
    return (
      <div className="page-my-regs">
        <Navbar />
        <div className="events-header">
          <div className="events-header__inner">
            <h1 className="events-header__title">My Registrations</h1>
            <p className="events-header__sub">Track your event registrations, attendance, and certificates</p>
          </div>
        </div>
        <main className="section">
          <div className="container">
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {[1, 2, 3].map((i) => (
                <div key={i} style={{ background: "var(--bg-card)", border: "1px solid var(--border-card)", borderRadius: "var(--radius-card)", padding: 16, display: "flex", gap: 16 }}>
                  <div className="skeleton" style={{ width: 100, height: 120, borderRadius: 8, flexShrink: 0 }}></div>
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 10, paddingTop: 4 }}>
                    <div className="skeleton skeleton-line short"></div>
                    <div className="skeleton skeleton-line long"></div>
                    <div className="skeleton skeleton-line medium"></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="page-my-regs">
      <Navbar />

      <div className="events-header">
        <div className="events-header__inner">
          <h1 className="events-header__title">My Registrations</h1>
          <p className="events-header__sub">Track your event registrations, attendance, and certificates</p>
        </div>
      </div>

      <main className="section">
        <div className="container">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, marginBottom: "var(--space-lg)" }}>
            <div className="filter-pills" id="regFilterPills">
              <button className={`pill ${currentFilter === "all" ? "active" : ""}`} onClick={() => setCurrentFilter("all")}>All</button>
              <button className={`pill ${currentFilter === "upcoming" ? "active" : ""}`} onClick={() => setCurrentFilter("upcoming")}>Upcoming</button>
              <button className={`pill ${currentFilter === "today" ? "active" : ""}`} onClick={() => setCurrentFilter("today")}>Today</button>
              <button className={`pill ${currentFilter === "completed" ? "active" : ""}`} onClick={() => setCurrentFilter("completed")}>Completed</button>
            </div>
            <div id="regCount" style={{ fontSize: "var(--text-sm)", color: "var(--text-muted)" }}>
              {filtered.length} registration{filtered.length !== 1 ? "s" : ""}
            </div>
          </div>

          <div id="regList" style={{ display: "flex", flexDirection: "column", gap: "var(--space-md)" }}>
            {filtered.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state__icon">
                  <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                </div>
                <h3 className="empty-state__title">No registrations found</h3>
                <p className="empty-state__text">
                  {currentFilter === "all" ? "You haven't registered for any events yet." : `No ${currentFilter} events.`}
                </p>
                <Link href="/events" className="btn btn-primary">Browse Events</Link>
              </div>
            ) : (
              filtered.map((reg) => (
                <RegistrationCard key={reg.registrationId} reg={reg} />
              ))
            )}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

function RegistrationCard({ reg }: { reg: Registration }) {
  const status = (reg.eventStatus || "upcoming").toLowerCase();
  
  const attended = reg.attended !== undefined ? reg.attended : false; // Default to false if missing
  const hasCert = reg.certificateUrl ? reg.certificateUrl : null;
  
  let dateStr = reg.eventDate ? formatDate(reg.eventDate) : "—";
  if (reg.eventDate) {
    // Attempting to append time if we had it, but we don't store it in Registration document directly.
    // Assuming just date is fine for now, or could format from the firestore.
  }

  const statusClass = status === "completed" ? "badge-success" : status === "today" ? "badge-warning" : "badge-primary";
  const statusLabel = status === "completed" ? "Completed" : status === "today" ? "Today" : "Upcoming";

  const posterSrc = reg.posterUrl || `https://placehold.co/100x120/1A1A6C/ffffff?text=Event`;

  return (
    <div className="my-reg-card">
      <img className="my-reg-card__thumb" src={posterSrc} alt={reg.eventTitle || "Event"} loading="lazy" />
      <div className="my-reg-card__body">
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
          <div className="my-reg-card__title">{reg.eventTitle || "Unknown Event"}</div>
          <span className={`badge ${statusClass}`}>{statusLabel}</span>
        </div>
        <div className="my-reg-card__meta">
          <span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ display: "inline", marginRight: 4 }}><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
            {dateStr}
          </span>
          <span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ display: "inline", marginRight: 4 }}><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></svg>
            {reg.eventVenue || "IIC Campus"}
          </span>
          {status === "completed" && (
            <span>
              Attendance: <strong style={{ color: attended ? "var(--accent-success)" : "var(--accent-danger)" }}>{attended ? "✓ Present" : "✗ Absent"}</strong>
            </span>
          )}
        </div>
        <div className="my-reg-card__actions">
          <Link href={`/events/${reg.eventId}`} className="btn btn-secondary btn-sm">View Event</Link>
          {hasCert ? (
            <a href={hasCert} target="_blank" className="btn btn-success btn-sm" download rel="noopener noreferrer">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ marginRight: 4, display: "inline" }}>
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Download Certificate
            </a>
          ) : status === "completed" ? (
            <span className="badge badge-muted">Certificate Pending</span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
