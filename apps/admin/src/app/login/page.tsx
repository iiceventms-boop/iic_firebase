"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { useAdminAuth } from "@/contexts/AuthContext";

export default function AdminLoginPage() {
  const { signInWithEmail } = useAdminAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleEmail(e: React.FormEvent) {
    e.preventDefault(); setError(""); setLoading(true);
    try {
      await signInWithEmail(email, password);
      router.push("/");
    } catch (err: any) {
      const code = err?.code || "";
      if (code.includes("user-not-found") || code.includes("wrong-password") || code.includes("invalid-credential")) {
        setError("Invalid email or password.");
      } else if (code.includes("permission-denied")) {
        setError("Access denied. Admin credentials required.");
      } else {
        setError(err?.message || "Login failed.");
      }
    } finally { setLoading(false); }
  }

  return (
    <>
      <style>{`
        .admin-login-header { width: 100%; background: #fff; padding: 24px 0 16px; text-align: center; border-bottom: 1px solid #e8e8e8; box-shadow: 0 2px 8px rgba(0,0,0,0.04); }
        .admin-login-header__logos { display: flex; align-items: center; justify-content: center; gap: 16px; margin-bottom: 12px; }
        .admin-login-header__logos img { height: 48px; object-fit: contain; }
        .admin-login-header__text { font-family: 'Bebas Neue', sans-serif !important; font-size: 26px; letter-spacing: 0.5px; color: #1e293b; text-transform: uppercase; }
        .admin-login-header__title { font-family: 'Space Grotesk', sans-serif; font-size: 20px; font-weight: 800; color: #1a1a2e; letter-spacing: 0.5px; margin-top: 2px; }
        .admin-login-body { flex: 1; display: flex; align-items: center; justify-content: center; padding: 40px 20px; width: 100%; min-height: calc(100vh - 150px); background: #f8fafc; }
        .admin-login-card { background: #fff; border: 1px solid #e5e7eb; border-radius: 16px; box-shadow: 0 4px 24px rgba(0,0,0,0.08), 0 1px 3px rgba(0,0,0,0.04); padding: 40px 36px; width: 100%; max-width: 420px; animation: cardIn 0.4s ease forwards; }
        @keyframes cardIn { from { opacity: 0; transform: scale(0.96); } to { opacity: 1; transform: scale(1); } }
        .admin-login-card h1 { font-family: 'Space Grotesk', sans-serif; font-size: 24px; font-weight: 800; color: #1a1a2e; text-align: center; margin-bottom: 28px; }
        .admin-field { margin-bottom: 18px; }
        .admin-field label { display: block; font-size: 13px; font-weight: 600; color: #444; margin-bottom: 6px; }
        .admin-field label span { color: #e74c3c; }
        .admin-field-wrap { position: relative; display: flex; align-items: center; }
        .admin-field input { width: 100%; padding: 12px 14px; border: 1.5px solid #d1d5db; border-radius: 8px; font-size: 15px; font-family: 'Inter', sans-serif; color: #1a1a2e; background: #fafbfc; transition: border-color 0.2s, box-shadow 0.2s; outline: none; }
        .admin-field input::placeholder { color: #9ca3af; }
        .admin-field input:focus { border-color: #1B005D; box-shadow: 0 0 0 3px rgba(26,26,108,0.08); background: #fff; }
        .admin-toggle-pw { position: absolute; right: 10px; background: none; border: none; color: #9ca3af; cursor: pointer; padding: 4px; display: flex; align-items: center; }
        .admin-toggle-pw:hover { color: #555; }
        .admin-login-btn { width: 100%; padding: 13px; border: none; border-radius: 8px; background: #1B005D; color: #fff; font-size: 16px; font-weight: 700; font-family: 'Space Grotesk', sans-serif; cursor: pointer; transition: background 0.2s, transform 0.15s; margin-top: 6px; }
        .admin-login-btn:hover { background: #12124e; transform: translateY(-1px); }
        .admin-login-error { background: rgba(231,76,60,0.08); border: 1px solid rgba(231,76,60,0.2); border-radius: 8px; padding: 12px 16px; color: #e74c3c; font-size: 14px; margin-bottom: 16px; }
        @media (max-width: 480px) { .admin-login-card { padding: 28px 20px; margin: 0 12px; } .admin-login-header__logos img { height: 48px; } .admin-login-header__title { font-size: 16px; } }
      `}</style>
      
      <header className="admin-login-header">
        <div className="admin-login-header__logos">
          <img src="/images/vit-logo-new.png" alt="VIT" style={{ height: 48, width: "auto", objectFit: "contain" }} />
          <img src="/images/iic-logo-new.png" alt="IIC" style={{ height: 48, width: "auto", objectFit: "contain" }} />
          <img src="/images/edc-logo.png" alt="EDC" style={{ height: 48, width: "auto", objectFit: "contain" }} />
          <img src="/images/ipr-logo.jpg" alt="IPR" style={{ height: 75, width: "auto", objectFit: "contain" }} />
        </div>
        <div className="admin-login-header__text">The Office of Innovation, Startup and Technology Transfer</div>
        <div className="admin-login-header__title">ADMIN PANEL</div>
      </header>

      <div className="admin-login-body">
        <div className="admin-login-card">
          <h1>LOGIN</h1>
          
          <form onSubmit={handleEmail}>
            <div className="admin-field">
              <label htmlFor="email">Email Address <span>*</span></label>
              <div className="admin-field-wrap">
                <input id="email" type="email" placeholder="admin@email.com" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" />
              </div>
            </div>
            <div className="admin-field">
              <label htmlFor="password">Password <span>*</span></label>
              <div className="admin-field-wrap">
                <input id="password" type={showPassword ? "text" : "password"} placeholder="Enter your password" value={password} onChange={e => setPassword(e.target.value)} required autoComplete="current-password" />
                <button type="button" className="admin-toggle-pw" onClick={() => setShowPassword(!showPassword)} aria-label="Show password">
                  <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx={12} cy={12} r={3} />
                  </svg>
                </button>
              </div>
            </div>

            {error && <div className="admin-login-error">{error}</div>}

            <button type="submit" className="admin-login-btn" disabled={loading}>
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
