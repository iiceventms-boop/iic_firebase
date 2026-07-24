"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import AdminSidebar from "@/components/AdminSidebar";
import AdminTopbar from "@/components/AdminTopbar";
import { useAdminAuth } from "@/contexts/AuthContext";
import { getAdminEvents, callUploadAttendance, callExportAttendance, getEventAttendance, callToggleAttendance } from "@/lib/firestore";
import { formatDateRange } from "@/lib/utils";
import type { Event, Attendance } from "@/types";

export default function ParticipantsPage() {
  const { user, loading: authLoading } = useAdminAuth();
  const router = useRouter();

  const [events, setEvents] = useState<Event[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type:"success"|"error"; text:string }|null>(null);
  
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | "PRESENT" | "ABSENT">("");

  useEffect(() => {
    if (authLoading) return;
    if (!user) { router.push("/login"); return; }
    loadEvents();
  }, [user, authLoading]);

  async function loadEvents() {
    setLoading(true);
    try { setEvents(await getAdminEvents()); } catch(e) {}
    setLoading(false);
  }

  async function selectEvent(ev: Event) {
    setSelectedEvent(ev);
    setAttendance([]);
    setSearch("");
    setStatusFilter("");
    try { setAttendance(await getEventAttendance(ev.eventId)); } catch(e) {}
  }

  const showMsg = (type:"success"|"error", text:string) => {
    setMsg({type,text}); setTimeout(()=>setMsg(null),5000);
  };

  async function handleUpload(file: File) {
    if (!selectedEvent) return;
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = (reader.result as string).split(",")[1];
      setSaving(true);
      try {
        const result = await callUploadAttendance({ eventId: selectedEvent.eventId, fileBase64: base64, fileExt: ext });
        showMsg("success", (result.data as any).message || "Uploaded.");
        setAttendance(await getEventAttendance(selectedEvent.eventId));
      } catch (err:any) { showMsg("error", err?.message || "Upload failed."); }
      setSaving(false);
    };
    reader.readAsDataURL(file);
  }

  async function handleExport() {
    if (!selectedEvent) return;
    setSaving(true);
    try {
      const result = await callExportAttendance({ eventId: selectedEvent.eventId });
      const csv = (result.data as any).csv;
      const blob = new Blob([csv], { type:"text/csv" });
      const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href=url; a.download=`attendance_${selectedEvent.eventId}.csv`; a.click(); URL.revokeObjectURL(url);
    } catch (err:any) { showMsg("error", err?.message || "Export failed."); }
    setSaving(false);
  }

  async function handleToggleAttendance(attendanceId: string, currentStatus: string) {
    const newStatus = currentStatus === "PRESENT" ? "ABSENT" : "PRESENT";
    try {
      await callToggleAttendance({ attendanceId, status: newStatus });
      setAttendance((prev) => prev.map((a) => a.attendanceId === attendanceId ? { ...a, status: newStatus as any } : a));
    } catch (err: any) { showMsg("error", err?.message || "Failed to toggle attendance."); }
  }

  const presentCount = attendance.filter(a => a.status === "PRESENT").length;
  const filtered = attendance.filter(a => {
    const matchSearch = !search || a.userName?.toLowerCase().includes(search.toLowerCase()) || a.userEmail?.toLowerCase().includes(search.toLowerCase());
    const matchStatus = !statusFilter || a.status === statusFilter;
    return matchSearch && matchStatus;
  });

  return (
    <div className="admin-layout">
      <AdminSidebar />
      <main className="admin-main">
        <AdminTopbar />
        
        <div className="admin-content" style={{ backgroundColor: "#F5F6FA", minHeight: "calc(100vh - 70px)", padding: "40px", display: "flex", flexDirection: "column", gap: "24px" }}>
          {msg && (
            <div className={`alert alert--${msg.type==="success"?"success":"danger"}`} style={{ margin: 0 }}>
              {msg.text}
            </div>
          )}

          {/* VIEW 1: Events List */}
          {!selectedEvent && (
            <div id="eventsView" style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
              <p style={{ color: "#64748B", fontSize: "15px", margin: 0 }}>Select an event to upload attendance and download the participants data.</p>
              
              <div className="admin-section-card" style={{ background: "#ffffff", borderRadius: "20px", padding: "32px 40px", boxShadow: "0 4px 12px rgba(0,0,0,0.03)", border: "1px solid #eaeaea", margin: 0 }}>
                <div className="admin-section-card__body" style={{ padding: 0 }}>
                  <div className="table-wrap" style={{ overflowX: "auto" }}>
                    <table className="table" style={{ width: "100%", borderCollapse: "collapse" }}>
                      <thead style={{ background: "#F8FAFC" }}>
                        <tr>
                          <th style={{ textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px" }}>EVENT TITLE</th>
                          <th style={{ textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px" }}>DATE</th>
                          <th style={{ textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px" }}>VENUE</th>
                          <th style={{ textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px" }}>TYPE</th>
                          <th style={{ textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px" }}>REGISTRATIONS</th>
                          <th style={{ textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px" }}>ACTIONS</th>
                        </tr>
                      </thead>
                      <tbody>
                        {loading ? (
                          <tr>
                            <td colSpan={6} style={{ textAlign: "center", padding: "48px", color: "#64748B", fontSize: "14px", height: "100px", verticalAlign: "middle" }}>
                              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12 }}>
                                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ animation: "spin 1s linear infinite", color: "#CBD5E1" }}><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"/><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"/><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"/></svg>
                                <span>Loading events...</span>
                              </div>
                            </td>
                          </tr>
                        ) : events.length === 0 ? (
                          <tr>
                            <td colSpan={6} style={{ textAlign: "center", padding: "48px", color: "#64748B", fontSize: "14px", height: "100px", verticalAlign: "middle" }}>No events available.</td>
                          </tr>
                        ) : events.map(ev => (
                          <tr key={ev.eventId}>
                            <td style={{ fontWeight: 600, color: "var(--text-heading)" }}>{ev.title}</td>
                            <td style={{ textAlign: "center" }}>{formatDateRange(ev.eventDate, ev.toDate)}</td>
                            <td style={{ textAlign: "center", color: "var(--text-muted)" }}>{ev.venue}</td>
                            <td style={{ textAlign: "center" }}><span className="badge badge-primary">{ev.category}</span></td>
                            <td style={{ textAlign: "center", fontWeight: 500 }}>{ev.registrationCount}</td>
                            <td style={{ textAlign: "center" }}>
                              <button className="btn btn-secondary btn-sm" onClick={() => selectEvent(ev)} style={{ padding: "4px 12px", fontSize: 13 }}>
                                Select
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* VIEW 2: Participants for Event */}
          {selectedEvent && (
            <div id="participantsView">
              {/* Header */}
              <div style={{ marginBottom: 24, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  <button onClick={() => setSelectedEvent(null)} style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: "var(--text-muted)", display: "flex", alignItems: "center", transition: "color 0.15s" }}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
                  </button>
                  <div>
                    <div style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 500, letterSpacing: "0.04em" }}>
                      <span style={{ color: "var(--text-muted)", cursor: "pointer" }} onClick={() => setSelectedEvent(null)}>Upload Attendance</span>
                      <span style={{ margin: "0 6px" }}>›</span>
                      <span style={{ color: "var(--text-body)" }}>Event Details</span>
                    </div>
                    <h2 style={{ marginTop: 2, marginBottom: 0, fontSize: 24, fontWeight: 700, color: "var(--text-heading)", fontFamily: "'Poppins', sans-serif" }}>
                      {selectedEvent.title}
                    </h2>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 12 }}>
                  <input type="file" id="importCsvInput" accept=".csv,.txt,.xlsx,.xls" style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; if (f) handleUpload(f); e.target.value = ""; }} />
                  <button className="btn btn-primary" onClick={() => document.getElementById("importCsvInput")?.click()} disabled={saving} style={{ borderRadius: 50 }}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                    Import List
                  </button>
                  <button className="btn btn-secondary" onClick={handleExport} disabled={saving} style={{ borderRadius: 50 }}>
                    Export CSV
                  </button>
                </div>
              </div>

              {/* Stats Row */}
              <div className="admin-stats-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
                <div className="admin-stat-card">
                  <div className="admin-stat-card__header">
                    <span className="admin-stat-card__title">Total Participants</span>
                    <div className="admin-stat-card__icon" style={{ background: "rgba(27,0,93,0.1)", color: "#1B005D" }}>
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
                    </div>
                  </div>
                  <div className="admin-stat-card__value">{attendance.length}</div>
                </div>
                <div className="admin-stat-card">
                  <div className="admin-stat-card__header">
                    <span className="admin-stat-card__title">Present</span>
                    <div className="admin-stat-card__icon" style={{ background: "rgba(34,197,94,0.1)", color: "#22C55E" }}>
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="20 6 9 17 4 12"/></svg>
                    </div>
                  </div>
                  <div className="admin-stat-card__value">{presentCount}</div>
                </div>
                <div className="admin-stat-card">
                  <div className="admin-stat-card__header">
                    <span className="admin-stat-card__title">Pending / Absent</span>
                    <div className="admin-stat-card__icon" style={{ background: "rgba(245,158,11,0.1)", color: "#F59E0B" }}>
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                    </div>
                  </div>
                  <div className="admin-stat-card__value">{attendance.length - presentCount}</div>
                </div>
              </div>

              {/* Filters Bar */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap", marginTop: 24, marginBottom: 16 }}>
                <div style={{ position: "relative", minWidth: 300 }}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ position: "absolute", left: 16, top: "50%", transform: "translateY(-50%)" }}><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                  <input type="text" className="form-input" placeholder="Search by name or email..." value={search} onChange={e => setSearch(e.target.value)} style={{ paddingLeft: 42, height: 40, borderRadius: 50 }} autoComplete="off" />
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <label style={{ fontSize: 13, fontWeight: 500, color: "var(--text-muted)" }}>Status:</label>
                  <select className="form-select" style={{ height: 40, borderRadius: 50, padding: "0 16px" }} value={statusFilter} onChange={e => setStatusFilter(e.target.value as any)}>
                    <option value="">All Statuses</option>
                    <option value="PRESENT">Present</option>
                    <option value="ABSENT">Absent</option>
                  </select>
                </div>
              </div>

              {/* Participants Table */}
              <div className="admin-section-card">
                <div className="admin-section-card__body" style={{ padding: 0 }}>
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Name</th>
                          <th>Email</th>
                          <th>Status</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filtered.length === 0 ? (
                          <tr>
                            <td colSpan={4} style={{ textAlign: "center", padding: 48, color: "var(--text-muted)", fontSize: 13 }}>
                              No participants found.
                            </td>
                          </tr>
                        ) : filtered.map(att => (
                          <tr key={att.attendanceId}>
                            <td style={{ fontWeight: 500 }}>{att.userName || att.userId.slice(0, 8)}</td>
                            <td style={{ fontSize: 12, color: "var(--text-muted)" }}>{att.userEmail || ""}</td>
                            <td>
                              <span className={`badge ${att.status === "PRESENT" ? "badge-success" : "badge-secondary"}`}>
                                {att.status}
                              </span>
                            </td>
                            <td>
                              <button
                                className={`btn btn-xs ${att.status === "PRESENT" ? "btn-secondary" : "btn-success"}`}
                                onClick={() => handleToggleAttendance(att.attendanceId, att.status)}
                                style={{ borderRadius: 50 }}
                              >
                                Mark {att.status === "PRESENT" ? "Absent" : "Present"}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

            </div>
          )}

        </div>
      </main>
    </div>
  );
}
