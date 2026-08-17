import {
  collection,
  query,
  where,
  orderBy,
  getDocs,
  getDoc,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Bambino, Chiusura, Presenza, StatoPresenza } from "@/lib/types";

// Document IDs are deterministic: date + child. Registering the same
// child twice on the same day overwrites rather than duplicating.
function idPresenza(data: string, bambinoId: string) {
  return `${data}_${bambinoId}`;
}

// Firestore rules only allow the operator to *create* a chiusura, not
// update one — closing the same class/day a second time gets rejected
// with a permission error. Checking first lets the UI stop that before
// it happens instead of surfacing a confusing failure.
export async function chiusuraEsistente(
  classeId: string,
  data: string
): Promise<Chiusura | null> {
  const snap = await getDoc(doc(db, "chiusure", `${classeId}_${data}`));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as Chiusura) : null;
}

// Every presence record for one class on one day.
export async function presenzePerClasseEData(classeId: string, data: string) {
  const snap = await getDocs(
    query(
      collection(db, "presenze"),
      where("classeId", "==", classeId),
      where("data", "==", data)
    )
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Presenza);
}

// The parent query. The array-contains filter mirrors the rule exactly,
// which is the only reason Firestore lets this run.
export async function presenzePerGenitore(uid: string) {
  const snap = await getDocs(
    query(
      collection(db, "presenze"),
      where("genitoriIds", "array-contains", uid),
      orderBy("data", "desc")
    )
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Presenza);
}

// Called when a child arrives, or when the operator marks an absence
// reported by the parent. One document, written the moment it happens —
// arrivals are spread across the morning, not concentrated in one batch.
export async function registraStato(
  bambino: Bambino,
  data: string,
  stato: Extract<StatoPresenza, "presente" | "assente">,
  operatoreUid: string
) {
  await setDoc(doc(db, "presenze", idPresenza(data, bambino.id)), {
    bambinoId: bambino.id,
    classeId: bambino.classeId,
    scuolaId: bambino.scuolaId,
    data,
    stato,
    oraIngresso: stato === "presente" ? serverTimestamp() : null,
    oraUscita: null,
    registratoDaUid: operatoreUid,
    uscitaRegistrataDaUid: null,
    chiusuraAutomatica: false,
    uscitaNonRegistrata: false,
    genitoriIds: bambino.genitoriIds,
  });
}

// updateDoc, not setDoc: setDoc would replace the whole document and
// wipe oraIngresso and genitoriIds. updateDoc also fails if the document
// does not exist, which is correct — there is no exit without an entry.
export async function registraUscita(
  bambinoId: string,
  data: string,
  operatoreUid: string
) {
  await updateDoc(doc(db, "presenze", idPresenza(data, bambinoId)), {
    stato: "uscito",
    oraUscita: serverTimestamp(),
    uscitaRegistrataDaUid: operatoreUid,
  });
}

// End of day. Fills in the children with no record as absent, and flags
// the ones still marked present as missing an exit time.
//
// We do not invent an exit time. A record declared incomplete is better
// than a record that looks complete and is wrong.
export async function chiudiGiornata(
  classeId: string,
  data: string,
  operatoreUid: string
) {
  const [bambiniSnap, presenzeSnap] = await Promise.all([
    getDocs(query(collection(db, "bambini"), where("classeId", "==", classeId))),
    getDocs(
      query(
        collection(db, "presenze"),
        where("classeId", "==", classeId),
        where("data", "==", data)
      )
    ),
  ]);

  // Map, not Set: we need the stored state, not just whether a record exists.
  const registrati = new Map(
    presenzeSnap.docs.map((d) => [d.data().bambinoId as string, d])
  );

  const batch = writeBatch(db);
  let creati = 0;
  let usciteNonRegistrate = 0;
  let scuolaId: string | null = null;

  bambiniSnap.docs.forEach((d) => {
    const b = d.data();
    scuolaId = b.scuolaId;
    const esistente = registrati.get(d.id);

    if (!esistente) {
      batch.set(doc(db, "presenze", idPresenza(data, d.id)), {
        bambinoId: d.id,
        classeId: b.classeId,
        scuolaId: b.scuolaId,
        data,
        stato: "assente",
        oraIngresso: null,
        oraUscita: null,
        registratoDaUid: operatoreUid,
        uscitaRegistrataDaUid: null,
        chiusuraAutomatica: true,
        uscitaNonRegistrata: false,
        genitoriIds: b.genitoriIds ?? [],
      });
      creati++;
    } else if (esistente.data().stato === "presente") {
      batch.update(esistente.ref, { uscitaNonRegistrata: true });
      usciteNonRegistrate++;
    }
  });

  // Written in the same batch, so a closed day and its records are
  // never out of step with each other.
  batch.set(doc(db, "chiusure", `${classeId}_${data}`), {
    classeId,
    scuolaId,
    data,
    chiusaIl: serverTimestamp(),
    chiusaDaUid: operatoreUid,
    bambiniAggiunti: creati,
    usciteNonRegistrate,
  });

  await batch.commit();
  return { creati, usciteNonRegistrate };
}

// Admin-only, per firestore.rules: deleting the chiusura document is what
// "reopens" the day — its mere absence is what the update rule checks
// for. Reopening does not touch the records chiudiGiornata already
// wrote; correggiPresenza is how those get fixed afterwards.
export async function riapriGiornata(classeId: string, data: string) {
  await deleteDoc(doc(db, "chiusure", `${classeId}_${data}`));
}

// Admin-only correction, for when an operator's record needs fixing and
// the day may already be closed. Like the operator actions, this never
// backdates a time — the timestamp it writes is the moment of the
// correction, not a claim about when the child actually arrived or left.
// Correcting supersedes chiudiGiornata's own guesses, so both of its
// flags are cleared.
export async function correggiPresenza(
  presenzaId: string,
  stato: StatoPresenza
) {
  const campiStato =
    stato === "assente"
      ? { oraIngresso: null, oraUscita: null, uscitaRegistrataDaUid: null }
      : stato === "presente"
        ? { oraIngresso: serverTimestamp(), oraUscita: null, uscitaRegistrataDaUid: null }
        : { oraUscita: serverTimestamp() };

  await updateDoc(doc(db, "presenze", presenzaId), {
    stato,
    uscitaNonRegistrata: false,
    chiusuraAutomatica: false,
    ...campiStato,
  });
}