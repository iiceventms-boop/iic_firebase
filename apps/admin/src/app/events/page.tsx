"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import AdminSidebar from "@/components/AdminSidebar";
import AdminTopbar from "@/components/AdminTopbar";
import { useAdminAuth } from "@/contexts/AuthContext";
import { getAdminEvents, callCreateEvent, callDeleteEvent } from "@/lib/firestore";
import { formatDateRange, getStatusBadgeClass } from "@/lib/utils";
import type { Event, EventCategory, EventMode, FeeType } from "@/types";

const CATEGORIES: EventCategory[] = ["Hackathon","Workshop","Talk","Makeathon","Ideathon","Conclave","Expo"];

export default function AdminEventsPage() {
  const { user, loading: authLoading } = useAdminAuth();
  const router = useRouter();

  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  
  const [filter, setFilter] = useState("upcoming");

  // Form state for create event
  const [form, setForm] = useState({
    title: "", description: "", eventDate: "", toDate: "",
    fromTime: "", toTime: "", venue: "",
    category: "Hackathon" as EventCategory,
    eventMode: "INDIVIDUAL" as EventMode,
    feeType: "FREE" as FeeType, feeAmount: "",
    maxCapacity: "", registrationDeadline: "",
    eventType: "INTERNAL", // internal vs external
  });
  const [posterFile, setPosterFile] = useState<File | null>(null);
  const [facultyCoords, setFacultyCoords] = useState<{name: string, designation?: string}[]>([]);
  const [studentCoords, setStudentCoords] = useState<{name: string, phone?: string}[]>([]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) { router.push("/login"); return; }
    loadEvents();
  }, [user, authLoading]);

  async function loadEvents() {
    setLoading(true);
    try { setEvents(await getAdminEvents()); setError(""); }
    catch { setEvents([]); setError("Could not load events from server."); }
    finally { setLoading(false); }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault(); setError(""); setSaving(true);
    try {
      let posterBase64 = null, posterMimeType = null;
      if (posterFile) {
        const reader = new FileReader();
        posterBase64 = await new Promise<string>((res) => {
          reader.onload = () => res((reader.result as string).split(",")[1]);
          reader.readAsDataURL(posterFile);
        });
        posterMimeType = posterFile.type;
      }

      await callCreateEvent({
        ...form,
        minTeamSize: null,
        maxTeamSize: null,
        feeAmount: form.feeAmount ? parseFloat(form.feeAmount) : null,
        maxCapacity: form.maxCapacity ? parseInt(form.maxCapacity) : null,
        facultyCoordinators: facultyCoords.filter((c) => c.name),
        studentCoordinators: studentCoords.filter((c) => c.name),
        posterBase64,
        posterMimeType,
        toDate: form.toDate || null,
        toTime: form.toTime || null,
        registrationDeadline: form.registrationDeadline || null,
      });

      setSuccess("Event created successfully!");
      setShowModal(false);
      resetForm();
      loadEvents();
    } catch (err: any) {
      let msg = err?.message || "Failed to create event.";
      if (msg === "internal") {
        msg = "Internal Error: Could not connect to the backend function. (Please ensure Firebase functions are deployed or the emulator is running).";
      }
      setError(msg);
    } finally { setSaving(false); }
  }

  function resetForm() {
    setForm({ title:"",description:"",eventDate:"",toDate:"",fromTime:"",toTime:"",venue:"",category:"Hackathon",eventMode:"INDIVIDUAL",feeType:"FREE",feeAmount:"",maxCapacity:"",registrationDeadline:"", eventType: "INTERNAL" });
    setPosterFile(null); setFacultyCoords([]); setStudentCoords([]); setError("");
  }

  const filtered = events.filter((e) => {
    const status = (e.status || "UPCOMING").toLowerCase();
    if (filter === "upcoming") return status !== "completed" && status !== "archived";
    if (filter === "completed") return status === "completed" || status === "archived";
    return true;
  });

  return (
    <div className="admin-layout">
      <AdminSidebar />
      <main className="admin-main">
        <AdminTopbar />

        <div className="admin-content" style={{ backgroundColor: "#F5F6FA", minHeight: "calc(100vh - 70px)", padding: "40px", display: "flex", flexDirection: "column", gap: "24px" }}>
          
          {/* Global Toast Notifications */}
          {(error || success) && (
            <div className="toast-container">
              {error && (
                <div className="toast toast--danger">
                  <div className="toast__icon toast__icon--danger">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="10"></circle>
                      <line x1="15" y1="9" x2="9" y2="15"></line>
                      <line x1="9" y1="9" x2="15" y2="15"></line>
                    </svg>
                  </div>
                  <div className="toast__message">{error}</div>
                  <button className="toast__close" onClick={() => setError("")}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="18" y1="6" x2="6" y2="18"></line>
                      <line x1="6" y1="6" x2="18" y2="18"></line>
                    </svg>
                  </button>
                </div>
              )}
              {success && (
                <div className="toast toast--success">
                  <div className="toast__icon toast__icon--success">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                      <polyline points="22 4 12 14.01 9 11.01"></polyline>
                    </svg>
                  </div>
                  <div className="toast__message">{success}</div>
                  <button className="toast__close" onClick={() => setSuccess("")}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="18" y1="6" x2="6" y2="18"></line>
                      <line x1="6" y1="6" x2="18" y2="18"></line>
                    </svg>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Header row with filters */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <div className="filter-pills" id="adminEventsFilterPills" style={{ margin: 0 }}>
                <button className={`pill ${filter === "upcoming" ? "active" : ""}`} onClick={() => setFilter("upcoming")}>Upcoming Events</button>
                <button className={`pill ${filter === "completed" ? "active" : ""}`} onClick={() => setFilter("completed")}>Completed Events</button>
              </div>

              <button className="btn btn-primary" id="openCreateEventModalBtn"
                onClick={() => setShowModal(true)}
                style={{ width: 34, height: 34, borderRadius: 50, padding: 0, display: "flex", justifyContent: "center", alignItems: "center", background: "#1B005D", border: "none", color: "#fff", cursor: "pointer" }}
                aria-label="Create Event" title="Create Event">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
              </button>
            </div>
          </div>

          {/* Events List Card Table */}
          <div className="admin-section-card" style={{ background: "#ffffff", borderRadius: "20px", padding: "32px 40px", boxShadow: "0 4px 12px rgba(0,0,0,0.03)", border: "1px solid #eaeaea", margin: 0 }}>
            <div className="admin-section-card__body" style={{ padding: 0 }}>
              <div className="table-wrap" style={{ overflowX: "auto" }}>
                <table className="table" style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead style={{ background: "#F8FAFC" }}>
                    <tr>
                      <th style={{ textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px" }}>EVENT TITLE</th>
                      <th style={{ textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px" }}>DATE</th>
                      <th style={{ textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px" }}>TIME</th>
                      <th style={{ textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px" }}>VENUE</th>
                      <th style={{ width: "15%", textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px" }}>EVENT TYPE</th>
                      <th style={{ textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px" }}>REGISTRATIONS</th>
                      <th style={{ textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px" }}>STATUS</th>
                      <th style={{ textAlign: "center", padding: "16px 20px", fontSize: "12px", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "1px" }}>ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody id="adminEventsTableBody">
                    {loading ? (
                      <tr>
                        <td colSpan={8} style={{ textAlign: "center", padding: "48px", color: "#64748B", fontSize: "14px", height: "100px", verticalAlign: "middle" }}>
                          Loading platform events...
                        </td>
                      </tr>
                    ) : filtered.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ textAlign: "center", padding: "48px", color: "#64748B", fontSize: "14px", height: "100px", verticalAlign: "middle" }}>
                          No events match the search/filter criteria.
                        </td>
                      </tr>
                    ) : filtered.map(ev => (
                      <tr key={ev.eventId} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "#334155" }}>
                          <div style={{ fontWeight: 600, color: "var(--text-heading)" }}>{ev.title}</div>
                        </td>
                        <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "#334155" }}>{formatDateRange(ev.eventDate, ev.toDate)}</td>
                        <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "var(--text-muted)" }}>{ev.fromTime || "—"}</td>
                        <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "var(--text-muted)" }}>{ev.venue}</td>
                        <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "#334155" }}>
                          <span className="badge badge-primary" style={{ fontSize: "12px", padding: "4px 8px", borderRadius: "100px", background: "#EEF2FF", color: "#1B005D", fontWeight: 600 }}>{ev.category}</span>
                        </td>
                        <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "#334155", fontWeight: 500 }}>
                          {ev.registrationCount} <span style={{ color: "var(--text-muted)", fontSize: 12 }}>/ {ev.maxCapacity || "∞"}</span>
                        </td>
                        <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "#334155" }}>
                          <span className={getStatusBadgeClass(ev.status)} style={{ fontSize: "12px", padding: "4px 10px", borderRadius: "100px", fontWeight: 600, textTransform: "capitalize" }}>{ev.status.toLowerCase()}</span>
                        </td>
                        <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "#334155" }}>
                          <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                            <Link href={`/events/${ev.eventId}`} className="btn btn-secondary btn-sm" style={{ padding: "6px 14px", fontSize: 13, background: "#f8fafc", color: "#334155", border: "1px solid #e2e8f0", borderRadius: "6px", textDecoration: "none", fontWeight: 600 }}>
                              Manage
                            </Link>
                            {user?.role === "super_admin" && (
                              <button
                                className="btn btn-secondary btn-sm"
                                style={{ padding: "6px 14px", fontSize: 13, color: "#ef4444", border: "1px solid #fee2e2", background: "#fef2f2", borderRadius: "6px", fontWeight: 600, cursor: "pointer" }}
                                onClick={async () => {
                                  if (!confirm(`Delete "${ev.title}"? This cannot be undone.`)) return;
                                  try {
                                    await callDeleteEvent({ eventId: ev.eventId });
                                    setSuccess("Event deleted.");
                                    loadEvents();
                                  } catch (err: any) { setError(err?.message || "Delete failed."); }
                                }}
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* ── Create Event Modal ── */}
      <div className={`modal-overlay ${showModal ? "visible" : "hidden"}`} id="createEventModal">
        <div className="modal" style={{ maxWidth: 700 }}>
          <div className="modal__header">
            <h2 className="modal__title">Create Innovation Event</h2>
            <button className="modal__close" onClick={() => { setShowModal(false); resetForm(); }}>&times;</button>
          </div>

          <form id="createEventForm" style={{ display: "flex", flexDirection: "column", overflow: "hidden", flex: "1 1 auto", minHeight: 0 }} onSubmit={handleCreate}>
            <div className="modal__body">
              <div className="create-event-form">
                
                {/* Title */}
                <div className="form-group full-width">
                  <label className="form-label">Event Title <span>*</span></label>
                  <input type="text" className="form-input" id="eventTitle" placeholder="e.g. Smart India Hackathon 2025" required maxLength={150} value={form.title} onChange={e => setForm({...form, title: e.target.value})} />
                </div>

                {/* Description */}
                <div className="form-group full-width">
                  <label className="form-label">Description <span>*</span></label>
                  <textarea className="form-textarea" id="eventDescription" placeholder="Provide an proper description for the event" required value={form.description} onChange={e => setForm({...form, description: e.target.value})}></textarea>
                </div>

                {/* Date Range */}
                <div style={{ display: "flex", gap: 16, width: "100%" }}>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label">From Date <span>*</span></label>
                    <input type="date" className="form-input" id="eventDate" required value={form.eventDate} onChange={e => setForm({...form, eventDate: e.target.value})} />
                  </div>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label">To Date <span>*</span></label>
                    <input type="date" className="form-input" id="eventToDate" required value={form.toDate} onChange={e => setForm({...form, toDate: e.target.value})} />
                  </div>
                </div>

                {/* Time Range */}
                <div style={{ display: "flex", gap: 16, width: "100%" }}>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label">From Time <span>*</span></label>
                    <input type="time" className="form-input" id="eventFromTime" required value={form.fromTime} onChange={e => setForm({...form, fromTime: e.target.value})} />
                  </div>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label">To Time <span style={{ color: "var(--text-muted)" }}>(Optional)</span></label>
                    <input type="time" className="form-input" id="eventToTime" value={form.toTime} onChange={e => setForm({...form, toTime: e.target.value})} />
                  </div>
                </div> 

                {/* Venue */}
                <div className="form-group">
                  <label className="form-label">Venue <span>*</span></label>
                  <input type="text" className="form-input" id="eventVenue" placeholder="e.g. Main Auditorium" required maxLength={150} value={form.venue} onChange={e => setForm({...form, venue: e.target.value})} />
                </div>

                {/* Type dropdown */}
                <div className="form-group">
                  <label className="form-label">Event Type <span>*</span></label>
                  <select className="form-select" id="eventCategory" required value={form.category} onChange={e => setForm({...form, category: e.target.value as EventCategory})}>
                    <option value="" disabled>Select event type</option>
                    <option value="Hackathon">Hackathon</option>
                    <option value="Workshop">Workshop</option>
                    <option value="Talk">Talk</option>
                    <option value="Ideathon">Ideathon</option>
                    <option value="Conclave">Conclave</option>
                    <option value="Expo">Expo</option>
                    <option value="Makeathon">Makeathon</option>
                  </select>
                </div>

                {/* Registration Type dropdown */}
                <div className="form-group">
                  <label className="form-label">Event Registration Type <span>*</span></label>
                  <select className="form-select" id="eventType" required value={form.eventType} onChange={e => setForm({...form, eventType: e.target.value})}>
                    <option value="" disabled>Select registration type</option>
                    <option value="INTERNAL">Internal (College Only)</option>
                    <option value="EXTERNAL">External (Open for all)</option>
                    <option value="BOTH">Both</option>
                  </select>
                </div>

                {/* Fee Type and Amount */}
                <div style={{ display: "flex", gap: 16, width: "100%", marginTop: 12 }}>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label">Fee Type <span>*</span></label>
                    <select className="form-select" id="eventFeeType" required value={form.feeType} onChange={e => setForm({...form, feeType: e.target.value as FeeType})}>
                      <option value="FREE">Free</option>
                      <option value="PAID">Paid</option>
                    </select>
                  </div>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label">Fee Amount (₹)</label>
                    <input type="number" className="form-input" id="eventFeeAmount" placeholder="e.g. 299" min="1" step="1" disabled={form.feeType !== "PAID"} value={form.feeAmount} onChange={e => setForm({...form, feeAmount: e.target.value})} />
                  </div>
                </div>

                {/* Max Capacity & Registration Deadline */}
                <div className="form-group">
                  <label className="form-label">Max Participants <span style={{ color: "var(--text-muted)" }}>(Optional)</span></label>
                  <input type="number" className="form-input" id="eventMaxCapacity" placeholder="e.g. 500" min="1" value={form.maxCapacity} onChange={e => setForm({...form, maxCapacity: e.target.value})} />
                </div>
                <div className="form-group">
                  <label className="form-label">Registration Deadline <span>*</span></label>
                  <input type="date" className="form-input" id="eventDeadline" required value={form.registrationDeadline} onChange={e => setForm({...form, registrationDeadline: e.target.value})} />
                </div>

                {/* Drag and drop poster upload */}
                <div className="form-group full-width">
                  <label className="form-label">Event Poster</label>
                  <div className="poster-upload" id="posterDropzone" style={{ position: "relative" }}>
                    {posterFile ? (
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
                        <img src={URL.createObjectURL(posterFile)} alt="Poster Preview" style={{ maxHeight: 120, borderRadius: 8, objectFit: "contain" }} />
                        <div style={{ fontSize: 13, color: "var(--text-muted)", fontWeight: 500 }}>{posterFile.name}</div>
                        <div style={{ fontSize: 11, color: "var(--accent-primary)" }}>Click anywhere to change image</div>
                      </div>
                    ) : (
                      <div id="dropzonePlaceholder">
                        <svg className="poster-upload__icon" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ margin: "0 auto 12px", display: "block" }}>
                          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                          <polyline points="17 8 12 3 7 8" />
                          <line x1="12" y1="3" x2="12" y2="15" />
                        </svg>
                        <div className="poster-upload__title">Upload poster image</div>
                        <div className="poster-upload__sub">Supports PNG, JPG, JPEG up to 5MB (Poster Aspect Ratio 4:5 recommended)</div>
                      </div>
                    )}
                    <input type="file" id="posterFileInput" accept="image/*" onChange={e => setPosterFile(e.target.files?.[0] || null)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, cursor: "pointer" }} title="" />
                  </div>
                </div>

                {/* Faculty Coordinators */}
                <div className="form-group full-width" style={{ marginTop: 16, borderTop: "1px solid var(--border-card)", paddingTop: 16 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                    <label className="form-label" style={{ marginBottom: 0 }}>Faculty Coordinators</label>
                    <button type="button" className="btn btn-secondary btn-sm" id="addFacultyCoordBtn" onClick={() => setFacultyCoords([...facultyCoords, {name: "", designation: ""}])}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
                      Add
                    </button>
                  </div>
                  <div id="facultyCoordinatorsContainer" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    {facultyCoords.map((fc, i) => (
                      <div key={i} style={{ display:"flex", gap:8 }}>
                        <input type="text" className="form-input" placeholder="Name" value={fc.name} style={{ flex:1 }} onChange={(e) => { const a=[...facultyCoords]; a[i]={...a[i],name:e.target.value}; setFacultyCoords(a); }} />
                        <input type="text" className="form-input" placeholder="Designation" value={fc.designation} style={{ flex:1 }} onChange={(e) => { const a=[...facultyCoords]; a[i]={...a[i],designation:e.target.value}; setFacultyCoords(a); }} />
                        <button type="button" className="btn btn-secondary" style={{padding:"0 12px"}} onClick={() => setFacultyCoords((c) => c.filter((_,j)=>j!==i))}>×</button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Student Coordinators */}
                <div className="form-group full-width" style={{ marginTop: 8, borderTop: "1px solid var(--border-card)", paddingTop: 16 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                    <label className="form-label" style={{ marginBottom: 0 }}>Student Coordinators</label>
                    <button type="button" className="btn btn-secondary btn-sm" id="addStudentCoordBtn" onClick={() => setStudentCoords([...studentCoords, {name: "", phone: ""}])}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
                      Add
                    </button>
                  </div>
                  <div id="studentCoordinatorsContainer" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    {studentCoords.map((sc, i) => (
                      <div key={i} style={{ display:"flex", gap:8 }}>
                        <input type="text" className="form-input" placeholder="Name" value={sc.name} style={{ flex:1 }} onChange={(e) => { const a=[...studentCoords]; a[i]={...a[i],name:e.target.value}; setStudentCoords(a); }} />
                        <input type="text" className="form-input" placeholder="Phone" value={sc.phone} style={{ flex:1 }} onChange={(e) => { const a=[...studentCoords]; a[i]={...a[i],phone:e.target.value}; setStudentCoords(a); }} />
                        <button type="button" className="btn btn-secondary" style={{padding:"0 12px"}} onClick={() => setStudentCoords((c) => c.filter((_,j)=>j!==i))}>×</button>
                      </div>
                    ))}
                  </div>
                </div>

              </div>
            </div>

            <div className="modal__footer">
              <div style={{ display: "flex", gap: 12, marginLeft: "auto" }}>
                <button type="button" className="btn btn-secondary" onClick={() => { setShowModal(false); resetForm(); }}>Cancel</button>
                <button type="submit" className="btn btn-primary" id="saveEventBtn" disabled={saving}>{saving ? "Creating..." : "Create Event"}</button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
