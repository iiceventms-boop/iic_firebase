"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { getEvents, computeStatus } from "@/lib/firestore";
import { formatDateRange, formatTime, getFeeLabel, getStatusBadgeClass, truncate } from "@/lib/utils";
import type { Event } from "@/types";

const PAGE_SIZE = 12;

export default function HomePage() {
  const [allEvents, setAllEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentFilter, setCurrentFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [filterOpen, setFilterOpen] = useState(false);

  // Carousel state
  const [currentSlide, setCurrentSlide] = useState(0);
  const carouselTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  // Search bar state (replicates global search in utils.js)
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchResults, setSearchResults] = useState<Event[]>([]);
  const searchDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    async function loadEvents() {
      setLoading(true);
      try {
        const evts = await getEvents();
        // Sort: UPCOMING → TODAY → COMPLETED
        const order: Record<string, number> = { UPCOMING: 1, TODAY: 2, COMPLETED: 3 };
        evts.sort((a, b) => (order[a.status] || 4) - (order[b.status] || 4));
        setAllEvents(evts);
      } catch {
        setAllEvents([]);
      }
      setLoading(false);
    }
    loadEvents();
  }, []);

  // Derived: filtered list for grid
  const filtered =
    currentFilter === "all"
      ? allEvents
      : allEvents.filter(
          (e) => e.status?.toUpperCase() === currentFilter
        );
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const paginated = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  // Carousel slides: upcoming/today events
  const carouselEvents = allEvents
    .filter((e) => ["UPCOMING", "TODAY"].includes(e.status?.toUpperCase()))
    .slice(0, 10);

  // Auto-advance carousel
  useEffect(() => {
    if (carouselEvents.length <= 1) return;
    carouselTimer.current = setInterval(() => {
      setCurrentSlide((s) => (s + 1) % carouselEvents.length);
    }, 5000);
    return () => {
      if (carouselTimer.current) clearInterval(carouselTimer.current);
    };
  }, [carouselEvents.length]);

  const prevSlide = useCallback(() => {
    if (carouselTimer.current) clearInterval(carouselTimer.current);
    setCurrentSlide((s) => (s - 1 + carouselEvents.length) % carouselEvents.length);
  }, [carouselEvents.length]);

  const nextSlide = useCallback(() => {
    if (carouselTimer.current) clearInterval(carouselTimer.current);
    setCurrentSlide((s) => (s + 1) % carouselEvents.length);
  }, [carouselEvents.length]);

  // Search
  const handleSearchInput = (q: string) => {
    setSearchQuery(q);
    if (searchDebounce.current) clearTimeout(searchDebounce.current);
    searchDebounce.current = setTimeout(() => {
      if (q.trim().length >= 1) {
        setSearchResults(
          allEvents.filter((e) =>
            e.title.toLowerCase().startsWith(q.toLowerCase())
          )
        );
      } else {
        setSearchResults([]);
      }
    }, 300);
  };

  const activeSlide =
    carouselEvents[currentSlide] ||
    carouselEvents[0];

  return (
    <div className="page-home">
      <Navbar />

      {/* ══ SEARCH OVERLAY ══ */}
      {searchOpen && (
        <div
          className="search-overlay active"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            background: "rgba(0,0,0,0.4)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "center",
            paddingTop: 80,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSearchOpen(false);
          }}
        >
          <div
            style={{
              background: "#fff",
              borderRadius: 16,
              width: "100%",
              maxWidth: 620,
              padding: 24,
              boxShadow: "0 20px 60px rgba(0,0,0,0.2)",
              margin: "0 16px",
            }}
          >
            <input
              autoFocus
              type="text"
              className="form-input"
              placeholder="Search events..."
              value={searchQuery}
              onChange={(e) => handleSearchInput(e.target.value)}
              style={{ marginBottom: 16 }}
            />
            {searchResults.length > 0 ? (
              <div>
                {searchResults.slice(0, 8).map((ev) => (
                  <Link
                    key={ev.eventId}
                    href={`/events/${ev.eventId}`}
                    onClick={() => setSearchOpen(false)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      padding: "10px 12px",
                      borderRadius: 8,
                      textDecoration: "none",
                      color: "var(--text-heading)",
                      marginBottom: 4,
                    }}
                    className="dropdown__item"
                  >
                    <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><rect x={3} y={4} width={18} height={18} rx={2} /><line x1={16} y1={2} x2={16} y2={6} /><line x1={8} y1={2} x2={8} y2={6} /><line x1={3} y1={10} x2={21} y2={10} /></svg>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 14 }}>{ev.title}</div>
                      <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{formatDateRange(ev.eventDate, ev.toDate)} · {ev.venue}</div>
                    </div>
                  </Link>
                ))}
              </div>
            ) : searchQuery.length >= 1 ? (
              <p style={{ color: "var(--text-muted)", fontSize: 14, textAlign: "center", padding: "16px 0" }}>
                No events found for &ldquo;{searchQuery}&rdquo;
              </p>
            ) : null}
          </div>
        </div>
      )}

      {/* ══ HERO CAROUSEL ══ */}
      <section className="hp-hero" id="heroCarousel" aria-label="Featured Events">
        {/* Background slides */}
        <div className="hp-hero__backgrounds" id="heroBackgrounds">
          {carouselEvents.map((ev, i) => (
            <div
              key={ev.eventId}
              className={`hp-hero__bg${i === currentSlide ? " active" : ""}`}
              style={{
                backgroundImage: ev.posterUrl
                  ? `url(${ev.posterUrl})`
                  : "linear-gradient(135deg, #1B005D, #3730A3)",
              }}
            />
          ))}
          {carouselEvents.length === 0 && (
            <div
              className="hp-hero__bg active"
              style={{ background: "linear-gradient(135deg,#1B005D,#3730A3)" }}
            />
          )}
        </div>

        <button
          className="hp-hero__arrow hp-hero__arrow--prev"
          id="heroPrevBtn"
          aria-label="Previous slide"
          onClick={prevSlide}
        >
          <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6" /></svg>
        </button>
        <button
          className="hp-hero__arrow hp-hero__arrow--next"
          id="heroNextBtn"
          aria-label="Next slide"
          onClick={nextSlide}
        >
          <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6" /></svg>
        </button>

        <div className="hp-hero__slides" id="heroSlides">
          {carouselEvents.length > 0 ? (
            carouselEvents.map((ev, i) => (
              <div
                key={ev.eventId}
                className={`hp-hero__slide${i === currentSlide ? " active" : ""}`}
              >
                <div className="hp-hero__content-wrapper">
                  <div className="hp-hero__info">
                    <div className="hp-hero__date-label">
                      {formatDateRange(ev.eventDate, ev.toDate)}
                    </div>
                    <h2 className="hp-hero__title">{ev.title}</h2>
                    <div className="hp-hero__venue">{ev.venue}</div>
                    <div className="hp-hero__price">
                      {ev.category || "Event"}
                    </div>
                    <Link href={`/events/${ev.eventId}`} className="hp-hero__cta">
                      Register
                    </Link>
                  </div>
                  <div className="hp-hero__poster">
                    {ev.posterUrl ? (
                      <img
                        src={ev.posterUrl}
                        alt={`${ev.title} Poster`}
                        style={{
                          border: "2px solid white",
                          boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
                          borderRadius: 8,
                          width: "100%",
                          height: "auto",
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: "100%",
                          aspectRatio: "4/5",
                          background: "rgba(255,255,255,0.1)",
                          borderRadius: 8,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "rgba(255,255,255,0.5)",
                          fontSize: 14,
                          border: "2px solid rgba(255,255,255,0.2)",
                        }}
                      >
                        No Poster
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="hp-hero__slide hp-hero__slide--placeholder active">
              <div className="hp-hero__content-wrapper">
                <div className="hp-hero__info">
                  <div className="hp-hero__date-label">Stay tuned</div>
                  <h2 className="hp-hero__title">No Upcoming Events</h2>
                  <div className="hp-hero__venue">Check back soon!</div>
                  <Link href="#allEventsSection" className="hp-hero__cta">
                    View All
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Dots */}
        {carouselEvents.length > 1 && (
          <div className="hp-hero__dots" id="heroDots">
            {carouselEvents.map((_, i) => (
              <button
                key={i}
                className={`hp-hero__dot${i === currentSlide ? " active" : ""}`}
                onClick={() => {
                  if (carouselTimer.current) clearInterval(carouselTimer.current);
                  setCurrentSlide(i);
                }}
                aria-label={`Go to slide ${i + 1}`}
              />
            ))}
          </div>
        )}
      </section>

      {/* ══ ALL EVENTS ══ */}
      <section className="hp-events" id="allEventsSection">
        <div
          className="hp-events__container"
          style={{ maxWidth: 1400, padding: "0 24px" }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 32,
            }}
          >
            <h2
              className="hp-events__title"
              style={{
                color: "#1B005D",
                margin: 0,
                fontWeight: 600,
                fontFamily: "'Poppins', sans-serif",
              }}
            >
              All events
            </h2>

            {/* Filter Dropdown */}
            <div
              className={`dropdown${filterOpen ? " open" : ""}`}
              id="eventsFilterDropdown"
            >
              <button
                className="btn"
                aria-label="Filter Events"
                style={{
                  background: "var(--accent-primary)",
                  border: "1.5px solid var(--accent-primary)",
                  color: "#fff",
                  borderRadius: "var(--radius-btn)",
                  padding: "8px 16px",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  fontWeight: 500,
                  fontFamily: "'Poppins', sans-serif",
                  fontSize: 14,
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  setFilterOpen((v) => !v);
                }}
              >
                <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><line x1={3} y1={6} x2={15} y2={6} /><line x1={21} y1={6} x2="21.01" y2={6} /><circle cx={18} cy={6} r={3} /><line x1={3} y1={12} x2="3.01" y2={12} /><line x1={9} y1={12} x2={21} y2={12} /><circle cx={6} cy={12} r={3} /><line x1={3} y1={18} x2={9} y2={18} /><line x1={15} y1={18} x2={21} y2={18} /><circle cx={12} cy={18} r={3} /></svg>
                Filter
              </button>
              <div
                className="dropdown__menu"
                style={{ minWidth: 200, whiteSpace: "nowrap" }}
                onClick={() => setFilterOpen(false)}
              >
                {[
                  { value: "all", label: "All Events" },
                  { value: "TODAY", label: "Today's Events" },
                  { value: "UPCOMING", label: "Upcoming Events" },
                  { value: "COMPLETED", label: "Completed Events" },
                ].map((opt) => (
                  <div
                    key={opt.value}
                    className={`dropdown__item hp-filter-item${currentFilter === opt.value ? " active" : ""}`}
                    data-filter={opt.value}
                    style={{ justifyContent: "space-between" }}
                    onClick={() => {
                      setCurrentFilter(opt.value);
                      setCurrentPage(1);
                    }}
                  >
                    {opt.label}
                    <span
                      className="check-icon"
                      style={{ opacity: currentFilter === opt.value ? 1 : 0 }}
                    >
                      ✓
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Event Grid */}
          {loading ? (
            <div className="hp-events__grid" id="allEventsGrid">
              {Array.from({ length: PAGE_SIZE }).map((_, i) => (
                <div key={i} className="hp-card skeleton" />
              ))}
            </div>
          ) : paginated.length === 0 ? (
            <div className="hp-events__empty" id="allEventsEmpty">
              <svg width={48} height={48} viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth={1.5} style={{ margin: "0 auto 12px", display: "block" }}>
                <rect x={3} y={4} width={18} height={18} rx={2} />
                <line x1={16} y1={2} x2={16} y2={6} />
                <line x1={8} y1={2} x2={8} y2={6} />
                <line x1={3} y1={10} x2={21} y2={10} />
              </svg>
              <p>No events found</p>
            </div>
          ) : (
            <div className="hp-events__grid" id="allEventsGrid">
              {paginated.map((ev) => (
                <EventCard key={ev.eventId} event={ev} />
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div
              className="pagination"
              id="allEventsPagination"
              style={{ marginTop: 32 }}
            >
              <button
                className="pagination__btn"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => p - 1)}
              >
                ‹
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  className={`pagination__btn${p === currentPage ? " active" : ""}`}
                  onClick={() => setCurrentPage(p)}
                >
                  {p}
                </button>
              ))}
              <button
                className="pagination__btn"
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage((p) => p + 1)}
              >
                ›
              </button>
            </div>
          )}
        </div>
      </section>

      <Footer />
    </div>
  );
}

// ── Event Card Component (matches existing hp-card design) ────────────────────

function EventCard({ event: ev }: { event: Event }) {
  const dateStr = formatDateRange(ev.eventDate, ev.toDate);
  let timeStr = "";
  if (ev.fromTime) {
    timeStr = formatTime(ev.fromTime);
    if (ev.toTime) {
      timeStr += " - " + formatTime(ev.toTime);
    }
  }
  const dateCategoryText = timeStr ? `${dateStr} • ${timeStr}` : dateStr;
  const isCompleted = ev.status?.toUpperCase() === "COMPLETED";

  return (
    <Link
      href={`/events/${ev.eventId}`}
      className={`hp-card${isCompleted ? " hp-card--completed" : ""}`}
      style={{ textDecoration: "none" }}
    >
      <div className="hp-card__img">
        {ev.posterUrl ? (
          <img src={ev.posterUrl} alt={ev.title} loading="lazy" />
        ) : (
          <div
            style={{
              background: "linear-gradient(135deg,#1B005D,#3730A3)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "rgba(255,255,255,0.5)",
              fontSize: 13,
              width: "100%",
              height: "100%",
            }}
          >
            No Poster
          </div>
        )}
      </div>
      <div className="hp-card__body">
        <div className="hp-card__date">{dateCategoryText}</div>
        <div className="hp-card__title">{ev.title || "Untitled Event"}</div>
        <div className="hp-card__venue">{ev.venue || ""}</div>
        <div className="hp-card__price">{ev.category || "Event"}</div>
      </div>
    </Link>
  );
}
