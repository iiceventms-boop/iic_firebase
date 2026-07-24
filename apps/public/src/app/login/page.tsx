"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";

export default function LoginPage() {
  const { signInWithGoogle } = useAuth();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleGoogle() {
    setError(""); setLoading(true);
    try {
      await signInWithGoogle();
      router.push("/");
    } catch (err: any) {
      if (err?.code === "auth/popup-closed-by-user") { setLoading(false); return; }
      setError(err?.message || "Login failed.");
      setLoading(false);
    }
  }

  return (
    <>
      <style>{`
        .auth-inst-page { min-height: 100vh; background: #ffffff; display: flex; flex-direction: column; align-items: center; }
        .auth-inst-header { width: 100%; background: #fff; padding: 24px 0 16px; text-align: center; border-bottom: 1px solid #e8e8e8; box-shadow: 0 2px 8px rgba(0,0,0,0.04); }
        .auth-inst-header__logos { display: flex; align-items: center; justify-content: center; gap: 16px; margin-bottom: 12px; }
        .auth-inst-header__text { font-family: 'Bebas Neue', sans-serif !important; font-size: 26px; letter-spacing: 0.5px; color: #1e293b; text-transform: uppercase; }
        .auth-inst-body { flex: 1; display: flex; align-items: center; justify-content: center; padding: 40px 20px; width: 100%; }
        .auth-inst-card { background: #fff; border: 1px solid #e5e7eb; border-radius: 16px; box-shadow: 0 4px 24px rgba(0,0,0,0.08), 0 1px 3px rgba(0,0,0,0.04); padding: 48px 40px; width: 100%; max-width: 440px; animation: scaleIn 0.4s ease forwards; text-align: center; }
        @keyframes scaleIn { from { opacity: 0; transform: scale(0.96); } to { opacity: 1; transform: scale(1); } }
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        .auth-inst-card__heading { font-family: 'Space Grotesk', sans-serif; font-size: 26px; font-weight: 800; color: #1a1a2e; margin-bottom: 8px; }
        .auth-inst-card__sub { font-size: 14px; color: #6b7280; margin-bottom: 32px; line-height: 1.5; }
        .auth-domain-notice { display: flex; align-items: center; gap: 8px; justify-content: center; background: #f0f7ff; border: 1px solid #bfdbfe; border-radius: 10px; padding: 12px 16px; font-size: 13px; color: #1e40af; margin-top: 24px; }
        .auth-inst-error { background: rgba(231,76,60,0.08); border: 1px solid rgba(231,76,60,0.2); border-radius: 10px; padding: 14px 18px; color: #e74c3c; font-size: 14px; margin-bottom: 20px; display: flex; align-items: center; gap: 10px; text-align: left; }
        
        .google-btn { width: 100%; display: flex; align-items: center; justify-content: center; gap: 12px; padding: 12px 24px; background: #fff; border: 1.5px solid #e5e7eb; border-radius: 30px; cursor: pointer; font-size: 15px; font-weight: 500; color: #374151; transition: all 0.2s; box-shadow: 0 1px 2px rgba(0,0,0,0.05); }
        .google-btn:hover { background: #f9fafb; border-color: #d1d5db; box-shadow: 0 2px 4px rgba(0,0,0,0.05); }
        .google-btn:active { background: #f3f4f6; }
        
        @media (max-width: 480px) { .auth-inst-card { padding: 32px 20px; margin: 0 8px; } .auth-inst-header__logos img { height: clamp(36px, 10vw, 48px); } .auth-inst-header__text { font-size: clamp(14px, 5vw, 20px) !important; padding: 0 12px; } }
      `}</style>

      <div className="auth-inst-page">
        <header className="auth-inst-header">
          <div className="auth-inst-header__logos">
            <img src="/images/vit-logo-new.png" alt="VIT" style={{ height: 48, width: "auto", objectFit: "contain" }} />
            <img src="/images/iic-logo-new.png" alt="IIC" style={{ height: 48, width: "auto", objectFit: "contain" }} />
            <img src="/images/edc-logo.png" alt="EDC" style={{ height: 48, width: "auto", objectFit: "contain" }} />
            <img src="/images/ipr-logo.jpg" alt="IPR" style={{ height: 68, width: "auto", objectFit: "contain" }} />
          </div>
          <div className="auth-inst-header__text">The Office of Innovation, Startup and Technology Transfer</div>
        </header>

        <div className="auth-inst-body">
          <div className="auth-inst-card">
            <h1 className="auth-inst-card__heading">Welcome</h1>
            <p className="auth-inst-card__sub">Sign in with your VIT student Google account to access events, registrations, and certificates.</p>

            {error && (
              <div className="auth-inst-error">
                <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><circle cx={12} cy={12} r={10}/><line x1={15} y1={9} x2={9} y2={15}/><line x1={9} y1={9} x2={15} y2={15}/></svg>
                <span>{error}</span>
              </div>
            )}

            <button onClick={handleGoogle} disabled={loading} className="google-btn">
              {loading ? (
                <>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ animation: "spin 1s linear infinite" }}><path d="M21 12a9 9 0 11-6.219-8.56"/></svg>
                  <span>Signing you in...</span>
                </>
              ) : (
                <>
                  <svg width="20" height="20" viewBox="0 0 48 48">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
                  </svg>
                  <span>Sign in with Google</span>
                </>
              )}
            </button>

            <div className="auth-domain-notice">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><circle cx={12} cy={12} r={10}/><line x1={12} y1={8} x2={12} y2={12}/><line x1={12} y1={16} x2={12.01} y2={16}/></svg>
              <span>Only <strong>@vitstudent.ac.in</strong> email addresses are accepted</span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
