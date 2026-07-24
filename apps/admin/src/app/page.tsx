"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import AdminSidebar from "@/components/AdminSidebar";
import AdminTopbar from "@/components/AdminTopbar";
import { useAdminAuth } from "@/contexts/AuthContext";
import {
  getDashboardStats, getUpcomingEvents, getRecentRegistrations,
} from "@/lib/firestore";
import { formatDateRange, formatDateTime } from "@/lib/utils";
import type { DashboardStats, Event, Registration } from "@/types";

export default function AdminDashboard() {
  const { user, loading: authLoading } = useAdminAuth();
  const router = useRouter();

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [upcomingEvents, setUpcomingEvents] = useState<Event[]>([]);
  const [recentRegs, setRecentRegs] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!user) { router.push("/login"); return; }

    Promise.all([
      getDashboardStats(),
      getUpcomingEvents(5),
      getRecentRegistrations(8),
    ]).then(([s, events, regs]) => {
      setStats(s as DashboardStats);
      setUpcomingEvents(events);
      setRecentRegs(regs);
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

        <div className="admin-content">
          {/* Welcome Row */}
          <div className="admin-welcome">
            <div className="admin-welcome__content">
              <div className="admin-welcome__title">Welcome back, <span id="adminWelcomeName">{user?.name?.split(" ")[0] || "Admin"}</span></div>
              <p className="admin-welcome__sub">Manage innovation events, build custom registration forms, generate certificates, and track student attendance from one clean dashboard.</p>
              <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
                <Link href="/events" className="btn btn-primary btn-sm">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                  Create Event
                </Link>
                <Link href="/participants" className="btn btn-primary btn-sm">Upload Attendance</Link>
              </div>
            </div>
            <div className="admin-welcome__illustration">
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

          {/* Bottom Grid */}
          <div className="admin-bottom-grid">

            {/* Upcoming Events */}
            <div className="admin-section-card">
              <div className="admin-section-card__header">
                <h3 className="admin-section-card__title">Upcoming Events</h3>
                <Link href="/events" className="btn btn-primary btn-sm">View all</Link>
              </div>
              <div className="admin-section-card__body" style={{ padding: 0 }}>
                <div className="table-wrap" style={{ overflowX: "auto", overflowY: "auto", maxHeight: 209 }}>
                  <table className="table">
                    <thead>
                      <tr>
                        <th style={{ textAlign: "center", width: "18%" }}>Event Title</th>
                        <th style={{ textAlign: "center", width: "15%" }}>Date</th>
                        <th style={{ textAlign: "center", width: "15%" }}>Time</th>
                        <th style={{ textAlign: "center", width: "25%" }}>Venue</th>
                        <th style={{ textAlign: "center", width: "14%" }}>Type</th>
                        <th style={{ textAlign: "center", width: "13%" }}>Registrations</th>
                      </tr>
                    </thead>
                    <tbody>
                      {upcomingEvents.length === 0 ? (
                        <tr>
                          <td colSpan={6} style={{ textAlign: "center", padding: 32, color: "#64748B", fontSize: 13 }}>
                            No upcoming events
                          </td>
                        </tr>
                      ) : (
                        upcomingEvents.map(ev => (
                          <tr key={ev.eventId}>
                            <td style={{ textAlign: "center" }}>{ev.title}</td>
                            <td style={{ textAlign: "center" }}>{ev.eventDate ? ev.eventDate.split('T')[0] : 'N/A'}</td>
                            <td style={{ textAlign: "center" }}>{ev.eventDate ? ev.eventDate.split('T')[1].slice(0,5) : 'N/A'}</td>
                            <td style={{ textAlign: "center" }}>{ev.venue}</td>
                            <td style={{ textAlign: "center" }}>{ev.category}</td>
                            <td style={{ textAlign: "center" }}>{ev.registrationCount}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Recent Registrations Table */}
            <div className="admin-section-card">
              <div className="admin-section-card__header">
                <h3 className="admin-section-card__title">Recent Registrations</h3>
                <Link href="/events" className="btn btn-primary btn-sm">View all</Link>
              </div>
              <div className="admin-section-card__body" style={{ padding: 0 }}>
                <div className="table-wrap" style={{ overflowX: "auto", overflowY: "auto", maxHeight: 209 }}>
                  <table className="table">
                    <thead>
                      <tr>
                        <th style={{ textAlign: "center", width: "30%" }}>Student Email</th>
                        <th style={{ textAlign: "center", width: "40%" }}>Event ID</th>
                        <th style={{ textAlign: "center", width: "30%" }}>Registered At</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentRegs.length === 0 ? (
                        <tr>
                          <td colSpan={3} style={{ textAlign: "center", padding: 32, color: "#64748B", fontSize: 13 }}>
                            No recent registrations
                          </td>
                        </tr>
                      ) : (
                        recentRegs.map(reg => (
                          <tr key={reg.registrationId}>
                            <td style={{ textAlign: "center" }}>{(reg as any).userEmail || reg.userId.slice(0, 8)}</td>
                            <td style={{ textAlign: "center" }}>{reg.eventId.slice(0, 15)}...</td>
                            <td style={{ textAlign: "center" }}>{formatDateTime(reg.registeredAt)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

          </div>
        </div>
      </main>
    </div>
  );
}
