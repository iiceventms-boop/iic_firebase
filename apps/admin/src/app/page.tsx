"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import AdminSidebar from "@/components/AdminSidebar";
import AdminTopbar from "@/components/AdminTopbar";
import { useAdminAuth } from "@/contexts/AuthContext";
import {
  getDashboardStats, getUpcomingEvents, getCompletedEvents,
} from "@/lib/firestore";
import { formatDateRange, formatDateTime } from "@/lib/utils";
import type { DashboardStats, Event, Registration } from "@/types";

export default function AdminDashboard() {
  const { user, loading: authLoading } = useAdminAuth();
  const router = useRouter();

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [upcomingEvents, setUpcomingEvents] = useState<Event[]>([]);
  const [recentEvents, setRecentEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!user) { router.push("/login"); return; }

    Promise.all([
      getDashboardStats(),
      getUpcomingEvents(5),
      getCompletedEvents(5),
    ]).then(([s, events, events2]) => {
      setStats(s as DashboardStats);
      setUpcomingEvents(events as Event[]);
      setRecentEvents(events2 as Event[]);
    }).catch(console.error)
      .finally(() => setLoading(false));
  }, [user, authLoading, router]);

  if (authLoading || loading) {
    return (
      <div className="admin-layout">
        <AdminSidebar />
        <main className="admin-main">
          <AdminTopbar />
          <div className="admin-content" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '50vh' }}>
            <div style={{ color: '#64748B', fontSize: 14 }}>Loading dashboard...</div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="admin-layout">
      <AdminSidebar />
      <main className="admin-main">
        <AdminTopbar />

        <div className="admin-content" style={{ backgroundColor: "#F5F6FA", minHeight: "calc(100vh - 70px)", padding: "40px", display: "flex", flexDirection: "column", gap: "24px" }}>
          
          {/* Welcome Card */}
          <div className="admin-welcome" style={{ background: "#ffffff", borderRadius: "20px", padding: "36px 40px", boxShadow: "0 4px 12px rgba(0,0,0,0.03)", display: "flex", justifyContent: "space-between", alignItems: "center", border: "1px solid #eaeaea" }}>
            <div className="admin-welcome__content" style={{ maxWidth: "600px" }}>
              <div className="admin-welcome__title" style={{ fontSize: "24px", fontWeight: 800, color: "#1B005D", marginBottom: "12px" }}>Welcome back, <span id="adminWelcomeName">{user?.name?.split(" ")[0] || "Admin"}</span></div>
              <p className="admin-welcome__sub" style={{ fontSize: "14px", color: "#64748B", lineHeight: 1.6, marginBottom: "24px" }}>Manage innovation events, build custom registration forms, generate certificates,<br/>and track student attendance from one clean dashboard.</p>
              <div style={{ display: "flex", gap: "12px" }}>
                <Link href="/events" className="btn" style={{ background: "#1B005D", color: "#fff", padding: "10px 18px", borderRadius: "8px", fontSize: "13px", fontWeight: 600, display: "flex", alignItems: "center", gap: "8px", textDecoration: "none" }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                  Create Event
                </Link>
                <Link href="/participants" className="btn" style={{ background: "#1B005D", color: "#fff", padding: "10px 18px", borderRadius: "8px", fontSize: "13px", fontWeight: 600, textDecoration: "none" }}>Upload Attendance</Link>
              </div>
            </div>
            <div className="admin-welcome__illustration" style={{ flexShrink: 0 }}>
              <svg width="140" height="100" viewBox="0 0 140 100" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="10" y="15" width="60" height="70" rx="8" fill="#EEF2FF" stroke="#C7D2FE" strokeWidth="1.5"/>
                <rect x="18" y="27" width="44" height="6" rx="3" fill="#A5B4FC"/>
                <rect x="18" y="39" width="36" height="4" rx="2" fill="#C7D2FE"/>
                <rect x="18" y="49" width="40" height="4" rx="2" fill="#C7D2FE"/>
                <rect x="18" y="59" width="30" height="4" rx="2" fill="#E0E7FF"/>
                <rect x="70" y="20" width="60" height="65" rx="8" fill="#F5F3FF" stroke="#DDD6FE" strokeWidth="1.5"/>
                <circle cx="100" cy="42" r="12" fill="#DDD6FE"/>
                <path d="M94 42l4 4 8-8" stroke="#7C3AED" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <rect x="78" y="60" width="44" height="5" rx="2.5" fill="#C4B5FD"/>
                <rect x="82" y="71" width="36" height="4" rx="2" fill="#DDD6FE"/>
                <rect x="5" y="5" width="16" height="16" rx="4" fill="#1B005D" opacity="0.15"/>
                <rect x="119" y="75" width="14" height="14" rx="3" fill="#22C55E" opacity="0.2"/>
              </svg>
            </div>
          </div>

          {/* Upcoming Events */}
          <div className="admin-section-card" style={{ background: "#ffffff", borderRadius: "20px", padding: "32px 40px", boxShadow: "0 4px 12px rgba(0,0,0,0.03)", border: "1px solid #eaeaea", marginBottom: 0 }}>
            <div className="admin-section-card__header" style={{ padding: "0 0 24px 0", borderBottom: "none", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 className="admin-section-card__title" style={{ fontSize: "16px", fontWeight: 600, color: "#1B005D", margin: 0 }}>Upcoming Events</h3>
              <Link href="/events" className="btn" style={{ background: "#1B005D", color: "#fff", padding: "8px 20px", borderRadius: "8px", fontSize: "13px", fontWeight: 600, textDecoration: "none" }}>View all</Link>
            </div>
            <div className="admin-section-card__body" style={{ padding: 0 }}>
              <div className="table-wrap" style={{ overflowX: "auto" }}>
                <table className="table" style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead style={{ background: "#F8FAFC" }}>
                    <tr>
                      <th style={{ textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px", width: "18%" }}>EVENT TITLE</th>
                      <th style={{ textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px", width: "15%" }}>DATE</th>
                      <th style={{ textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px", width: "15%" }}>TIME</th>
                      <th style={{ textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px", width: "25%" }}>VENUE</th>
                      <th style={{ textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px", width: "14%" }}>TYPE</th>
                      <th style={{ textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px", width: "13%" }}>REGISTRATIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {upcomingEvents.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ textAlign: "center", padding: "48px", color: "#64748B", fontSize: "14px", height: "100px", verticalAlign: "middle" }}>
                          No upcoming events scheduled.
                        </td>
                      </tr>
                    ) : (
                      upcomingEvents.map(ev => (
                        <tr key={ev.eventId} style={{ borderBottom: "1px solid #f1f5f9" }}>
                          <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "#334155" }}>{ev.title}</td>
                          <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "#334155" }}>{ev.eventDate ? ev.eventDate.split('T')[0] : 'N/A'}</td>
                          <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "#334155" }}>{ev.eventDate ? ev.eventDate.split('T')[1].slice(0,5) : 'N/A'}</td>
                          <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "#334155" }}>{ev.venue}</td>
                          <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "#334155" }}>{ev.category}</td>
                          <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "#334155" }}>{ev.registrationCount}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Recent Events Table */}
          <div className="admin-section-card" style={{ background: "#ffffff", borderRadius: "20px", padding: "32px 40px", boxShadow: "0 4px 12px rgba(0,0,0,0.03)", border: "1px solid #eaeaea", marginBottom: 0 }}>
            <div className="admin-section-card__header" style={{ padding: "0 0 24px 0", borderBottom: "none", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 className="admin-section-card__title" style={{ fontSize: "16px", fontWeight: 600, color: "#1B005D", margin: 0 }}>Recent Events</h3>
              <Link href="/events" className="btn" style={{ background: "#1B005D", color: "#fff", padding: "8px 20px", borderRadius: "8px", fontSize: "13px", fontWeight: 600, textDecoration: "none" }}>View all</Link>
            </div>
            <div className="admin-section-card__body" style={{ padding: 0 }}>
              <div className="table-wrap" style={{ overflowX: "auto" }}>
                <table className="table" style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead style={{ background: "#F8FAFC" }}>
                    <tr>
                      <th style={{ textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px", width: "18%" }}>EVENT TITLE</th>
                      <th style={{ textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px", width: "15%" }}>DATE</th>
                      <th style={{ textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px", width: "15%" }}>TIME</th>
                      <th style={{ textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px", width: "25%" }}>VENUE</th>
                      <th style={{ textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px", width: "14%" }}>TYPE</th>
                      <th style={{ textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px", width: "13%" }}>REGISTRATIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentEvents.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ textAlign: "center", padding: "48px", color: "#64748B", fontSize: "14px", height: "100px", verticalAlign: "middle" }}>
                          No completed events found.
                        </td>
                      </tr>
                    ) : (
                      recentEvents.map(ev => (
                        <tr key={ev.eventId} style={{ borderBottom: "1px solid #f1f5f9" }}>
                          <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "#334155" }}>{ev.title}</td>
                          <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "#334155" }}>{ev.eventDate ? ev.eventDate.split('T')[0] : 'N/A'}</td>
                          <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "#334155" }}>{ev.eventDate ? ev.eventDate.split('T')[1].slice(0,5) : 'N/A'}</td>
                          <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "#334155" }}>{ev.venue}</td>
                          <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "#334155" }}>{ev.category}</td>
                          <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "#334155" }}>{ev.registrationCount}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
