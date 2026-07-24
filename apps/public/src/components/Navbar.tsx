"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useAuth } from "@/contexts/AuthContext";
import { usePathname } from "next/navigation";

export default function Navbar() {
  const { user, signOut } = useAuth();
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Navbar scroll effect (matches existing initNavbarScroll)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("click", handler);
    return () => document.removeEventListener("click", handler);
  }, []);

  const initials = user?.name
    ? user.name
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join("")
    : "U";

  return (
    <>
      <nav
        className={`navbar${scrolled ? " scrolled" : ""}`}
        id="navbar"
        role="navigation"
        aria-label="Main Navigation"
      >
        <div className="navbar__inner iic-navbar">
          {/* Brand */}
          <div
            className="iic-navbar__brand"
            style={{ gap: 16, alignItems: "center" }}
          >
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <Image
                src="/images/vit-logo-new.png"
                alt="VIT Logo"
                width={120}
                height={120}
                style={{ objectFit: "contain" }}
              />
              <Image
                src="/images/iic-logo-new.png"
                alt="IIC Logo"
                width={75}
                height={75}
                style={{ objectFit: "contain" }}
              />
              <Image
                src="/images/edc-logo.png"
                alt="EDC Logo"
                width={40}
                height={40}
                style={{ objectFit: "contain" }}
              />
              <Image
                src="/images/ipr-logo.jpg"
                alt="IPR Logo"
                width={52}
                height={52}
                style={{ objectFit: "contain" }}
              />
            </div>
            <div
              style={{
                fontFamily: "'Bebas Neue', sans-serif",
                fontSize: 22,
                letterSpacing: "0.5px",
                color: "var(--text-heading, #1e293b)",
                borderLeft: "2px solid #e2e8f0",
                paddingLeft: 16,
                marginLeft: 4,
                whiteSpace: "nowrap",
                marginBottom: -4,
              }}
            >
              The Office of Innovation, Startup and Technology Transfer
            </div>
          </div>

          {/* Right side */}
          <div className="iic-navbar__right">
            {/* Login / User menu */}
            {!user ? (
              <Link href="/login" className="btn btn-primary btn-sm" id="navLoginBtn">
                Login
              </Link>
            ) : (
              <div
                className={`dropdown${dropdownOpen ? " open" : ""}`}
                id="navUserMenu"
                ref={dropdownRef}
              >
                <button
                  className="btn btn-sm iic-navbar__user-btn"
                  id="navUserBtn"
                  style={{ padding: 6 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setDropdownOpen((v) => !v);
                  }}
                  aria-label="User menu"
                >
                  <span className="iic-navbar__avatar">{initials}</span>
                </button>
                <div className="dropdown__menu dropdown__menu--profile">
                  <div className="dropdown__header">
                    <div className="dropdown__name" id="navUserName">
                      {user.name}
                    </div>
                    <div className="dropdown__email" id="navUserEmail">
                      {user.email}
                    </div>
                  </div>
                  <div className="dropdown__divider" />
                  <Link href="/" className="dropdown__item">
                    Home
                  </Link>
                  <Link href="/my-registrations" className="dropdown__item">
                    My Registrations
                  </Link>
                  <div className="dropdown__divider" />
                  <button
                    className="dropdown__item danger"
                    id="navLogoutBtn"
                    onClick={() => signOut()}
                    style={{ background: "none", border: "none", width: "100%", textAlign: "left", cursor: "pointer" }}
                  >
                    <svg
                      width={16}
                      height={16}
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ marginRight: 4 }}
                    >
                      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                      <polyline points="16 17 21 12 16 7" />
                      <line x1={21} y1={12} x2={9} y2={12} />
                    </svg>
                    Logout
                  </button>
                </div>
              </div>
            )}

            {/* Hamburger */}
            <button
              className={`navbar__hamburger${mobileOpen ? " active" : ""}`}
              id="hamburger"
              aria-label="Menu"
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((v) => !v)}
            >
              <span />
              <span />
              <span />
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Nav */}
      <div className={`mobile-nav${mobileOpen ? " open" : ""}`} id="mobileNav">
        <Link
          href="/"
          className={pathname === "/" ? "active" : ""}
          onClick={() => setMobileOpen(false)}
        >
          Home
        </Link>
        <Link
          href="/#allEventsSection"
          onClick={() => setMobileOpen(false)}
        >
          Events
        </Link>
        {user && (
          <Link
            href="/my-registrations"
            className={pathname === "/my-registrations" ? "active" : ""}
            onClick={() => setMobileOpen(false)}
          >
            My Registrations
          </Link>
        )}
        {!user && (
          <Link href="/login" onClick={() => setMobileOpen(false)}>
            Login
          </Link>
        )}
      </div>
    </>
  );
}
