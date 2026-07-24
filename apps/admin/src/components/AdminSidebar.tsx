"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function AdminSidebar() {
  const pathname = usePathname();

  function isActive(href: string) {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  }

  return (
    <aside className="admin-sidebar" id="adminSidebar">
      <div style={{ padding: "24px 24px 16px 24px" }}>
        <div style={{ fontSize: "12px", fontWeight: 600, color: "#64748B", letterSpacing: "1px", textTransform: "uppercase", marginBottom: "16px" }}>
          MAIN MENU
        </div>
        <nav style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <Link href="/" className={`admin-nav-link ${isActive("/") ? "active" : ""}`} style={{ display: "flex", alignItems: "center", gap: "12px", padding: "12px 16px", borderRadius: "8px", color: isActive("/") ? "#fff" : "#94a3b8", background: isActive("/") ? "#1B005D" : "transparent", textDecoration: "none", fontSize: "14px", fontWeight: 500 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
            Dashboard
          </Link>
          <Link href="/events" className={`admin-nav-link ${isActive("/events") ? "active" : ""}`} style={{ display: "flex", alignItems: "center", gap: "12px", padding: "12px 16px", borderRadius: "8px", color: isActive("/events") ? "#fff" : "#94a3b8", background: isActive("/events") ? "#1B005D" : "transparent", textDecoration: "none", fontSize: "14px", fontWeight: 500 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
            Manage Events
          </Link>
          <Link href="/participants" className={`admin-nav-link ${isActive("/participants") ? "active" : ""}`} style={{ display: "flex", alignItems: "center", gap: "12px", padding: "12px 16px", borderRadius: "8px", color: isActive("/participants") ? "#fff" : "#94a3b8", background: isActive("/participants") ? "#1B005D" : "transparent", textDecoration: "none", fontSize: "14px", fontWeight: 500 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
            Upload Attendance
          </Link>
          <Link href="/certificates" className={`admin-nav-link ${isActive("/certificates") ? "active" : ""}`} style={{ display: "flex", alignItems: "center", gap: "12px", padding: "12px 16px", borderRadius: "8px", color: isActive("/certificates") ? "#fff" : "#94a3b8", background: isActive("/certificates") ? "#1B005D" : "transparent", textDecoration: "none", fontSize: "14px", fontWeight: 500 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89L17 22l-5-3-5 3 1.523-9.11"/></svg>
            Send Certificates
          </Link>
          <Link href="/admins" className={`admin-nav-link ${isActive("/admins") ? "active" : ""}`} style={{ display: "flex", alignItems: "center", gap: "12px", padding: "12px 16px", borderRadius: "8px", color: isActive("/admins") ? "#fff" : "#94a3b8", background: isActive("/admins") ? "#1B005D" : "transparent", textDecoration: "none", fontSize: "14px", fontWeight: 500 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
            Admins
          </Link>
        </nav>
      </div>
    </aside>
  );
}
