"use client";

import { useEffect, useState, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import AdminSidebar from "@/components/AdminSidebar";
import AdminTopbar from "@/components/AdminTopbar";
import { useAdminAuth } from "@/contexts/AuthContext";
import {
  getAdminEvent, getAdminFormFields, getEventRegistrations,
  getEventCertificates, getCertificateTemplate,
  callUpdateEvent, callSaveFormFields,
  callGenerateCertificates, callQueueCertEmails,
  callUploadCertTemplate, callSaveCertPlaceholders,
} from "@/lib/firestore";
import { formatDate, formatDateRange, formatDateTime, getStatusBadgeClass } from "@/lib/utils";
import type {
  Event, FormField, Registration, Certificate,
  CertificateTemplate, FieldType, EventCategory, EventMode, FeeType,
} from "@/types";

type Tab = "info" | "builder" | "registrations" | "certificates";
const CATEGORIES: EventCategory[] = ["Hackathon","Workshop","Talk","Makeathon","Ideathon","Conclave","Expo"];
const FIELD_TYPES: { value: FieldType; label: string }[] = [
  { value:"TEXT", label:"Text" },
  { value:"TEXTAREA", label:"Text Area" },
  { value:"NUMBER", label:"Number" },
  { value:"EMAIL", label:"Email" },
  { value:"TEL", label:"Phone" },
  { value:"DROPDOWN", label:"Dropdown" },
  { value:"CHECKBOX", label:"Checkbox" },
];

export default function AdminEventDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { user, loading: authLoading } = useAdminAuth();
  const eventId = params?.id as string;

  const [activeTab, setActiveTab] = useState<Tab>("info");
  const [event, setEvent] = useState<Event | null>(null);
  const [formFields, setFormFields] = useState<FormField[]>([]);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [certTemplate, setCertTemplate] = useState<CertificateTemplate | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // ── Details edit form state ─────────────────────────────────────────────────
  const [editForm, setEditForm] = useState<Partial<Event>>({});
  const [posterFile, setPosterFile] = useState<File | null>(null);
  const [facultyCoords, setFacultyCoords] = useState<{name:string, designation?:string}[]>([]);
  const [studentCoords, setStudentCoords] = useState<{name:string, phone?:string}[]>([]);

  // ── Form builder state ──────────────────────────────────────────────────────
  const [fields, setFields] = useState<Omit<FormField, "fieldId">[]>([]);

  // ── Certificate builder state ───────────────────────────────────────────────
  const [templateFile, setTemplateFile] = useState<File | null>(null);
  const [placeholders, setPlaceholders] = useState<CertificateTemplate["placeholders"]>({});
  const [canvasImg, setCanvasImg] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [editingPlaceholder, setEditingPlaceholder] = useState<string | null>(null);
  const [canvasSize, setCanvasSize] = useState({ w: 800, h: 600 });
  const [previewOpen, setPreviewOpen] = useState(false);

  const showMsg = (type: "success" | "error", text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 5000);
  };

  useEffect(() => {
    if (authLoading) return;
    if (!user) { router.push("/login"); return; }
    if (!eventId) { router.push("/events"); return; }
    loadAll();
  }, [user, authLoading, eventId]);

  async function loadAll() {
    setLoading(true);
    try {
      const [ev, flds, regs, certs, tmpl] = await Promise.all([
        getAdminEvent(eventId),
        getAdminFormFields(eventId),
        getEventRegistrations(eventId),
        getEventCertificates(eventId),
        getCertificateTemplate(eventId),
      ]);
      if (!ev) { router.push("/events"); return; }
      setEvent(ev);
      setEditForm(ev);
      setFacultyCoords(ev.facultyCoordinators || []);
      setStudentCoords(ev.studentCoordinators || []);
      setFormFields(flds);
      setFields(flds.map(({ fieldId, ...rest }) => rest));
      setRegistrations(regs);
      setCertificates(certs);
      setCertTemplate(tmpl);
      if (tmpl) {
        setPlaceholders(tmpl.placeholders || {});
        setCanvasImg(tmpl.templateUrl);
      }
    } catch (err) { console.error(err); }
    setLoading(false);
  }

  // ── Tab: Info — Save ─────────────────────────────────────────────────────
  async function handleSaveDetails(e: React.FormEvent) {
    e.preventDefault(); setSaving(true);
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
      await callUpdateEvent({ 
        eventId, 
        ...editForm, 
        posterBase64, 
        posterMimeType,
        facultyCoordinators: facultyCoords.filter(c => c.name),
        studentCoordinators: studentCoords.filter(c => c.name),
      });
      showMsg("success", "Event updated successfully.");
      await loadAll();
    } catch (err: any) { showMsg("error", err?.message || "Update failed."); }
    setSaving(false);
  }

  // ── Tab: Form Builder — Save ────────────────────────────────────────────────
  async function handleSaveFormFields(e: React.FormEvent) {
    e.preventDefault(); setSaving(true);
    try {
      await callSaveFormFields({ eventId, fields });
      showMsg("success", "Form fields saved.");
      await loadAll();
    } catch (err: any) { showMsg("error", err?.message || "Save failed."); }
    setSaving(false);
  }

  function addField() {
    setFields((f) => [...f, { label: "", type: "TEXT", isRequired: false, options: null, order: f.length }]);
  }
  function updateField(i: number, updates: Partial<FormField>) {
    setFields((f) => f.map((field, idx) => idx === i ? { ...field, ...updates } : field));
  }
  function removeField(i: number) {
    setFields((f) => f.filter((_, idx) => idx !== i).map((field, idx) => ({ ...field, order: idx })));
  }

  // ── Tab: Certificates ─────────────────────────────────────────────────────
  async function handleUploadTemplate(file: File) {
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = (reader.result as string).split(",")[1];
      setSaving(true);
      try {
        const result = await callUploadCertTemplate({ eventId, fileBase64: base64, mimeType: file.type });
        showMsg("success", "Template uploaded. You can now position the placeholders.");
        setCanvasImg((result.data as any).templateUrl);
        await loadAll();
      } catch (err: any) { showMsg("error", err?.message || "Upload failed."); }
      setSaving(false);
    };
    reader.readAsDataURL(file);
  }

  async function handleSavePlaceholders() {
    setSaving(true);
    try {
      await callSaveCertPlaceholders({ eventId, placeholders });
      showMsg("success", "Configuration saved.");
    } catch (err: any) { showMsg("error", err?.message || "Save failed."); }
    setSaving(false);
  }

  async function handleGenerateCerts() {
    if (!confirm("Generate certificates for all present attendees?")) return;
    setSaving(true);
    try {
      const result = await callGenerateCertificates({ eventId });
      const data = (result.data as any);
      showMsg("success", `${data.message}`);
      await loadAll();
    } catch (err: any) { showMsg("error", err?.message || "Generation failed."); }
    setSaving(false);
  }

  async function handleQueueEmails() {
    if (!confirm("Queue certificate emails for all generated certificates?")) return;
    setSaving(true);
    try {
      const result = await callQueueCertEmails({ eventId });
      const data = (result.data as any);
      showMsg("success", `${data.message}`);
      await loadAll();
    } catch (err: any) { showMsg("error", err?.message || "Queuing failed."); }
    setSaving(false);
  }

  function handleCanvasClick(e: React.MouseEvent<HTMLDivElement>) {
    // Basic logic to handle placeholder positioning would go here,
    // though the UI will mirror the legacy app where a placeholder pill is clicked and then placed.
  }

  if (authLoading || loading) {
    return (
      <div className="admin-layout">
        <AdminSidebar />
        <main className="admin-main">
          <AdminTopbar />
          <div className="admin-content">
            <div className="skeleton" style={{ height: 300, borderRadius: 12 }} />
          </div>
        </main>
      </div>
    );
  }

  if (!event) return null;

  return (
    <>
      <style>{`
        /* Certificate Builder Styles */
        .cert-builder { display: flex; flex-direction: column; gap: 24px; }
        .cert-canvas-container { background: #f1f5f9; border-radius: 12px; padding: 20px; display: flex; justify-content: center; align-items: center; overflow: auto; border: 1px dashed #cbd5e1; margin-bottom: 20px; }
        .cert-canvas { position: relative; background: white; box-shadow: 0 10px 30px rgba(0,0,0,0.1); transform-origin: top left; }
        .cert-canvas img { width: 100%; height: auto; display: block; user-select: none; pointer-events: none; }
        .draggable-placeholder { position: absolute; background: rgba(27,0,93,0.15); border: 2px dashed var(--accent-primary); padding: 6px 12px; border-radius: 4px; color: var(--accent-primary); font-weight: 600; font-size: 14px; cursor: move; user-select: none; white-space: nowrap; transform: translate(-50%, -50%); z-index: 10; }
        .draggable-placeholder.active { background: rgba(27,0,93,0.9); color: white; border-style: solid; box-shadow: 0 4px 12px rgba(0,0,0,0.2); }
        .qr-placeholder { position: absolute; border: 2px dashed #16A34A; background: rgba(22,163,74,0.1); color: #16A34A; display: flex; align-items: center; justify-content: center; cursor: move; user-select: none; z-index: 10; transform: translate(-50%, -50%); }
        .qr-placeholder.active { background: rgba(22,163,74,0.9); color: white; border-style: solid; box-shadow: 0 4px 12px rgba(0,0,0,0.2); }
        .qr-placeholder svg { pointer-events: none; }
        .placeholder-pill { background: #f1f5f9; border: 1px solid #cbd5e1; padding: 6px 12px; border-radius: 6px; font-size: 13px; font-weight: 500; color: #475569; cursor: pointer; user-select: none; transition: all 0.2s; }
        .placeholder-pill:hover { background: #e2e8f0; border-color: #94a3b8; }
        .placeholder-pill.added { background: #dbeafe; border-color: #bfdbfe; color: #1e3a8a; opacity: 0.6; cursor: default; }

        /* Certificate Preview Modal */
        .cert-preview-overlay {
          position: fixed; inset: 0; z-index: 9999;
          background: rgba(0,0,0,0.7); backdrop-filter: blur(6px);
          display: none; align-items: center; justify-content: center;
          padding: 24px;
          animation: certFadeIn 0.25s ease;
        }
        .cert-preview-overlay.active { display: flex; }
        @keyframes certFadeIn { from { opacity: 0; } to { opacity: 1; } }
        
        .cert-preview-modal {
          background: white; border-radius: 16px;
          max-width: 960px; width: 100%; max-height: 90vh;
          display: flex; flex-direction: column;
          overflow: hidden; box-shadow: 0 25px 60px rgba(0,0,0,0.3);
          animation: certSlideUp 0.3s ease;
        }
        @keyframes certSlideUp { from { transform: translateY(30px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        
        .cert-preview-modal__header {
          display: flex; justify-content: space-between; align-items: center;
          padding: 20px 24px; border-bottom: 1px solid #e2e8f0;
          flex-shrink: 0;
        }
        .cert-preview-modal__header h3 {
          font-size: 18px; font-weight: 700; color: var(--text-heading);
          font-family: 'Poppins', sans-serif; margin: 0;
          display: flex; align-items: center; gap: 10px;
        }
        .cert-preview-modal__close {
          background: #f1f5f9; border: none; width: 36px; height: 36px;
          border-radius: 50%; cursor: pointer; display: flex;
          align-items: center; justify-content: center;
          color: #64748b; transition: all 0.2s;
        }
        .cert-preview-modal__close:hover { background: #e2e8f0; color: #1e293b; }
        
        .cert-preview-modal__body {
          padding: 24px; display: flex; justify-content: center;
          background: #f8fafc; overflow: auto; flex-grow: 1; min-height: 0;
        }
      `}</style>
      <div className="admin-layout">
        <AdminSidebar />
        <main className="admin-main">
          <AdminTopbar />

          <div className="admin-content" style={{ backgroundColor: "#F5F6FA", minHeight: "calc(100vh - 70px)", padding: "40px" }}>
            {msg && (
              <div className={`alert alert--${msg.type === "success" ? "success" : "danger"}`} style={{ marginBottom: 20 }}>
                {msg.text}
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <Link href="/events" style={{ color: "var(--text-muted)", display: "flex", alignItems: "center", transition: "color 0.15s" }} aria-label="Back to events">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" /></svg>
                </Link>
                <div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 500, letterSpacing: "0.04em" }}>
                    <Link href="/events" style={{ color: "var(--text-muted)", textDecoration: "none" }}>Manage Events</Link>
                    <span style={{ margin: "0 6px" }}>›</span>
                    <span style={{ color: "var(--text-body)" }}>Event Details</span>
                  </div>
                  <h1 className="admin-page-title" id="topbarEventTitle" style={{ marginTop: 2, marginBottom: 0, fontSize: 24 }}>
                    Event Details
                  </h1>
                </div>
              </div>
              <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                <span className={getStatusBadgeClass(event.status)} id="adminEventStatusBadge">{event.status}</span>
              </div>
            </div>

            {/* Tabs */}
            <div className="admin-tabs">
              <button className={`admin-tab ${activeTab === "info" ? "active" : ""}`} onClick={() => setActiveTab("info")}>Event Info</button>
              <button className={`admin-tab ${activeTab === "builder" ? "active" : ""}`} onClick={() => setActiveTab("builder")}>Form Builder</button>
              <button className={`admin-tab ${activeTab === "registrations" ? "active" : ""}`} onClick={() => setActiveTab("registrations")}>Registrations</button>
              <button className={`admin-tab ${activeTab === "certificates" ? "active" : ""}`} onClick={() => setActiveTab("certificates")}>Certificates</button>
            </div>

            {/* ── TAB 1: EVENT INFO ── */}
            {activeTab === "info" && (
              <div className="admin-tab-panel active" id="panel-info">
                <div className="event-details-layout">
                  {/* LEFT COLUMN */}
                  <div className="admin-section-card">
                    <div className="admin-section-card__header">
                      <h3 className="admin-section-card__title">Basic Parameters</h3>
                      <span style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 500 }}>All fields required unless noted</span>
                    </div>
                    <div className="admin-section-card__body">
                      <form id="editEventForm" onSubmit={handleSaveDetails}>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 20 }}>
                          <div className="form-group">
                            <label className="form-label">Event Title <span>*</span></label>
                            <input type="text" className="form-input" required maxLength={150} value={editForm.title || ""} onChange={e => setEditForm({ ...editForm, title: e.target.value })} />
                          </div>
                          <div className="form-group">
                            <label className="form-label">Description <span>*</span></label>
                            <textarea className="form-textarea" required value={editForm.description || ""} onChange={e => setEditForm({ ...editForm, description: e.target.value })}></textarea>
                          </div>
                          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
                            <div className="form-group">
                              <label className="form-label">From Date <span>*</span></label>
                              <input type="date" className="form-input" required value={editForm.eventDate?.slice(0, 10) || ""} onChange={e => setEditForm({ ...editForm, eventDate: e.target.value })} />
                            </div>
                            <div className="form-group">
                              <label className="form-label">To Date <span>*</span></label>
                              <input type="date" className="form-input" required value={editForm.toDate?.slice(0, 10) || ""} onChange={e => setEditForm({ ...editForm, toDate: e.target.value })} />
                            </div>
                          </div>
                          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
                            <div className="form-group">
                              <label className="form-label">From Time <span>*</span></label>
                              <input type="time" className="form-input" required value={editForm.fromTime || ""} onChange={e => setEditForm({ ...editForm, fromTime: e.target.value })} />
                            </div>
                            <div className="form-group">
                              <label className="form-label">To Time <span style={{ color: "var(--text-muted)" }}>(Optional)</span></label>
                              <input type="time" className="form-input" value={editForm.toTime || ""} onChange={e => setEditForm({ ...editForm, toTime: e.target.value })} />
                            </div>
                          </div>
                          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
                            <div className="form-group">
                              <label className="form-label">Venue <span>*</span></label>
                              <input type="text" className="form-input" required maxLength={150} value={editForm.venue || ""} onChange={e => setEditForm({ ...editForm, venue: e.target.value })} />
                            </div>
                            <div className="form-group">
                              <label className="form-label">Event Type <span>*</span></label>
                              <select className="form-select" required value={editForm.category || ""} onChange={e => setEditForm({ ...editForm, category: e.target.value as EventCategory })}>
                                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                              </select>
                            </div>
                          </div>
                          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
                            <div className="form-group">
                              <label className="form-label">Event Registration Type <span>*</span></label>
                              <select className="form-select" required value={editForm.eventType || "EXTERNAL"} onChange={e => setEditForm({ ...editForm, eventType: e.target.value as any })}>
                                <option value="INTERNAL">Internal</option>
                                <option value="EXTERNAL">External</option>
                              </select>
                            </div>
                            <div className="form-group">
                              <label className="form-label">Max Capacity <span style={{ color: "var(--text-muted)" }}>(Optional)</span></label>
                              <input type="number" className="form-input" placeholder="e.g. 500" min="1" value={editForm.maxCapacity || ""} onChange={e => setEditForm({ ...editForm, maxCapacity: parseInt(e.target.value) })} />
                            </div>
                          </div>
                          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
                            <div className="form-group">
                              <label className="form-label">Fee Type <span>*</span></label>
                              <select className="form-select" required value={editForm.feeType || "FREE"} onChange={e => setEditForm({ ...editForm, feeType: e.target.value as FeeType })}>
                                <option value="FREE">Free</option>
                                <option value="PAID">Paid</option>
                              </select>
                            </div>
                            <div className="form-group">
                              <label className="form-label">Fee Amount (₹)</label>
                              <input type="number" className="form-input" placeholder="e.g. 299" min="1" step="1" disabled={editForm.feeType !== "PAID"} value={editForm.feeAmount || ""} onChange={e => setEditForm({ ...editForm, feeAmount: parseFloat(e.target.value) })} />
                            </div>
                          </div>
                          <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 20 }}>
                            <div className="form-group">
                              <label className="form-label">Registration Deadline <span>*</span></label>
                              <input type="date" className="form-input" required value={editForm.registrationDeadline?.slice(0, 10) || ""} onChange={e => setEditForm({ ...editForm, registrationDeadline: e.target.value })} />
                            </div>

                            {/* Faculty Coordinators */}
                            <div className="form-group" style={{ marginTop: 16, borderTop: "1px solid var(--border-light)", paddingTop: 16 }}>
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                                <label className="form-label" style={{ margin: 0 }}>Faculty Coordinators</label>
                                <button type="button" className="btn btn-secondary" style={{ padding: "4px 12px", fontSize: 12 }} onClick={() => setFacultyCoords([...facultyCoords, {name: "", designation: ""}])}>+ Add</button>
                              </div>
                              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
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
                            <div className="form-group" style={{ marginTop: 8, borderTop: "1px solid var(--border-light)", paddingTop: 16, marginBottom: 8 }}>
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                                <label className="form-label" style={{ margin: 0 }}>Student Coordinators</label>
                                <button type="button" className="btn btn-secondary" style={{ padding: "4px 12px", fontSize: 12 }} onClick={() => setStudentCoords([...studentCoords, {name: "", phone: ""}])}>+ Add</button>
                              </div>
                              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                                {studentCoords.map((sc, i) => (
                                  <div key={i} style={{ display:"flex", gap:8 }}>
                                    <input type="text" className="form-input" placeholder="Name" value={sc.name} style={{ flex:1 }} onChange={(e) => { const a=[...studentCoords]; a[i]={...a[i],name:e.target.value}; setStudentCoords(a); }} />
                                    <input type="text" className="form-input" placeholder="Phone" value={sc.phone} style={{ flex:1 }} onChange={(e) => { const a=[...studentCoords]; a[i]={...a[i],phone:e.target.value}; setStudentCoords(a); }} />
                                    <button type="button" className="btn btn-secondary" style={{padding:"0 12px"}} onClick={() => setStudentCoords((c) => c.filter((_,j)=>j!==i))}>×</button>
                                  </div>
                                ))}
                              </div>
                            </div>

                            <div className="form-group" style={{ marginTop: 8, borderTop: "1px solid var(--border-light)", paddingTop: 16 }}>
                              <label className="form-label">Email Subject <span style={{ color: "var(--text-muted)" }}>(Optional)</span></label>
                              <input type="text" className="form-input" placeholder="e.g. Thank you for registering for {{event_title}}" value={(editForm as any).emailSubject || ""} onChange={e => setEditForm({ ...editForm, emailSubject: e.target.value } as any)} />
                            </div>
                            <div className="form-group">
                              <label className="form-label">Email Body Template <span style={{ color: "var(--text-muted)" }}>(Optional)</span></label>
                              <textarea className="form-textarea" placeholder="Custom email body sent upon registration..." rows={5} value={(editForm as any).emailTemplate || ""} onChange={e => setEditForm({ ...editForm, emailTemplate: e.target.value } as any)}></textarea>
                              <p style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 6, lineHeight: 1.5 }}>
                                Available placeholders: 
                                <code className="insert-placeholder" style={{ fontSize: 11, background: "#f1f5f9", padding: "1px 4px", borderRadius: 3, cursor: "pointer", transition: "background 0.2s" }} onMouseOver={(e: any) => e.target.style.background="#e2e8f0"} onMouseOut={(e: any) => e.target.style.background="#f1f5f9"}>{`{{student_name}}`}</code>
                                <code className="insert-placeholder" style={{ fontSize: 11, background: "#f1f5f9", padding: "1px 4px", borderRadius: 3, cursor: "pointer", transition: "background 0.2s", marginLeft: 4 }} onMouseOver={(e: any) => e.target.style.background="#e2e8f0"} onMouseOut={(e: any) => e.target.style.background="#f1f5f9"}>{`{{event_title}}`}</code>
                                <code className="insert-placeholder" style={{ fontSize: 11, background: "#f1f5f9", padding: "1px 4px", borderRadius: 3, cursor: "pointer", transition: "background 0.2s", marginLeft: 4 }} onMouseOver={(e: any) => e.target.style.background="#e2e8f0"} onMouseOut={(e: any) => e.target.style.background="#f1f5f9"}>{`{{event_date}}`}</code>
                                <code className="insert-placeholder" style={{ fontSize: 11, background: "#f1f5f9", padding: "1px 4px", borderRadius: 3, cursor: "pointer", transition: "background 0.2s", marginLeft: 4 }} onMouseOver={(e: any) => e.target.style.background="#e2e8f0"} onMouseOut={(e: any) => e.target.style.background="#f1f5f9"}>{`{{venue}}`}</code>
                              </p>
                            </div>

                          </div>
                        </div>
                        <div style={{ marginTop: 24, display: "flex", justifyContent: "flex-end", gap: 12 }}>
                          <button type="button" className="btn btn-secondary" onClick={() => loadAll()}>Discard Changes</button>
                          <button type="submit" className="btn btn-primary" disabled={saving}>
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" /><polyline points="17 21 17 13 7 13 7 21" /><polyline points="7 3 7 8 15 8" /></svg>
                            Save Changes
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>

                  {/* RIGHT COLUMN: Poster Upload */}
                  <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-gap)" }}>
                    <div className="admin-section-card">
                      <div className="admin-section-card__header">
                        <h3 className="admin-section-card__title">Event Poster</h3>
                      </div>
                      <div className="admin-section-card__body">
                        <div className="poster-upload">
                          {!posterFile && !event.posterUrl ? (
                            <div style={{ textAlign: "center", padding: "40px 20px" }}>
                              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ margin: "0 auto 12px", display: "block", color: "var(--text-muted)" }}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></svg>
                              <div className="poster-upload__title">Upload poster image</div>
                            </div>
                          ) : (
                            <div className="poster-preview">
                              <img src={posterFile ? URL.createObjectURL(posterFile) : event.posterUrl!} alt="Poster" />
                            </div>
                          )}
                          <input type="file" accept="image/*" onChange={e => setPosterFile(e.target.files?.[0] || null)} style={{ marginTop: 16 }} />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── TAB 2: FORM BUILDER ── */}
            {activeTab === "builder" && (
              <div className="admin-tab-panel active">
                <div className="admin-section-card">
                  <div className="admin-section-card__header">
                    <h3 className="admin-section-card__title">Custom Registration Form Fields</h3>
                    <button className="btn btn-primary btn-sm" onClick={addField}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
                      Add Field
                    </button>
                  </div>
                  <div className="admin-section-card__body">
                    <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 20, lineHeight: 1.5 }}>
                      Default fields (Name, Email, Roll Number, Department, Phone) are automatically included. Create custom fields below for team parameters, branch requirements, or specific files.
                    </p>
                    <form className="form-builder" onSubmit={handleSaveFormFields}>
                      <div className="field-list">
                        {fields.length === 0 ? (
                          <div style={{ textAlign: "center", padding: "40px 24px", color: "var(--text-muted)", border: "1.5px dashed var(--border-card)", borderRadius: "var(--radius-card)", fontSize: 13 }}>
                            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ margin: "0 auto 12px", display: "block", color: "#CBD5E1" }}><rect x="3" y="3" width="18" height="18" rx="2" /><line x1="9" y1="9" x2="15" y2="9" /><line x1="9" y1="13" x2="15" y2="13" /><line x1="9" y1="17" x2="12" y2="17" /></svg>
                            No custom fields yet. Click <strong>"Add Field"</strong> to build dynamic forms.
                          </div>
                        ) : fields.map((field, i) => (
                          <div key={i} style={{ marginBottom: 16, background: "#f8fafc", padding: 16, borderRadius: 8, border: "1px solid var(--border-card)" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
                              <span style={{ fontWeight: 600, color: "#1B005D" }}>Field {i + 1}</span>
                              <button type="button" className="btn btn-secondary btn-sm" style={{ padding: "2px 8px" }} onClick={() => removeField(i)}>Remove</button>
                            </div>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 16 }}>
                              <div className="form-group">
                                <label className="form-label">Label</label>
                                <input type="text" className="form-input" value={field.label} required onChange={e => updateField(i, { label: e.target.value })} />
                              </div>
                              <div className="form-group">
                                <label className="form-label">Type</label>
                                <select className="form-input" value={field.type} onChange={e => updateField(i, { type: e.target.value as FieldType, options: null })}>
                                  {FIELD_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                                </select>
                              </div>
                              <div className="form-group" style={{ display: "flex", alignItems: "center", gap: 8, paddingTop: 20 }}>
                                <input type="checkbox" id={`req_${i}`} checked={field.isRequired} onChange={e => updateField(i, { isRequired: e.target.checked })} />
                                <label htmlFor={`req_${i}`} style={{ margin: 0 }}>Required</label>
                              </div>
                            </div>
                            {(field.type === "DROPDOWN" || field.type === "CHECKBOX") && (
                              <div className="form-group">
                                <label className="form-label">Options (comma-separated)</label>
                                <input type="text" className="form-input" placeholder="Option 1, Option 2, Option 3" value={field.options?.join(", ") || ""} onChange={e => updateField(i, { options: e.target.value.split(",").map(s => s.trim()).filter(Boolean) })} />
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                      <div style={{ marginTop: 20, display: "flex", justifyContent: "flex-end" }}>
                        <button className="btn btn-primary" type="submit" disabled={saving}>
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" /><polyline points="17 21 17 13 7 13 7 21" /><polyline points="7 3 7 8 15 8" /></svg>
                          Save Form Fields
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              </div>
            )}

            {/* ── TAB 3: REGISTRATIONS ── */}
            {activeTab === "registrations" && (
              <div className="admin-tab-panel active">
                <div className="admin-section-card">
                  <div className="admin-section-card__header">
                    <h3 className="admin-section-card__title">Student Registrations</h3>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button className="btn btn-secondary btn-sm" id="exportCSVBtn">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                        Export CSV
                      </button>
                    </div>
                  </div>
                  <div className="admin-section-card__body" style={{ padding: 0 }}>
                    <div className="table-wrap">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Name</th>
                            <th>Email</th>
                            <th>Roll Number</th>
                            <th>Dept</th>
                            <th>Phone</th>
                            <th>Date Applied</th>
                            {formFields.map(f => <th key={f.fieldId}>{f.label}</th>)}
                          </tr>
                        </thead>
                        <tbody>
                          {registrations.length === 0 ? (
                            <tr>
                              <td colSpan={6 + formFields.length} style={{ textAlign: "center", padding: 40, color: "var(--text-muted)", fontSize: 13 }}>
                                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ margin: "0 auto 8px", display: "block", color: "#CBD5E1" }}><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
                                No registration data...
                              </td>
                            </tr>
                          ) : registrations.map((reg, i) => (
                            <tr key={reg.registrationId}>
                              <td style={{ fontWeight: 500 }}>{(reg as any).userName || reg.userId.slice(0, 8)}</td>
                              <td>{(reg as any).userEmail || ""}</td>
                              <td>{reg.formResponses?.["roll_number"] || "—"}</td>
                              <td>{reg.formResponses?.["department"] || "—"}</td>
                              <td>{reg.formResponses?.["phone"] || "—"}</td>
                              <td>{formatDateTime(reg.registeredAt)}</td>
                              {formFields.map(f => (
                                <td key={f.fieldId}>{reg.formResponses?.[f.fieldId] || "—"}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── TAB 4: CERTIFICATES ── */}
            {activeTab === "certificates" && (
              <div className="admin-tab-panel active">
                {/* Builder Area */}
                <div className="admin-section-card" style={{ marginBottom: 20 }}>
                  <div className="admin-section-card__header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <h3 className="admin-section-card__title">Event Certificate Design</h3>
                    <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                      <input type="file" id="templateFileInput" accept="image/png, image/jpeg" style={{ display: "none" }} onChange={e => { if (e.target.files?.[0]) handleUploadTemplate(e.target.files[0]); }} />
                    </div>
                  </div>
                  {canvasImg ? (
                    <div className="admin-section-card__body cert-builder">
                      {/* Canvas */}
                      <div className="cert-canvas-container">
                        <div className="cert-canvas">
                          <img src={canvasImg} alt="Template" />
                        </div>
                      </div>

                      {/* Controls */}
                      <div style={{ display: "flex", flexDirection: "column", gap: 16, background: "#f8fafc", padding: 20, borderRadius: 12, border: "1px solid #e2e8f0" }}>
                        <p style={{ fontSize: 14, fontWeight: 500, color: "var(--text-heading)", marginBottom: 8 }}>
                          Adjust settings below for the selected item.
                        </p>
                        
                        <div style={{ marginBottom: 20 }}>
                          <label className="form-label">Available placeholders:</label>
                          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                            <span className="placeholder-pill" onClick={() => setEditingPlaceholder("student_name")}>{`{{student_name}}`}</span>
                            <span className="placeholder-pill" onClick={() => setEditingPlaceholder("reg_number")}>{`{{registration_number}}`}</span>
                            <span className="placeholder-pill" onClick={() => setEditingPlaceholder("qr_code")}>{`{{qr_code}}`}</span>
                          </div>
                        </div>
                        
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 16 }}>
                          <div className="form-group" style={{ gridColumn: "1 / -1" }}>
                            <h4 style={{ fontSize: 16, fontWeight: 600, color: "var(--accent-primary)", marginBottom: 0 }}>
                              Editing: <span style={{ color: "var(--text-heading)" }}>{editingPlaceholder || "None"}</span>
                            </h4>
                          </div>

                          <div style={{ display: editingPlaceholder && editingPlaceholder !== 'qr_code' ? "grid" : "none", gridTemplateColumns: "2fr 1.2fr 1fr", gap: 16, gridColumn: "1 / -1" }}>
                            <div className="form-group">
                              <label className="form-label">Font Family</label>
                              <select className="form-select">
                                <option value="Poppins">Poppins</option>
                                <option value="Arial">Arial</option>
                                <option value="Georgia">Georgia</option>
                                <option value="Verdana">Verdana</option>
                                <option value="Courier New">Courier New</option>
                              </select>
                            </div>
                            <div className="form-group">
                              <label className="form-label">Font Size</label>
                              <div style={{ position: "relative", display: "flex", width: "100%", height: 48 }}>
                                <select className="form-select" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", zIndex: 1, color: "transparent" }}>
                                  <option value="12" style={{ color: "var(--text-heading)" }}>12</option>
                                  <option value="14" style={{ color: "var(--text-heading)" }}>14</option>
                                  <option value="16" style={{ color: "var(--text-heading)" }}>16</option>
                                  <option value="18" style={{ color: "var(--text-heading)" }}>18</option>
                                  <option value="20" style={{ color: "var(--text-heading)" }}>20</option>
                                  <option value="24" style={{ color: "var(--text-heading)" }}>24</option>
                                  <option value="28" style={{ color: "var(--text-heading)" }}>28</option>
                                  <option value="32" style={{ color: "var(--text-heading)" }}>32</option>
                                  <option value="36" style={{ color: "var(--text-heading)" }}>36</option>
                                  <option value="42" style={{ color: "var(--text-heading)" }}>42</option>
                                  <option value="48" style={{ color: "var(--text-heading)" }}>48</option>
                                  <option value="60" style={{ color: "var(--text-heading)" }}>60</option>
                                  <option value="72" style={{ color: "var(--text-heading)" }}>72</option>
                                </select>
                                <input type="text" className="form-input" autoComplete="off" placeholder="e.g. 28" style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: "calc(100% - 40px)", height: "100%", border: "none", background: "transparent", zIndex: 2, paddingRight: 0 }} />
                              </div>
                            </div>
                            <div className="form-group">
                              <label className="form-label">Font Color (Hex)</label>
                              <input type="color" className="form-input" defaultValue="#1B005D" style={{ height: 42, padding: 4 }} />
                            </div>
                          </div>

                          <div style={{ display: editingPlaceholder === 'qr_code' ? "block" : "none", gridColumn: "1 / -1" }}>
                            <div className="form-group" style={{ maxWidth: 200 }}>
                              <label className="form-label">QR Size (px)</label>
                              <input type="number" className="form-input" defaultValue="120" />
                            </div>
                          </div>
                        </div>
                      </div>

                      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", marginTop: 20 }}>
                        <button className="btn btn-success" style={{ borderRadius: 50, fontWeight: 600 }} onClick={handleSavePlaceholders} disabled={saving}>
                          Save Configuration
                        </button>
                        <button className="btn btn-primary" style={{ borderRadius: 50, fontWeight: 600 }} onClick={() => setPreviewOpen(true)}>
                          Preview Certificate
                        </button>
                        <button className="btn btn-primary" style={{ borderRadius: 50 }} onClick={() => document.getElementById("templateFileInput")?.click()}>
                          Replace Template Image
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="admin-section-card__body" style={{ padding: 40, textAlign: "center" }}>
                       <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ margin: "0 auto 16px", color: "#cbd5e1", display: "block" }}><rect x="3" y="3" width="18" height="18" rx="2" ry="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" /></svg>
                       <p style={{ color: "var(--text-muted)", fontSize: 15, marginBottom: 16 }}>No certificate template background uploaded yet.</p>
                       <button className="btn btn-primary" style={{ borderRadius: 50, padding: "10px 24px" }} onClick={() => document.getElementById("templateFileInput")?.click()}>Upload Template Image</button>
                    </div>
                  )}
                </div>

                <div className="admin-section-card" style={{ marginBottom: 20 }}>
                  <div className="admin-section-card__header">
                    <h3 className="admin-section-card__title">Generate & Send Certificates</h3>
                  </div>
                  <div className="admin-section-card__body">
                    <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 20 }}>
                      <button className="btn btn-primary" onClick={handleGenerateCerts} disabled={saving || !certTemplate}>
                        {saving ? "Processing..." : "Generate Certificates (PDF)"}
                      </button>
                      <button className="btn btn-secondary" onClick={handleQueueEmails} disabled={saving}>
                        Queue Emails
                      </button>
                    </div>
                  </div>
                </div>

                {/* Certificates table */}
                <div className="admin-section-card">
                  <div className="admin-section-card__header">
                    <h3 className="admin-section-card__title">Certificate History</h3>
                  </div>
                  <div className="admin-section-card__body" style={{ padding: 0 }}>
                    <div className="table-wrap">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>Student</th>
                            <th>Certificate #</th>
                            <th>Generated</th>
                            <th>Email Sent</th>
                            <th>Issued</th>
                            <th>Download</th>
                          </tr>
                        </thead>
                        <tbody>
                          {certificates.length === 0 ? (
                            <tr><td colSpan={7} style={{ textAlign: "center", padding: "32px 0", color: "var(--text-muted)" }}>No certificates generated yet.</td></tr>
                          ) : certificates.map((cert, i) => (
                            <tr key={cert.certificateId}>
                              <td>{i + 1}</td>
                              <td style={{ fontWeight: 500 }}>{cert.studentName}</td>
                              <td style={{ fontFamily: "monospace", fontSize: 12 }}>{cert.certificateNumber}</td>
                              <td><span className={`badge ${cert.generatedStatus === "YES" ? "badge-success" : "badge-secondary"}`}>{cert.generatedStatus}</span></td>
                              <td><span className={`badge ${cert.emailSent === "YES" ? "badge-success" : cert.emailSent === "QUEUED" ? "badge-primary" : "badge-secondary"}`}>{cert.emailSent}</span></td>
                              <td style={{ fontSize: 12 }}>{cert.issuedAt ? formatDate(cert.issuedAt) : "—"}</td>
                              <td>
                                {cert.certificateUrl ? (
                                  <a href={cert.certificateUrl} target="_blank" rel="noopener noreferrer" className="btn btn-xs btn-secondary">PDF</a>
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
            
            {/* Certificate Preview Modal */}
            {previewOpen && (
              <div className="cert-preview-overlay active" onClick={() => setPreviewOpen(false)}>
                <div className="cert-preview-modal" onClick={e => e.stopPropagation()}>
                  <div className="cert-preview-modal__header">
                    <h3>
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                      Certificate Preview
                    </h3>
                    <button className="cert-preview-modal__close" aria-label="Close preview" onClick={() => setPreviewOpen(false)}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                    </button>
                  </div>
                  <div className="cert-preview-modal__body">
                    <div className="cert-preview-canvas-wrap">
                      <canvas id="certPreviewCanvas"></canvas>
                    </div>
                  </div>
                </div>
              </div>
            )}

          </div>
        </main>
      </div>

      <div className={`cert-preview-overlay ${previewOpen ? "active" : ""}`} onClick={() => setPreviewOpen(false)}>
        <div className="cert-preview-modal" onClick={e => e.stopPropagation()}>
          <div className="cert-preview-modal__header">
            <h3><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg> Certificate Preview</h3>
            <button className="cert-preview-modal__close" onClick={() => setPreviewOpen(false)}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg></button>
          </div>
          <div className="cert-preview-modal__body">
            <div className="cert-preview-canvas-wrap">
              <img src={canvasImg!} alt="Certificate" style={{ maxWidth: "100%", maxHeight: "calc(90vh - 150px)" }} />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
