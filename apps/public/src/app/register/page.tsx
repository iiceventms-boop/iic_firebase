"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import Navbar from "@/components/Navbar";
import { useAuth } from "@/contexts/AuthContext";

export default function RegisterPage() {
  const { signUpWithEmail } = useAuth();
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setSuccess("");

    if (!name.trim() || name.trim().length < 3) {
      setError("Please enter your full name (at least 3 characters)."); return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters."); return;
    }
    if (password !== confirmPw) {
      setError("Passwords do not match."); return;
    }

    setLoading(true);
    try {
      await signUpWithEmail(email, password, name.trim());
      setSuccess(
        "Account created! Please check your email for a verification link, then you can log in."
      );
      setTimeout(() => router.push("/login"), 4000);
    } catch (err: any) {
      const code = err?.code || "";
      if (code.includes("email-already-in-use")) {
        setError("An account with this email already exists.");
      } else if (code.includes("weak-password")) {
        setError("Password is too weak. Use at least 8 characters.");
      } else {
        setError(err?.message || "Registration failed. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page-register">
      <Navbar />

      <div className="auth-container">
        <div className="auth-card" id="registerCard">
          <div className="auth-card__logo">
            <Image src="/images/iic-logo-new.png" alt="IIC Logo" width={56} height={56} />
          </div>
          <h1 className="auth-card__title">Create Account</h1>
          <p className="auth-card__subtitle">Register to access IIC events</p>

          {error && <div className="alert alert--danger" id="registerError">{error}</div>}
          {success && <div className="alert alert--success" id="registerSuccess">{success}</div>}

          {!success && (
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label className="form-label" htmlFor="regName">Full Name</label>
                <input
                  id="regName"
                  type="text"
                  className="form-input"
                  placeholder="e.g. Arjun Sharma"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  autoComplete="name"
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="regEmail">VIT Email</label>
                <input
                  id="regEmail"
                  type="email"
                  className="form-input"
                  placeholder="name@vitstudent.ac.in"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="regPassword">Password</label>
                <input
                  id="regPassword"
                  type="password"
                  className="form-input"
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  autoComplete="new-password"
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="regConfirmPw">Confirm Password</label>
                <input
                  id="regConfirmPw"
                  type="password"
                  className="form-input"
                  placeholder="Repeat your password"
                  value={confirmPw}
                  onChange={(e) => setConfirmPw(e.target.value)}
                  required
                  autoComplete="new-password"
                />
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={loading}>
                {loading ? "Creating account..." : "Create Account"}
              </button>
            </form>
          )}

          <div style={{ textAlign: "center", marginTop: 20, fontSize: 14, color: "#64748b" }}>
            Already have an account?{" "}
            <Link href="/login" style={{ color: "var(--accent-primary)", fontWeight: 600 }}>
              Sign in
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
