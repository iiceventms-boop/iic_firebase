"use client";

import { useState } from "react";
import { useAdminAuth } from "@/contexts/AuthContext";

export default function AdminTopbar() {
  const { user, signOut } = useAdminAuth();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const initials = user?.name
    ? user.name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("")
    : "A";

  const displayRole = user?.role === "super_admin" ? "Super Admin" : "Admin";

  return (
    <header className="admin-topbar">
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <button className="admin-sidebar-toggle" id="sidebarToggle" aria-label="Toggle Sidebar" style={{ display: "none", background: "none", border: "none", cursor: "pointer", color: "#64748B", padding: 4 }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="18" x2="21" y2="18" /></svg>
        </button>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <img src="/images/vit-logo-new.png" alt="VIT Logo" style={{ height: 38, objectFit: "contain" }} />
          <img src="/images/iic-logo-new.png" alt="IIC Logo" style={{ height: 40, objectFit: "contain" }} />
          <img src="/images/edc-logo.png" alt="EDC Logo" style={{ height: 40, objectFit: "contain" }} />
          <img src="/images/ipr-logo.jpg" alt="IPR Logo" style={{ height: 52, objectFit: "contain" }} />
        </div>
        <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 26, letterSpacing: 0.5, color: "#1B005D", borderLeft: "2px solid #e2e8f0", paddingLeft: 16, marginLeft: 4, whiteSpace: "nowrap", marginBottom: -4 }}>
          THE OFFICE OF INNOVATION, STARTUP AND TECHNOLOGY TRANSFER
        </div>
      </div>

      <div className="admin-topbar__right">
        <button className="admin-search-btn" id="openGlobalSearchBtn" aria-label="Search" onClick={() => setSearchOpen(true)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
        </button>

        <div className="admin-profile-menu">
          <button className="admin-avatar-trigger" onClick={() => setDropdownOpen(!dropdownOpen)}>
            <div className="admin-avatar" style={{ background: "#1B005D", color: "white", borderRadius: "50%", width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 600 }}>{initials}</div>
          </button>

          <div className={`admin-profile-dropdown ${dropdownOpen ? "" : "hidden"}`}>
            <div className="admin-profile-dropdown__header">
              <div style={{ fontWeight: 600, color: "var(--text-heading)", fontSize: 14 }}>{user?.name || "Administrator"}</div>
              <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>{displayRole}</div>
              <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>{user?.email || "admin@iic.edu"}</div>
            </div>
            <div className="admin-profile-dropdown__body">
              <button className="logout-btn" onClick={() => signOut()} style={{ width: "100%", textAlign: "left", background: "none", border: "none", cursor: "pointer", display: "flex", alignItems: "center", gap: 8, padding: "12px 16px", color: "#e74c3c", fontSize: 14, fontWeight: 500 }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg>
                Logout
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Global Search Modal */}
      {searchOpen && (
        <div className="modal-overlay visible" onClick={() => setSearchOpen(false)} style={{ zIndex: 1000, position: "fixed", inset: 0, backgroundColor: "rgba(28, 28, 43, 0.55)", backdropFilter: "blur(4px)", display: "flex", alignItems: "flex-start", justifyContent: "center", paddingTop: "10vh" }}>
          <div className="search-modal" onClick={e => e.stopPropagation()} style={{ background: "#fff", width: "100%", maxWidth: "640px", borderRadius: "12px", boxShadow: "0 10px 25px rgba(0,0,0,0.1)", overflow: "hidden", animation: "modalSlideIn 0.2s ease-out" }}>
            <div style={{ display: "flex", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid #e2e8f0" }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#64748B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
              <input type="text" placeholder="Search for events..." autoFocus style={{ flex: 1, border: "none", outline: "none", fontSize: "16px", padding: "0 16px", color: "#334155" }} />
              <button onClick={() => setSearchOpen(false)} style={{ background: "none", border: "none", cursor: "pointer", color: "#64748B", padding: 4, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
              </button>
            </div>
            <div style={{ padding: "60px 20px", textAlign: "center", color: "#64748B", fontSize: "14px" }}>
              Type to search events...
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
