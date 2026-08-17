import {
  collection,
  query,
  where,
  documentId,
  getDocs,
  addDoc,
  doc,
  writeBatch,
  arrayUnion,
  arrayRemove,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Classe } from "@/lib/types";

export async function elencoClassi(scuolaId?: string): Promise<Classe[]> {
  const q = scuolaId
    ? query(collection(db, "classi"), where("scuolaId", "==", scuolaId))
    : query(collection(db, "classi"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Classe);
}

// Used by the operator screen to resolve the IDs stored on their profile
// into full class objects.
//
// The `in` operator accepts at most 30 values per query, which is far
// beyond what one operator would ever be assigned.
export async function classiPerIds(ids: string[]): Promise<Classe[]> {
  if (ids.length === 0) return [];
  const snap = await getDocs(
    query(collection(db, "classi"), where(documentId(), "in", ids))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Classe);
}

export async function creaClasse(dati: Omit<Classe, "id">) {
  const ref = await addDoc(collection(db, "classi"), dati);
  return ref.id;
}

// Assigning an operator touches two documents: the class needs to list
// the operator, and the operator's profile needs to list the class.
// The rules read `classiAssegnate` from the profile, so if only one side
// were updated the operator would still be locked out.
//
// A batch keeps the two sides from drifting apart.
export async function assegnaOperatore(classeId: string, operatoreUid: string) {
  const batch = writeBatch(db);

  batch.update(doc(db, "classi", classeId), {
    operatoriIds: arrayUnion(operatoreUid),
  });
  batch.update(doc(db, "users", operatoreUid), {
    classiAssegnate: arrayUnion(classeId),
  });

  await batch.commit();
}

export async function rimuoviOperatore(classeId: string, operatoreUid: string) {
  const batch = writeBatch(db);

  batch.update(doc(db, "classi", classeId), {
    operatoriIds: arrayRemove(operatoreUid),
  });
  batch.update(doc(db, "users", operatoreUid), {
    classiAssegnate: arrayRemove(classeId),
  });

  await batch.commit();
}