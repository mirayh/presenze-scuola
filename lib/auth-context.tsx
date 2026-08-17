// Holds the current user and their role, and exposes login/logout.
// Firebase's own user object carries no role information, so after
// authentication we read the matching users/{uid} document from Firestore.

"use client";

import { createContext, useContext, useEffect, useState } from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "./firebase";
import type { Utente } from "./types";

type AuthState = {
  user: User | null;
  profilo: Utente | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profilo, setProfilo] = useState<Utente | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Fires once on mount with any restored session, then on every
    // sign-in and sign-out. Returns its own unsubscribe function.
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);

      if (u) {
        const snap = await getDoc(doc(db, "users", u.uid));
        setProfilo(
          snap.exists() ? ({ uid: u.uid, ...snap.data() } as Utente) : null
        );
      } else {
        setProfilo(null);
      }

      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const login = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email, password);
  };

  const logout = async () => {
    await signOut(auth);
  };

  return (
    <AuthContext.Provider value={{ user, profilo, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}