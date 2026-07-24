"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useAuth } from "@/contexts/AuthContext";
import { getEvent, getFormFields, checkAlreadyRegistered, callRegisterForEvent, callRegisterTeam } from "@/lib/firestore";
import { formatDate, formatDateRange, formatTime, getFeeLabel, isDeadlinePassed } from "@/lib/utils";
import type { Event, FormField, TeamMember } from "@/types";

export default function EventDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const eventId = params?.id as string;

  const [event, setEvent] = useState<Event | null>(null);
  const [formFields, setFormFields] = useState<FormField[]>([]);
  const [loading, setLoading] = useState(true);
  const [alreadyRegistered, setAlreadyRegistered] = useState(false);
  
  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  // Form responses
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);

  useEffect(() => {
    if (!eventId) { router.push("/"); return; }
    async function load() {
      setLoading(true);
      const [ev, fields] = await Promise.all([
        getEvent(eventId),
        getFormFields(eventId),
      ]);
      if (!ev) { router.push("/"); return; }
      setEvent(ev);
      setFormFields(fields);

      if (user) {
        const already = await checkAlreadyRegistered(eventId, user.uid);
        setAlreadyRegistered(already);
        setTeamMembers([{ userId: user.uid, name: user.name || "", email: user.email || "" }]);
      }
      setLoading(false);
    }
    load();
  }, [eventId, user, router]);

  useEffect(() => {
    if (user && teamMembers.length > 0 && !teamMembers[0].userId) {
      setTeamMembers(prev => [
        { userId: user.uid, name: user.name || "", email: user.email || "" },
        ...prev.slice(1)
      ]);
    } else if (user && teamMembers.length === 0) {
      setTeamMembers([{ userId: user.uid, name: user.name || "", email: user.email || "" }]);
    }
  }, [user]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) { router.push("/login"); return; }
    setError(""); setSubmitting(true);
    try {
      if (event?.eventMode === "TEAM") {
        const validMembers = teamMembers.filter((m) => m.name && m.email);
        const minSize = event.minTeamSize || 2;
        const maxSize = event.maxTeamSize || 10;
        if (validMembers.length < minSize || validMembers.length > maxSize) {
          setError(`Team must have between ${minSize} and ${maxSize} members.`);
          setSubmitting(false); return;
        }
        await callRegisterTeam({ eventId, members: validMembers, formResponses: responses });
      } else {
        await callRegisterForEvent({ eventId, formResponses: responses });
      }
      setSuccess(true);
      setAlreadyRegistered(true);
    } catch (err: any) {
      setError(err?.message || "Registration failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleRegisterClick() {
    if (!user) {
      router.push("/login");
      return;
    }
    setModalOpen(true);
  }

  if (loading) {
    return (
      <div className="page-event-detail">
        <Navbar />
        <div style={{ padding: "120px 24px", textAlign: "center" }}>
          <div className="skeleton" style={{ width: 200, height: 24, margin: "0 auto 16px" }} />
          <div className="skeleton" style={{ width: 400, height: 16, margin: "0 auto" }} />
        </div>
        <Footer />
      </div>
    );
  }

  if (!event) return null;

  const deadline = event.registrationDeadline;
  const deadlinePassed = isDeadlinePassed(deadline);
  const isFull = event.maxCapacity !== null && event.registrationCount >= event.maxCapacity;
  const isCompleted = event.status === "COMPLETED" || event.status === "ARCHIVED";
  const canRegister = !alreadyRegistered && !deadlinePassed && !isFull && !isCompleted;

  const dateStr = formatDateRange(event.eventDate, event.toDate);
  let timeStr = "";
  if (event.fromTime) {
    timeStr = formatTime(event.fromTime);
    if (event.toTime) {
      timeStr += ` - ${formatTime(event.toTime)}`;
    }
  }

  const posterUrl = event.posterUrl || "https://placehold.co/400x500/1A1A6C/ffffff?text=Event";

  return (
    <div className="page-event-detail">
      <Navbar />

      {/* EVENT TITLE + DATE/TIME (above poster) */}
      <div className="ed-header" data-reveal>
        <Link href="/" className="ed-back-btn" aria-label="Back to Home">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 4 }}><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>
          Back
        </Link>
        <h1 className="ed-header__title" id="heroTitle">{event.title}</h1>
        <div className="ed-header__subtitle" id="heroSubtitle">{dateStr}{timeStr ? ` • ${timeStr}` : ""} • {event.venue}</div>
      </div>

      {/* POSTER HERO — Blurred-edge side bleed */}
      <div className="ed-poster-container" data-reveal>
        <div className="ed-poster">
          <div className="ed-poster__left">
            <img src={posterUrl} alt="" className="ed-poster__bg-img" id="heroImgLeft" />
            <div className="ed-poster__overlay"></div>
          </div>
          <div className="ed-poster__center">
            <img src={posterUrl} alt="Event Poster" className="ed-poster__center-img" id="heroImgCenter" />
          </div>
          <div className="ed-poster__right">
            <img src={posterUrl} alt="" className="ed-poster__bg-img" id="heroImgRight" />
            <div className="ed-poster__overlay"></div>
          </div>
        </div>
      </div>

      {/* TWO-COLUMN LAYOUT: Content + Sticky Sidebar */}
      <div className="ed-layout">
        
        {/* LEFT: Main Content */}
        <main className="ed-main">
          <section className="ed-section" data-reveal>
            <h2 className="ed-section__heading">About</h2>
            <div
              className="ed-description"
              id="eventDescription"
              dangerouslySetInnerHTML={{
                __html: event.description
                  ? event.description.replace(/\n/g, "<br>")
                  : "<em>Description not available.</em>",
              }}
            />
          </section>

          <hr className="ed-divider" />

          <section className="ed-section" data-reveal>
            <h2 className="ed-section__heading">Event Details</h2>
            <div className="ed-details-grid" style={{ marginBottom: "var(--space-xl)" }}>
              <div className="ed-detail-item">
                <span className="ed-detail-item__label">Category</span>
                <span className="ed-detail-item__value" id="infoCategory">{event.category}</span>
              </div>
              <div className="ed-detail-item">
                <span className="ed-detail-item__label">Fee</span>
                <span className="ed-detail-item__value" id="infoFee">{getFeeLabel(event.feeType, event.feeAmount)}</span>
              </div>
            </div>

            <div className="ed-coordinators">
              <div className="ed-coordinator-group">
                <h3 className="ed-coordinator-group__title">Teacher Coordinators</h3>
                <ol className="ed-coordinator-list" id="teacherCoordinatorsList">
                  {event.facultyCoordinators && event.facultyCoordinators.length > 0 ? (
                    event.facultyCoordinators.map((c, i) => (
                      <li key={i}>{c.name} {c.designation ? `(${c.designation})` : ""}</li>
                    ))
                  ) : (
                    <li className="ed-coordinator-list__empty">None assigned</li>
                  )}
                </ol>
              </div>
              <div className="ed-coordinator-group">
                <h3 className="ed-coordinator-group__title">Student Coordinators</h3>
                <ol className="ed-coordinator-list" id="studentCoordinatorsList">
                  {event.studentCoordinators && event.studentCoordinators.length > 0 ? (
                    event.studentCoordinators.map((c, i) => (
                      <li key={i}>{c.name} {c.phone ? `(${c.phone})` : ""}</li>
                    ))
                  ) : (
                    <li className="ed-coordinator-list__empty">None assigned</li>
                  )}
                </ol>
              </div>
            </div>
          </section>

          <hr className="ed-divider" />

          <section className="ed-section" id="speakerSection" data-reveal>
            <h2 className="ed-section__heading">Speaker</h2>
            <div className="ed-description" id="eventSpeaker">
              <p style={{ color: "var(--text-muted)" }}>Speaker details will be updated soon.</p>
            </div>
          </section>

          <hr className="ed-divider" />

          <section className="ed-section" id="gallerySection" data-reveal>
            <h2 className="ed-section__heading">Gallery</h2>
            <div className="ed-description" id="eventGallery">
              <p style={{ color: "var(--text-muted)" }}>Images will be soon uploaded in the gallery.</p>
            </div>
          </section>
        </main>

        {/* RIGHT: Sticky Booking Sidebar */}
        <aside className="ed-sidebar">
          <div className="ed-sidebar__inner" id="sidebarInner">
            
            <div className="ed-sidebar-card ed-sidebar-card--fee" data-reveal>
              <div className="ed-sidebar-card__fee-row">
                <span className="ed-sidebar-card__price" id="sidebarPrice">{getFeeLabel(event.feeType, event.feeAmount)}</span>
                <span className="ed-sidebar-card__price-label" id="sidebarPriceLabel">per person</span>
              </div>
              {alreadyRegistered ? (
                <button className="ed-sidebar-card__cta" style={{ background: "#10b981", borderColor: "#10b981" }} disabled>
                  Registered
                </button>
              ) : isCompleted ? (
                <button className="ed-sidebar-card__cta" disabled>Completed</button>
              ) : isFull ? (
                <button className="ed-sidebar-card__cta" disabled>Full Capacity</button>
              ) : deadlinePassed ? (
                <button className="ed-sidebar-card__cta" disabled>Deadline Passed</button>
              ) : (
                <button className="ed-sidebar-card__cta" id="sidebarRegBtn" onClick={handleRegisterClick}>
                  Register Now
                </button>
              )}
            </div>

            <div className="ed-sidebar-card ed-sidebar-card--info" data-reveal>
              <div className="ed-sidebar-card__icon-row">
                <div className="ed-sidebar-card__icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                </div>
                <div className="ed-sidebar-card__info-text">
                  <span className="ed-sidebar-card__info-primary" id="sidebarVenue">{event.venue}</span>
                  <span className="ed-sidebar-card__info-secondary" id="sidebarVenueSub">VIT Vellore</span>
                </div>
              </div>
            </div>

            <div className="ed-sidebar-card ed-sidebar-card--info" data-reveal>
              <div className="ed-sidebar-card__icon-row">
                <div className="ed-sidebar-card__icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                </div>
                <div className="ed-sidebar-card__info-text">
                  <span className="ed-sidebar-card__info-primary" id="sidebarDate">{dateStr}</span>
                  <span className="ed-sidebar-card__info-secondary" id="sidebarTime">{timeStr || "TBA"}</span>
                </div>
              </div>
            </div>

            {deadline && (
              <div className="ed-sidebar-card ed-sidebar-card--info" id="deadlineCard" data-reveal>
                <div className="ed-sidebar-card__icon-row">
                  <div className="ed-sidebar-card__icon">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--accent-warning)" strokeWidth="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                  </div>
                  <div className="ed-sidebar-card__info-text">
                    <span className="ed-sidebar-card__info-primary" style={{ color: "var(--accent-warning)" }}>Registration Deadline</span>
                    <span className="ed-sidebar-card__info-secondary" id="sidebarDeadline">{formatDate(deadline)}</span>
                  </div>
                </div>
              </div>
            )}

          </div>
        </aside>
      </div>

      <Footer />

      {/* REGISTRATION MODAL */}
      <div className={`modal-overlay ${modalOpen ? "" : "hidden"}`} id="regModal">
        <div className="modal">
          <div className="modal__header">
            <h2 className="modal__title">Register for this Event</h2>
            <button className="modal__close" onClick={() => setModalOpen(false)} aria-label="Close Registration">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          </div>
          <div className="modal__body">
            {success ? (
              <div id="regSuccess" style={{ textAlign: "center", padding: "var(--space-xl)" }}>
                <div style={{ width: 64, height: 64, background: "rgba(0,184,148,0.1)", borderRadius: "50%", margin: "0 auto var(--space-md)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="var(--accent-success)" strokeWidth="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                </div>
                <h3 style={{ marginBottom: 8 }}>You're registered!</h3>
                <p style={{ color: "var(--text-muted)", marginBottom: 24 }}>Check your email for confirmation details.</p>
                <Link href="/my-registrations" className="btn btn-secondary">View My Registrations</Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} id="regForm">
                {error && <div className="alert alert--danger" style={{ marginBottom: 16 }}>{error}</div>}
                
                <div id="dynamicFields" style={{ display: "flex", flexDirection: "column", gap: "var(--space-md)" }}>
                  {/* Dynamic Fields */}
                  {formFields.map((field) => (
                    <div key={field.fieldId} className="form-group">
                      <label className="form-label">
                        {field.label} {field.isRequired && <span>*</span>}
                      </label>
                      {field.type === "TEXTAREA" ? (
                        <textarea
                          className="form-control"
                          required={field.isRequired}
                          value={responses[field.fieldId] || ""}
                          onChange={(e) => setResponses({ ...responses, [field.fieldId]: e.target.value })}
                          rows={3}
                        />
                      ) : field.type === "DROPDOWN" ? (
                        <select
                          className="form-control"
                          required={field.isRequired}
                          value={responses[field.fieldId] || ""}
                          onChange={(e) => setResponses({ ...responses, [field.fieldId]: e.target.value })}
                        >
                          <option value="">Select...</option>
                          {field.options?.map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      ) : field.type === "CHECKBOX" ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
                          {field.options?.map((opt) => (
                            <label key={opt} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                              <input
                                type="checkbox"
                                checked={(responses[field.fieldId] || "").split(",").includes(opt)}
                                onChange={(e) => {
                                  const current = (responses[field.fieldId] || "").split(",").filter(Boolean);
                                  const updated = e.target.checked
                                    ? [...current, opt]
                                    : current.filter((v) => v !== opt);
                                  setResponses({ ...responses, [field.fieldId]: updated.join(",") });
                                }}
                              />
                              {opt}
                            </label>
                          ))}
                        </div>
                      ) : (
                        <input
                          type={field.type === "EMAIL" ? "email" : field.type === "NUMBER" ? "number" : field.type === "TEL" ? "tel" : "text"}
                          className="form-control"
                          required={field.isRequired}
                          value={responses[field.fieldId] || ""}
                          onChange={(e) => setResponses({ ...responses, [field.fieldId]: e.target.value })}
                        />
                      )}
                    </div>
                  ))}

                  {/* Team Members */}
                  {event.eventMode === "TEAM" && (
                    <div className="form-group">
                      <label className="form-label" style={{ marginBottom: 12 }}>
                        Team Members ({event.minTeamSize}–{event.maxTeamSize}) <span>*</span>
                      </label>
                      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                        {teamMembers.map((member, idx) => (
                          <div key={idx} style={{ background: "var(--bg-card)", padding: 12, borderRadius: 8, border: "1px solid var(--border-card)" }}>
                            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)", marginBottom: 8 }}>
                              {idx === 0 ? "Team Leader (You)" : `Member ${idx + 1}`}
                            </div>
                            <div style={{ display: "flex", gap: 8 }}>
                              <input
                                type="text"
                                className="form-control"
                                placeholder="Full Name"
                                required
                                value={member.name}
                                disabled={idx === 0}
                                style={{ flex: 1 }}
                                onChange={(e) => {
                                  const updated = [...teamMembers];
                                  updated[idx] = { ...updated[idx], name: e.target.value };
                                  setTeamMembers(updated);
                                }}
                              />
                              <input
                                type="email"
                                className="form-control"
                                placeholder="Email"
                                required
                                value={member.email}
                                disabled={idx === 0}
                                style={{ flex: 1 }}
                                onChange={(e) => {
                                  const updated = [...teamMembers];
                                  updated[idx] = { ...updated[idx], email: e.target.value };
                                  setTeamMembers(updated);
                                }}
                              />
                              {idx > 0 && (
                                <button type="button" className="btn btn-secondary" style={{ padding: "0 12px" }} onClick={() => setTeamMembers(teamMembers.filter((_, i) => i !== idx))}>
                                  &times;
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                        {teamMembers.length < (event.maxTeamSize || 10) && (
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setTeamMembers([...teamMembers, { userId: "", name: "", email: "" }])}>
                            + Add Member
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div style={{ marginTop: "var(--space-lg)" }}>
                  <button type="submit" className="btn btn-primary" id="regSubmitBtn" style={{ width: "100%", fontSize: 16 }} disabled={submitting}>
                    {submitting ? "Registering..." : "Register"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
