"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import AdminSidebar from "@/components/AdminSidebar";
import AdminTopbar from "@/components/AdminTopbar";
import { useAdminAuth } from "@/contexts/AuthContext";
import { getAdminEvents, getEventCertificates, getCertificateTemplate, callGenerateCertificates, callQueueCertEmails } from "@/lib/firestore";
import { formatDateRange, formatDate } from "@/lib/utils";
import type { Event, Certificate, CertificateTemplate } from "@/types";

export default function CertificatesPage() {
  const { user, loading: authLoading } = useAdminAuth();
  const router = useRouter();
  const [events, setEvents] = useState<Event[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [certTemplate, setCertTemplate] = useState<CertificateTemplate | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{type:"success"|"error";text:string}|null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) { router.push("/login"); return; }
    loadEvents();
  }, [user, authLoading]);

  async function loadEvents() {
    setLoading(true);
    try {
      const allEvents = await getAdminEvents();
      setEvents(allEvents.filter(ev => ev.status === "COMPLETED" || ev.status === "ARCHIVED"));
    } catch(e) {}
    setLoading(false);
  }

  async function selectEvent(ev: Event) {
    setSelectedEvent(ev);
    setCertificates([]);
    setCertTemplate(null);
    try {
      const [certs, tmpl] = await Promise.all([
        getEventCertificates(ev.eventId),
        getCertificateTemplate(ev.eventId),
      ]);
      setCertificates(certs);
      setCertTemplate(tmpl);
    } catch(e) {}
  }

  const showMsg = (type:"success"|"error", text:string) => { setMsg({type,text}); setTimeout(()=>setMsg(null),5000); };

  async function handleGenerate() {
    if (!selectedEvent) return;
    if (!certTemplate) { showMsg("error","No certificate template found. Upload a template in the event detail page first."); return; }
    if (!confirm("Generate PDF certificates for all present attendees?")) return;
    setSaving(true);
    try {
      const result = await callGenerateCertificates({ eventId: selectedEvent.eventId });
      showMsg("success", (result.data as any).message || "Done.");
      setCertificates(await getEventCertificates(selectedEvent.eventId));
    } catch (err:any) { showMsg("error", err?.message || "Generation failed."); }
    setSaving(false);
  }

  async function handleQueueEmails() {
    if (!selectedEvent) return;
    if (!confirm("Queue emails for all generated certificates?")) return;
    setSaving(true);
    try {
      const result = await callQueueCertEmails({ eventId: selectedEvent.eventId });
      showMsg("success", (result.data as any).message || "Queued.");
      setCertificates(await getEventCertificates(selectedEvent.eventId));
    } catch (err:any) { showMsg("error", err?.message || "Queuing failed."); }
    setSaving(false);
  }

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

          {/* VIEW 1: Completed Events List */}
          {!selectedEvent && (
            <div id="eventsView" style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
              <p style={{ color: "#64748B", fontSize: "15px", margin: 0 }}>
                Select a completed event to configure certificates, view present students, and send certificate emails.
              </p>
              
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
                                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "#CBD5E1" }}><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89L17 22l-5-3-5 3 1.523-9.11"/></svg>
                                <span>Loading completed events...</span>
                              </div>
                            </td>
                          </tr>
                        ) : events.length === 0 ? (
                          <tr>
                            <td colSpan={6} style={{ textAlign: "center", padding: "48px", color: "#64748B", fontSize: "14px", height: "100px", verticalAlign: "middle" }}>No completed events available.</td>
                          </tr>
                        ) : events.map(ev => (
                          <tr key={ev.eventId} style={{ borderBottom: "1px solid #f1f5f9" }}>
                            <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "#334155", fontWeight: 600 }}>{ev.title}</td>
                            <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "#334155" }}>{formatDateRange(ev.eventDate, ev.toDate)}</td>
                            <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "var(--text-muted)" }}>{ev.venue}</td>
                            <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "#334155" }}><span className="badge badge-primary" style={{ fontSize: "12px", padding: "4px 8px", borderRadius: "100px", background: "#EEF2FF", color: "#1B005D", fontWeight: 600 }}>{ev.category}</span></td>
                            <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "#334155", fontWeight: 500 }}>{ev.registrationCount}</td>
                            <td style={{ textAlign: "center", padding: "20px", fontSize: "14px", color: "#334155" }}>
                              <button className="btn btn-secondary btn-sm" onClick={() => selectEvent(ev)} style={{ padding: "6px 14px", fontSize: 13, background: "#f8fafc", color: "#334155", border: "1px solid #e2e8f0", borderRadius: "6px", fontWeight: 600, cursor: "pointer" }}>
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

          {/* VIEW 2: Event Certificates configuration and present students list */}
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
                      <span style={{ color: "var(--text-muted)", cursor: "pointer" }} onClick={() => setSelectedEvent(null)}>Send Certificates</span>
                      <span style={{ margin: "0 6px" }}>›</span>
                      <span style={{ color: "var(--text-body)" }}>Certificate Configuration & Delivery</span>
                    </div>
                    <h2 style={{ marginTop: 2, marginBottom: 0, fontSize: 24, fontWeight: 700, color: "var(--text-heading)", fontFamily: "'Poppins', sans-serif" }}>
                      {selectedEvent.title}
                    </h2>
                  </div>
                </div>
              </div>

              {/* Certificate Template Status */}
              <div className="admin-section-card" style={{ marginBottom: 24 }}>
                <div className="admin-section-card__body" style={{ display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
                  <div style={{ width: 120, height: 85, borderRadius: 8, border: "1px solid #e2e8f0", background: "#f8fafc", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    {certTemplate?.templateUrl ? (
                      <img src={certTemplate.templateUrl} alt="Template Preview" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    ) : (
                      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#cbd5e1" strokeWidth="1.5"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
                    )}
                  </div>
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <h4 style={{ fontSize: 15, fontWeight: 600, color: "var(--text-heading)", margin: "0 0 4px" }}>
                      {certTemplate ? "Template Configured" : "No Template Configured"}
                    </h4>
                    <p style={{ fontSize: 13, color: "var(--text-muted)", margin: 0 }}>
                      {certTemplate ? "The certificate design is ready. You can now generate and send certificates." : "Please upload a certificate template in the event details page."}
                    </p>
                  </div>
                </div>
              </div>

              {/* Present Students & Certificates Table Section */}
              <div style={{ marginTop: 32, marginBottom: 16, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
                <h2 style={{ fontSize: 20, fontWeight: 700, color: "var(--text-heading)", fontFamily: "'Poppins', sans-serif", margin: 0 }}>
                  Present Students & Delivery Status
                </h2>
                <div style={{ display: "flex", gap: 12 }}>
                  <button className="btn" disabled={saving || !certTemplate} onClick={handleGenerate} style={{ backgroundColor: "#1B005D", color: "white", border: "none", borderRadius: 50, padding: "10px 24px", fontWeight: 600, fontSize: 14, display: "inline-flex", alignItems: "center", gap: 8 }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89L17 22l-5-3-5 3 1.523-9.11"/></svg>
                    Generate Certificates
                  </button>
                  <button className="btn" disabled={saving || certificates.filter(c => c.generatedStatus === "YES").length === 0} onClick={handleQueueEmails} style={{ backgroundColor: "#1B005D", color: "white", border: "none", borderRadius: 50, padding: "10px 24px", fontWeight: 600, fontSize: 14, display: "inline-flex", alignItems: "center", gap: 8 }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
                    Send Email
                  </button>
                </div>
              </div>

              <div className="admin-section-card">
                <div className="admin-section-card__body" style={{ padding: 0 }}>
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th style={{ textAlign: "center" }}>Name</th>
                          <th style={{ textAlign: "center" }}>Email</th>
                          <th style={{ textAlign: "center" }}>Certificate Generated</th>
                          <th style={{ textAlign: "center" }}>Email Status</th>
                          <th style={{ textAlign: "center" }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {certificates.length === 0 ? (
                          <tr>
                            <td colSpan={5} style={{ textAlign: "center", padding: 32, color: "var(--text-muted)", fontSize: 13 }}>
                              No present students or records found.
                            </td>
                          </tr>
                        ) : certificates.map(cert => (
                          <tr key={cert.certificateId}>
                            <td style={{ fontWeight: 500 }}>{cert.studentName}</td>
                            <td style={{ textAlign: "center", color: "var(--text-muted)", fontSize: 13 }}>—</td>
                            <td style={{ textAlign: "center" }}>
                              <span className={`badge ${cert.generatedStatus === "YES" ? "badge-success" : "badge-secondary"}`}>{cert.generatedStatus}</span>
                            </td>
                            <td style={{ textAlign: "center" }}>
                              <span className={`badge ${cert.emailSent === "YES" ? "badge-success" : cert.emailSent === "QUEUED" ? "badge-primary" : "badge-secondary"}`}>{cert.emailSent}</span>
                            </td>
                            <td style={{ textAlign: "center" }}>
                              {cert.certificateUrl ? (
                                <a href={cert.certificateUrl} target="_blank" rel="noopener noreferrer" className="btn btn-xs btn-secondary" style={{ borderRadius: 50 }}>Download PDF</a>
                              ) : "—"}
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
