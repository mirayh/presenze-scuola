// lib/data/bambini.ts

import {
  collection,
  query,
  where,
  getDocs,
  doc,
  writeBatch,
  addDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Bambino } from "@/lib/types";

export async function elencoBambini(): Promise<Bambino[]> {
  const snap = await getDocs(collection(db, "bambini"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Bambino);
}

export async function creaBambino(dati: Omit<Bambino, "id">) {
  const ref = await addDoc(collection(db, "bambini"), dati);
  return ref.id;
}

// Used by the operator screen: all children in one class.
// Matches the rule that allows reads when the caller is an operator
// assigned to that class.
export async function bambiniPerClasse(classeId: string): Promise<Bambino[]> {
  const snap = await getDocs(
    query(collection(db, "bambini"), where("classeId", "==", classeId))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Bambino);
}

// Used by the parent screen. The array-contains filter is what makes
// this query pass the rule — without it Firestore rejects the whole read.
export async function bambiniPerGenitore(uid: string): Promise<Bambino[]> {
  const snap = await getDocs(
    query(collection(db, "bambini"), where("genitoriIds", "array-contains", uid))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Bambino);
}

// Changing a child's guardians must also update every presence record,
// because genitoriIds on those records is an access index: it decides
// who can read them. A new guardian needs the history, a former one
// must lose access.
//
// Writes are chunked because a Firestore batch accepts at most 500
// operations. A school year produces roughly 200 records per child, so
// the limit is not reached here, but the code holds for children who
// stay in the system across multiple years.
export async function aggiornaGenitori(
  bambinoId: string,
  nuoviGenitoriIds: string[]
) {
  const presenze = await getDocs(
    query(collection(db, "presenze"), where("bambinoId", "==", bambinoId))
  );

  const refs = [
    doc(db, "bambini", bambinoId),
    ...presenze.docs.map((d) => d.ref),
  ];

  const DIMENSIONE_BLOCCO = 400;

  for (let i = 0; i < refs.length; i += DIMENSIONE_BLOCCO) {
    const batch = writeBatch(db);
    refs.slice(i, i + DIMENSIONE_BLOCCO).forEach((ref) => {
      batch.update(ref, { genitoriIds: nuoviGenitoriIds });
    });
    await batch.commit();
  }
}