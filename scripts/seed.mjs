// Creates the initial users and demo data with the Firebase Admin SDK.
// Run with: npm run seed
//
// The Admin SDK bypasses Security Rules entirely, which is why this file
// only ever runs locally and never ships to the browser.

import { initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { readFileSync } from "node:fs";

const serviceAccount = JSON.parse(
  readFileSync("./serviceAccountKey.json", "utf8")
);

initializeApp({ credential: cert(serviceAccount) });

const auth = getAuth();
const db = getFirestore();

// Creates an auth user and its matching Firestore profile document.
// If the email already exists we reuse it, so the script can be re-run.
async function creaUtente({ email, password, ...profilo }) {
  let uid;
  try {
    const user = await auth.createUser({ email, password });
    uid = user.uid;
    console.log(`  created: ${email}`);
  } catch (err) {
    if (err.code === "auth/email-already-exists") {
      const existing = await auth.getUserByEmail(email);
      uid = existing.uid;
      console.log(`  reused:  ${email}`);
    } else {
      throw err;
    }
  }

  await db.collection("users").doc(uid).set({ email, ...profilo });
  return uid;
}

async function seed() {
  console.log("Seeding...");

  // --- School -------------------------------------------------------
  const scuolaId = "scuola_verdi";
  await db.collection("scuole").doc(scuolaId).set({
    nome: "Scuola Primaria Verdi",
    indirizzo: "Via Roma 12, Mirandola (MO)",
  });

  // --- Users --------------------------------------------------------
  console.log("Users:");

  await creaUtente({
    email: "admin@test.it",
    password: "password123",
    ruolo: "admin",
    nome: "Anna",
    cognome: "Rossi",
    scuolaId,
  });

  const operatore1 = await creaUtente({
    email: "operatore1@test.it",
    password: "password123",
    ruolo: "operatore",
    nome: "Marco",
    cognome: "Bianchi",
    scuolaId,
    classiAssegnate: ["classe_1a"],
  });

  const operatore2 = await creaUtente({
    email: "operatore2@test.it",
    password: "password123",
    ruolo: "operatore",
    nome: "Laura",
    cognome: "Verdi",
    scuolaId,
    classiAssegnate: ["classe_2b"],
  });

  const genitore1 = await creaUtente({
    email: "genitore1@test.it",
    password: "password123",
    ruolo: "genitore",
    nome: "Giulia",
    cognome: "Ferrari",
  });

  const genitore2 = await creaUtente({
    email: "genitore2@test.it",
    password: "password123",
    ruolo: "genitore",
    nome: "Paolo",
    cognome: "Conti",
  });

  // --- Classes ------------------------------------------------------
  await db.collection("classi").doc("classe_1a").set({
    scuolaId,
    nome: "Prima A",
    annoScolastico: "2026/2027",
    operatoriIds: [operatore1],
    orarioPreScuola: { inizio: "07:30", fine: "08:30" },
  });

  await db.collection("classi").doc("classe_2b").set({
    scuolaId,
    nome: "Seconda B",
    annoScolastico: "2026/2027",
    operatoriIds: [operatore2],
    orarioPreScuola: { inizio: "07:30", fine: "08:30" },
  });

  // --- Children -----------------------------------------------------
  // genitoriIds is duplicated onto every presence record later on;
  // this collection is the source of truth for it.
  const bambini = [
    { id: "bambino_1", nome: "Sofia",  cognome: "Ferrari", classeId: "classe_1a", dataNascita: "2019-03-14", genitoriIds: [genitore1] },
    { id: "bambino_2", nome: "Luca",   cognome: "Ferrari", classeId: "classe_1a", dataNascita: "2020-07-02", genitoriIds: [genitore1] },
    { id: "bambino_3", nome: "Matteo", cognome: "Conti",   classeId: "classe_1a", dataNascita: "2019-11-20", genitoriIds: [genitore2] },
    { id: "bambino_4", nome: "Elena",  cognome: "Greco",   classeId: "classe_2b", dataNascita: "2018-05-09", genitoriIds: [] },
    { id: "bambino_5", nome: "Davide", cognome: "Marino",  classeId: "classe_2b", dataNascita: "2018-09-30", genitoriIds: [] },
  ];

  for (const b of bambini) {
    const { id, ...dati } = b;
    await db.collection("bambini").doc(id).set({ scuolaId, ...dati });
  }

  console.log("\nDone.");
  console.log("Login with admin@test.it / password123");
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});