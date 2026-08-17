import { collection, query, getDocs, addDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Scuola } from "@/lib/types";

export async function elencoScuole(): Promise<Scuola[]> {
  const snap = await getDocs(query(collection(db, "scuole")));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Scuola);
}

export async function creaScuola(nome: string, indirizzo: string) {
  const ref = await addDoc(collection(db, "scuole"), { nome, indirizzo });
  return ref.id;
}
