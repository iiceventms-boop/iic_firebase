"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import AdminSidebar from "@/components/AdminSidebar";
import AdminTopbar from "@/components/AdminTopbar";
import { useAdminAuth } from "@/contexts/AuthContext";
import { getAdmins, callSetAdminRole, callRemoveAdminRole } from "@/lib/firestore";
import { formatDate } from "@/lib/utils";
import type { AdminUser } from "@/types";

export default function AdminsPage() {
  const { user, loading: authLoading } = useAdminAuth();
  const router = useRouter();
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{type:"success"|"error";text:string}|null>(null);
  const [showModal, setShowModal] = useState(false);
  
  // Note: the backend uses UID to grant role. We keep the legacy-style UI but we only actually use targetUid and role for Firebase.
  const [newUid, setNewUid] = useState("");
  const [newRole, setNewRole] = useState<"ADMIN"|"SUPER_ADMIN">("ADMIN");

  useEffect(() => {
    if (authLoading) return;
    if (!user) { router.push("/login"); return; }
    if (user.role !== "super_admin" && (user.role as string) !== "SUPER_ADMIN") { router.push("/"); return; }
    loadAdmins();
  }, [user, authLoading]);

  async function loadAdmins() {
    setLoading(true);
    try { setAdmins(await getAdmins()); } catch {}
    setLoading(false);
  }

  const showMsg = (type:"success"|"error", text:string) => { setMsg({type,text}); setTimeout(()=>setMsg(null),5000); };

  async function handleSetRole(e: React.FormEvent) {
    e.preventDefault();
    if (!newUid.trim()) { showMsg("error","Please enter the user UID."); return; }
    setSaving(true);
    try {
      await callSetAdminRole({ targetUid: newUid.trim(), role: newRole.toLowerCase() as any });
      showMsg("success", `Role '${newRole}' assigned successfully.`);
      setShowModal(false); setNewUid("");
      loadAdmins();
    } catch (err:any) { showMsg("error", err?.message || "Failed to set role."); }
    setSaving(false);
  }

  async function handleRemove(adminUid: string, adminEmail: string) {
    if (!confirm(`Remove admin access for ${adminEmail}?`)) return;
    setSaving(true);
    try {
      await callRemoveAdminRole({ targetUid: adminUid });
      showMsg("success", "Admin access removed.");
      loadAdmins();
    } catch (err:any) { showMsg("error", err?.message || "Failed to remove admin."); }
    setSaving(false);
  }

  return (
    <div className="admin-layout">
      <AdminSidebar />
      <main className="admin-main">
        <AdminTopbar />
        
        <div className="admin-content">
          {msg && <div className={`alert alert--${msg.type==="success"?"success":"danger"}`} style={{marginBottom:20}}>{msg.text}</div>}

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
            <button className="btn btn-primary" onClick={() => setShowModal(true)} style={{ borderRadius: 50 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              Add Admin
            </button>
          </div>

          <div className="admin-section-card">
            <div className="admin-section-card__body" style={{ padding: 0 }}>
              <table className="table" style={{ margin: 0 }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: "center" }}>Name</th>
                    <th style={{ textAlign: "center" }}>Email</th>
                    <th style={{ textAlign: "center" }}>Role</th>
                    <th style={{ textAlign: "center" }}>Added On</th>
                    <th style={{ textAlign: "center" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: "center", padding: 48, color: "var(--text-muted)", fontSize: 13 }}>
                        Loading admins...
                      </td>
                    </tr>
                  ) : admins.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: "center", padding: 48, color: "var(--text-muted)", fontSize: 13 }}>
                        No admins found.
                      </td>
                    </tr>
                  ) : admins.map(admin => (
                    <tr key={admin.uid}>
                      <td style={{ fontWeight: 500 }}>{admin.name}</td>
                      <td style={{ textAlign: "center" }}>{admin.email}</td>
                      <td style={{ textAlign: "center" }}>
                        <span className={`badge ${admin.role.toLowerCase() === "super_admin" ? "badge-primary" : "badge-secondary"}`}>
                          {admin.role.toLowerCase() === "super_admin" ? "Super Admin" : "Admin"}
                        </span>
                      </td>
                      <td style={{ textAlign: "center", color: "var(--text-muted)" }}>{formatDate(admin.createdAt)}</td>
                      <td style={{ textAlign: "center" }}>
                        {admin.uid !== user?.uid ? (
                          <button className="btn btn-secondary btn-sm" style={{ padding: "4px 12px", fontSize: 13, color: "var(--accent-danger)", borderColor: "var(--border-light)", background: "transparent" }} onClick={() => handleRemove(admin.uid, admin.email || "")} disabled={saving}>
                            Remove
                          </button>
                        ) : (
                          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>You</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      </main>

      {/* Add Admin Modal */}
      <div className={`modal-overlay ${showModal ? "" : "hidden"}`} onClick={(e) => { if (e.target === e.currentTarget) setShowModal(false); }}>
        <div className="modal" style={{ maxWidth: 500 }}>
          <div className="modal__header">
            <h3 className="modal__title">Add New Admin</h3>
            <button className="modal__close" onClick={() => setShowModal(false)}>&times;</button>
          </div>
          <div className="modal__body">
            <form onSubmit={handleSetRole}>
              <div className="form-group">
                <label className="form-label">User UID <span style={{ color: "var(--accent-danger)" }}>*</span></label>
                <input type="text" className="form-input" required placeholder="Firebase UID of existing user" value={newUid} onChange={e => setNewUid(e.target.value)} />
                <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>Must be a registered Firebase user.</div>
              </div>
              <div className="form-group">
                <label className="form-label">Role</label>
                <select className="form-select" value={newRole} onChange={e => setNewRole(e.target.value as any)}>
                  <option value="ADMIN">Admin</option>
                  <option value="SUPER_ADMIN">Super Admin</option>
                </select>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 24 }}>
                <button type="button" className="btn btn-secondary" style={{ borderRadius: 50 }} onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ borderRadius: 50 }} disabled={saving}>{saving ? "Adding..." : "Add Admin"}</button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
