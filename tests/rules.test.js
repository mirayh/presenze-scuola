// Security Rules tests. Run against the Firestore emulator:
//   firebase emulators:exec --only firestore "npx vitest run"

import { readFileSync } from "node:fs";
import { beforeAll, afterAll, describe, it } from "vitest";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from "@firebase/rules-unit-testing";
import {
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  writeBatch,
  collection,
  query,
  where,
} from "firebase/firestore";

let testEnv;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "demo-presenze",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });

  // Seed with rules disabled, so the fixtures themselves are not
  // blocked by the rules we are about to test.
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();

    await setDoc(doc(db, "users/uid_admin"), { ruolo: "admin" });
    await setDoc(doc(db, "users/uid_op1"), {
      ruolo: "operatore",
      classiAssegnate: ["classe_1a"],
    });
    await setDoc(doc(db, "users/uid_op2"), {
      ruolo: "operatore",
      classiAssegnate: ["classe_2b"],
    });
    await setDoc(doc(db, "users/uid_mamma"), { ruolo: "genitore" });
    await setDoc(doc(db, "users/uid_estraneo"), { ruolo: "genitore" });

    await setDoc(doc(db, "presenze/2026-08-17_bambino_1"), {
      bambinoId: "bambino_1",
      classeId: "classe_1a",
      data: "2026-08-17",
      stato: "presente",
      genitoriIds: ["uid_mamma"],
    });
  });
});

afterAll(async () => {
  await testEnv.cleanup();
});

describe("presenze", () => {
  it("a parent reads their own child's record", async () => {
    const db = testEnv.authenticatedContext("uid_mamma").firestore();
    await assertSucceeds(getDoc(doc(db, "presenze/2026-08-17_bambino_1")));
  });

  it("another parent cannot read it", async () => {
    const db = testEnv.authenticatedContext("uid_estraneo").firestore();
    await assertFails(getDoc(doc(db, "presenze/2026-08-17_bambino_1")));
  });

  it("an unfiltered list query is rejected even for the right parent", async () => {
    // Rules are not filters: the query itself must prove that every
    // result would pass, so a query with no filter is denied outright.
    const db = testEnv.authenticatedContext("uid_mamma").firestore();
    await assertFails(getDocs(collection(db, "presenze")));
  });

  it("the same parent succeeds with the array-contains filter", async () => {
    const db = testEnv.authenticatedContext("uid_mamma").firestore();
    await assertSucceeds(
      getDocs(
        query(
          collection(db, "presenze"),
          where("genitoriIds", "array-contains", "uid_mamma")
        )
      )
    );
  });

  it("an operator reads records of their own class", async () => {
    const db = testEnv.authenticatedContext("uid_op1").firestore();
    await assertSucceeds(getDoc(doc(db, "presenze/2026-08-17_bambino_1")));
  });

  it("an operator cannot read another class's records", async () => {
    const db = testEnv.authenticatedContext("uid_op2").firestore();
    await assertFails(getDoc(doc(db, "presenze/2026-08-17_bambino_1")));
  });

  it("an anonymous caller reads nothing", async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, "presenze/2026-08-17_bambino_1")));
  });
});

describe("chiusure", () => {
  it("blocks a presence update once the day is closed", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "presenze/2026-08-17_bambino_2"), {
        bambinoId: "bambino_2",
        classeId: "classe_1a",
        data: "2026-08-17",
        stato: "presente",
        genitoriIds: [],
      });
      await setDoc(doc(db, "chiusure/classe_1a_2026-08-17"), {
        classeId: "classe_1a",
        data: "2026-08-17",
      });
    });

    const db = testEnv.authenticatedContext("uid_op1").firestore();
    await assertFails(
      updateDoc(doc(db, "presenze/2026-08-17_bambino_2"), { stato: "uscito" })
    );
  });

  it("chiudiGiornata's own batch still succeeds: exists() sees the pre-batch state", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "presenze/2026-08-18_bambino_2"), {
        bambinoId: "bambino_2",
        classeId: "classe_1a",
        data: "2026-08-18",
        stato: "presente",
        genitoriIds: [],
      });
    });

    const db = testEnv.authenticatedContext("uid_op1").firestore();
    const batch = writeBatch(db);
    batch.update(doc(db, "presenze/2026-08-18_bambino_2"), {
      uscitaNonRegistrata: true,
    });
    batch.set(doc(db, "chiusure/classe_1a_2026-08-18"), {
      classeId: "classe_1a",
      data: "2026-08-18",
    });
    await assertSucceeds(batch.commit());
  });
});

describe("users", () => {
  it("a user cannot escalate their own role", async () => {
    const db = testEnv.authenticatedContext("uid_mamma").firestore();
    await assertFails(setDoc(doc(db, "users/uid_mamma"), { ruolo: "admin" }));
  });
});