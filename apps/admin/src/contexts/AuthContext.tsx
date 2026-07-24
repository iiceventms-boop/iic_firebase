"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
} from "firebase/auth";
import { auth } from "@/lib/firebase";

export type UserRole = "student" | "admin" | "super_admin";

export interface AdminUser {
  uid: string;
  email: string | null;
  name: string | null;
  photoURL: string | null;
  role: UserRole;
}

interface AdminAuthContextValue {
  user: AdminUser | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);

  const buildUser = useCallback(async (fu: User): Promise<AdminUser | null> => {
    const result = await fu.getIdTokenResult(true);
    const role = (result.claims.role as UserRole) || "student";
    // Only allow admin/super_admin in the admin panel
    if (!["admin", "super_admin"].includes(role)) {
      await firebaseSignOut(auth);
      return null;
    }
    return {
      uid: fu.uid,
      email: fu.email,
      name: fu.displayName,
      photoURL: fu.photoURL,
      role,
    };
  }, []);

  useEffect(() => {
    // ── MOCK USER FOR UI TESTING ──
    if (process.env.NEXT_PUBLIC_MOCK_USER === "true") {
      setUser({
        uid: "mock-admin-123",
        email: "admin@vit.ac.in",
        name: "Mock Admin",
        photoURL: null,
        role: "super_admin",
      });
      setLoading(false);
      return () => {};
    }

    const unsub = onAuthStateChanged(auth, async (fu) => {
      if (fu) {
        const u = await buildUser(fu);
        setUser(u);
      } else {
        setUser(null);
      }
      setLoading(false);
    });
    return unsub;
  }, [buildUser]);

  const signInWithGoogle = useCallback(async () => {
    const provider = new GoogleAuthProvider();
    await signInWithPopup(auth, provider);
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email, password);
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    if (auth.currentUser) {
      const u = await buildUser(auth.currentUser);
      setUser(u);
    }
  }, [buildUser]);

  return (
    <AdminAuthContext.Provider value={{ user, loading, signInWithGoogle, signInWithEmail, signOut, refreshUser }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth(): AdminAuthContextValue {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error("useAdminAuth must be used within AdminAuthProvider");
  return ctx;
}
