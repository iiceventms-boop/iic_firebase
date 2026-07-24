"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";

interface VerifyResult {
  verified: boolean;
  status: "VERIFIED" | "INVALID" | "ERROR";
  message: string;
  certificate?: {
    certificate_id: string;
    student_name: string;
    registration_number?: string;
    event_name: string;
    event_date: string;
    venue: string;
    issue_date: string;
    certificate_url?: string | null;
  };
}

function VerifyContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || searchParams.get("id") || "";
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      setResult({
        verified: false,
        status: "INVALID",
        message: "No token or ID was provided in the URL.",
      });
      return;
    }
    
    verify(token);
  }, [token]);

  async function verify(t: string) {
    setLoading(true);
    setResult(null);
    try {
      const fnBase =
        process.env.NEXT_PUBLIC_FUNCTIONS_URL ||
        `https://us-central1-${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}.cloudfunctions.net`;
      const res = await fetch(
        `${fnBase}/verifyCertificate?token=${encodeURIComponent(t.trim())}`
      );
      const data = await res.json();
      setResult(data);
    } catch {
      setResult({
        verified: false,
        status: "ERROR",
        message: "A network or server error occurred while verifying. Please try again later.",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <style>{`
        body {
          background: #F8FAFC;
          display: flex;
          justify-content: center;
          align-items: center;
          min-height: 100vh;
          margin: 0;
          font-family: 'Poppins', sans-serif;
        }
        .verify-container {
          background: white;
          border-radius: 16px;
          box-shadow: 0 10px 30px rgba(0,0,0,0.05);
          width: 100%;
          max-width: 500px;
          padding: clamp(24px, 5vw, 40px);
          text-align: center;
          margin: 0 16px;
        }
        .verify-logo {
          display: flex;
          justify-content: center;
          align-items: center;
          gap: 16px;
          margin-bottom: 24px;
          width: 100%;
        }
        .verify-logo img {
          max-width: 18%;
          max-height: 47px;
          width: auto;
          height: auto;
          object-fit: contain;
        }
        .verify-logo img.vit-logo-large {
          max-width: 35%;
          max-height: 55px;
        }
        .status-icon {
          width: 80px;
          height: 80px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 24px;
        }
        .status-icon.loading {
          background: #E2E8F0;
          color: #64748B;
          animation: pulse 1.5s infinite;
        }
        .status-icon.verified {
          background: #DCFCE7;
          color: #22C55E;
        }
        .status-icon.invalid {
          background: #FEE2E2;
          color: #EF4444;
        }
        @keyframes pulse {
          0% { opacity: 0.6; }
          50% { opacity: 1; }
          100% { opacity: 0.6; }
        }
        .verify-title {
          font-size: 24px;
          font-weight: 700;
          color: #1E293B;
          margin-bottom: 8px;
        }
        .verify-desc {
          color: #64748B;
          font-size: 14px;
          margin-bottom: 30px;
        }
        .details-card {
          background: #F8FAFC;
          border: 1px solid #E2E8F0;
          border-radius: 12px;
          padding: 20px;
          text-align: left;
        }
        .detail-row {
          margin-bottom: 12px;
        }
        .detail-row:last-child {
          margin-bottom: 0;
        }
        .detail-label {
          font-size: 12px;
          color: #64748B;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          margin-bottom: 2px;
          font-weight: 600;
        }
        .detail-value {
          font-size: 15px;
          color: #0F172A;
          font-weight: 500;
        }
        .cert-id-tag {
          display: inline-block;
          background: #E0E7FF;
          color: #4F46E5;
          padding: 4px 10px;
          border-radius: 6px;
          font-family: monospace;
          font-size: 14px;
          font-weight: 600;
          margin-top: 4px;
        }
        #errorMsg {
          color: #EF4444;
          font-size: 14px;
          font-weight: 500;
          margin-top: 10px;
        }
        @media (max-width: 480px) {
          body {
            align-items: flex-start;
            padding: 24px 0;
          }
          .verify-container {
            padding: 24px 16px;
            border-radius: 12px;
            margin: 0 12px;
          }
          .verify-logo {
            gap: 12px;
            margin-bottom: 16px;
          }
          .verify-logo img {
            height: 36px;
          }
          .verify-title {
            font-size: 20px;
          }
          .status-icon {
            width: 64px;
            height: 64px;
            margin: 0 auto 16px;
          }
          .details-card {
            padding: 16px;
          }
        }
        @media (max-width: 360px) {
          .verify-logo img {
            height: 28px;
          }
          .verify-container {
            padding: 20px 12px;
            margin: 0 8px;
          }
          .verify-title {
            font-size: 18px;
          }
        }
      `}</style>

      <div className="verify-container">
        <div className="verify-logo">
          <img src="/images/vit-logo-new.png" alt="VIT Logo" className="vit-logo-large" />
          <img src="/images/iic-logo-new.png" alt="IIC Logo" />
          <img src="/images/edc-logo.png" alt="EDC Logo" />
          <img src="/images/ipr-logo.jpg" alt="IPR Logo" />
        </div>

        {loading ? (
          <>
            <div className="status-icon loading" id="statusIcon">
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            </div>
            <h1 className="verify-title" id="statusTitle">Verifying Certificate...</h1>
            <p className="verify-desc" id="statusDesc">Please wait while we check our records.</p>
          </>
        ) : result?.verified ? (
          <>
            <div className="status-icon verified" id="statusIcon">
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
            </div>
            <h1 className="verify-title" id="statusTitle" style={{ color: "#16A34A" }}>Certificate Verified!</h1>
            <p className="verify-desc" id="statusDesc">This is a valid certificate issued by IIC VIT.</p>

            <div className="details-card" id="detailsCard" style={{ display: "block" }}>
              <div className="detail-row">
                <div className="detail-label">Student Name</div>
                <div className="detail-value" id="valName">{result.certificate?.student_name}</div>
              </div>
              <div className="detail-row">
                <div className="detail-label">Registration Number</div>
                <div className="detail-value" id="valRegNo">{result.certificate?.registration_number || "—"}</div>
              </div>
              <div className="detail-row">
                <div className="detail-label">Event</div>
                <div className="detail-value" id="valEvent">{result.certificate?.event_name}</div>
              </div>
              <div className="detail-row">
                <div className="detail-label">Date of Issue</div>
                <div className="detail-value" id="valDate">
                  {result.certificate?.issue_date ? new Date(result.certificate.issue_date).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : "—"}
                </div>
              </div>
              <div className="detail-row" style={{ marginTop: 20 }}>
                <div className="detail-label">Certificate ID</div>
                <div className="cert-id-tag" id="valCertId">{result.certificate?.certificate_id}</div>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="status-icon invalid" id="statusIcon">
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </div>
            <h1 className="verify-title" id="statusTitle" style={{ color: "#DC2626" }}>
              {result?.status === "INVALID" ? "Invalid Verification Link" : "Invalid Certificate"}
            </h1>
            <p className="verify-desc" id="statusDesc">{result?.message || "This certificate could not be verified in our system."}</p>
          </>
        )}
      </div>
    </>
  );
}

export default function VerifyPage() {
  return (
    <Suspense fallback={<div style={{ padding: 80, textAlign: "center" }}>Loading...</div>}>
      <VerifyContent />
    </Suspense>
  );
}
