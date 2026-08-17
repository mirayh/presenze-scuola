// Shared TypeScript types. These mirror the Firestore document shapes.
// Firestore itself is schemaless — these types are our own contract.

import type { Timestamp } from "firebase/firestore";

export type Ruolo = "admin" | "operatore" | "genitore";

export type Utente = {
  uid: string;
  ruolo: Ruolo;
  nome: string;
  cognome: string;
  email: string;
  scuolaId?: string;          // admin and operatore only
  classiAssegnate?: string[]; // operatore only
};

export type Scuola = {
  id: string;
  nome: string;
  indirizzo: string;
};

export type Classe = {
  id: string;
  scuolaId: string;
  nome: string;
  annoScolastico: string;
  operatoriIds: string[];
  orarioPreScuola?: { inizio: string; fine: string };
};

export type Bambino = {
  id: string;
  scuolaId: string;
  classeId: string;
  nome: string;
  cognome: string;
  dataNascita: string;   // ISO format: "2019-04-12"
  genitoriIds: string[];
};

export type StatoPresenza = "presente" | "uscito" | "assente";

export type Presenza = {
  id: string;               // "2026-08-17_bambinoId"
  bambinoId: string;
  classeId: string;
  scuolaId: string;
  data: string;             // ISO format: "2026-08-17"
  stato: StatoPresenza;
  oraIngresso: Timestamp | null;
  oraUscita: Timestamp | null;
  registratoDaUid: string;
  uscitaRegistrataDaUid: string | null;
  chiusuraAutomatica: boolean;   // true = filled in by end-of-day closing
  uscitaNonRegistrata: boolean;  // true = day closed while still "presente"
  genitoriIds: string[];         // access index, kept in sync with bambino
};

export type Chiusura = {
  id: string;               // "classeId_2026-08-17"
  classeId: string;
  scuolaId: string;
  data: string;
  chiusaDaUid: string;
  bambiniAggiunti: number;
  usciteNonRegistrate: number;
};