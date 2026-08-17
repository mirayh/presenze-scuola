import { initializeApp, deleteApp } from "firebase/app";
import { getAuth, createUserWithEmailAndPassword, signOut } from "firebase/auth";
import { collection, query, where, getDocs, doc, setDoc } from "firebase/firestore";
import { db, firebaseConfig } from "@/lib/firebase";
import type { Utente, Ruolo } from "@/lib/types";

export async function elencoUtenti(): Promise<Utente[]> {
  const snap = await getDocs(collection(db, "users"));
  return snap.docs.map((d) => ({ uid: d.id, ...d.data() }) as Utente);
}

export async function utentiPerRuolo(ruolo: Ruolo): Promise<Utente[]> {
  const snap = await getDocs(
    query(collection(db, "users"), where("ruolo", "==", ruolo))
  );
  return snap.docs.map((d) => ({ uid: d.id, ...d.data() }) as Utente);
}

// Creating a user with the client SDK signs that user in, which would
// kick the admin out of their own session. A second app instance has its
// own auth context, so the primary session is left untouched.
//
// In production this belongs in a Cloud Function with the Admin SDK,
// where no client session is involved at all.
export async function creaUtente(
  email: string,
  password: string,
  profilo: Omit<Utente, "uid" | "email">
) {
  const secondaryApp = initializeApp(firebaseConfig, "Secondary");
  const secondaryAuth = getAuth(secondaryApp);

  try {
    const cred = await createUserWithEmailAndPassword(
      secondaryAuth,
      email,
      password
    );
    await setDoc(doc(db, "users", cred.user.uid), { email, ...profilo });
    await signOut(secondaryAuth);
    return cred.user.uid;
  } finally {
    // Always tear the second app down, even if creation failed, or a
    // retry would hit "app already exists".
    await deleteApp(secondaryApp);
  }
}