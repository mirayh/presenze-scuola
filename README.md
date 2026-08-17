# Gestione Presenze — pre-scuola e post-scuola

Piattaforma web per digitalizzare l'appello di pre-scuola e post-scuola:
gli operatori registrano ogni giorno l'ingresso e l'uscita dei bambini, i
genitori vedono in tempo reale se e quando il proprio figlio è stato
preso in carico.

## Stack

- **Next.js (App Router)** — un solo progetto per le tre sezioni
  (admin/operatore/genitore), routing basato su cartelle, componenti
  client (`"use client"`) perché tutta l'interazione è lato utente su
  dati letti/scritti direttamente da Firestore.
- **Firebase Authentication** — email/password. `lib/auth-context.tsx`
  espone l'utente e il suo profilo (ruolo) via React Context.
- **Cloud Firestore** — database dei dati applicativi. Scelto rispetto
  a Realtime Database per le query strutturate (filtri composti,
  `array-contains`) necessarie a segregare i dati per ruolo.

## Ruoli e permessi

Tre ruoli, salvati su `users/{uid}.ruolo`: `admin`, `operatore`,
`genitore`. Ogni sezione (`app/admin`, `app/operatore`, `app/genitore`)
ha un `layout.tsx` che reindirizza chi non ha il ruolo giusto — è però
**solo una comodità lato UI**. L'unica applicazione dei permessi che
conta davvero è `firestore.rules`: ogni lettura e scrittura è verificata
lì, a prescindere da cosa mostri l'interfaccia.

| Ruolo | Può |
|---|---|
| **admin** | Creare scuole, classi, bambini, utenti; assegnare operatori alle classi; correggere presenze e riaprire una giornata chiusa (`app/admin/presenze`) |
| **operatore** | Fare l'appello solo delle classi a cui è assegnato (`classiAssegnate` sul suo profilo); registrare ingresso/uscita; chiudere la giornata |
| **genitore** | Vedere solo le presenze dei propri figli (via `bambini.genitoriIds`), oggi e nei giorni precedenti |

Le query lato client sono scritte per *dimostrare* alle regole che il
risultato è ammesso — es. `where("genitoriIds", "array-contains", uid)`
— una query senza quel filtro viene rifiutata da Firestore anche se il
chiamante avrebbe diritto a un sottoinsieme dei risultati (le regole non
filtrano, verificano che l'intera query sia già ristretta).

## Modello dati

```
scuole/{id}          nome, indirizzo
classi/{id}           scuolaId, nome, annoScolastico, operatoriIds[]
bambini/{id}           scuolaId, classeId, nome, cognome, dataNascita, genitoriIds[]
users/{uid}            ruolo, nome, cognome, email, scuolaId?, classiAssegnate?
presenze/{data_bambinoId}   stato, oraIngresso, oraUscita, genitoriIds[], ...
chiusure/{classeId_data}    bambiniAggiunti, usciteNonRegistrate, ...
```

Due scelte non ovvie:

- **`genitoriIds` è duplicato su ogni `presenze`**, non solo su
  `bambini`. È un indice di accesso: la regola di lettura di `presenze`
  fa `request.auth.uid in resource.data.genitoriIds` senza dover
  risalire al documento `bambini`. Quando i genitori di un bambino
  cambiano, `aggiornaGenitori` (`lib/data/bambini.ts`) aggiorna in batch
  sia `bambini` sia **tutte** le sue `presenze` passate, altrimenti un
  nuovo genitore non vedrebbe lo storico e uno rimosso lo vedrebbe
  ancora.
- **Il sistema non inventa mai un orario da solo.** Ogni scrittura
  dell'operatore (`registraStato`, `registraUscita`) usa
  `serverTimestamp()` — l'orario è sempre quello reale del check-in/
  check-out. La chiusura giornata non riempie un'uscita mancante con un
  orario stimato — marca il record con `uscitaNonRegistrata: true` e lo
  lascia incompleto piuttosto che inventare un dato. L'unica eccezione è
  volutamente una correzione admin (`correggiPresenza`): lì è l'admin, un
  umano con conoscenza reale dei fatti, ad affermare l'orario esatto —
  per questo accetta un orario passato scelto a mano, cosa che nessun'
  altra scrittura nell'app fa.

## Flusso "chiusura giornata"

`chiudiGiornata` (`lib/data/presenze.ts`) fa in un unico batch:
1. crea `presenze` con `stato: "assente"` per i bambini della classe
   senza alcuna registrazione quel giorno;
2. marca `uscitaNonRegistrata: true` sui bambini ancora `"presente"`;
3. crea il documento `chiusure/{classeId}_{data}`.

Da quel momento `firestore.rules` blocca ulteriori modifiche a quelle
`presenze` da parte dell'operatore (`giornataChiusa()` verifica
l'esistenza del documento `chiusure`). Solo l'admin può riaprire la
giornata (elimina il documento `chiusure`) o correggere un singolo
record, da `app/admin/presenze`.

## Setup

1. Crea un progetto Firebase, abilita **Authentication (Email/Password)**
   e **Cloud Firestore**.
2. Copia `.env.local.example` in `.env.local` e incolla la config web
   del progetto (Project settings → General → Your apps).
3. Scarica una service account key (Project settings → Service
   accounts → Generate new private key) e salvala come
   `serviceAccountKey.json` nella root — serve solo allo script di seed,
   che usa l'Admin SDK per bypassare le regole in fase di creazione dati.
4. `npm install`
5. Installa [Firebase CLI](https://firebase.google.com/docs/cli)
   (`npm i -g firebase-tools`), poi `firebase login` e `firebase use --add`
   per collegare la cartella al progetto creato al passo 1 (il repo non
   include un `.firebaserc`, quindi questo passo è necessario).
6. `firebase deploy --only firestore` — pubblica sia `firestore.rules`
   sia l'indice composito richiesto dalla query del genitore
   (`firestore.indexes.json`).
7. `npm run seed` — crea una scuola, due classi, due operatori, due
   genitori e cinque bambini demo. Stampa le credenziali a fine
   esecuzione (tutte con password `password123`).
8. `npm run dev` e apri `http://localhost:3000`.

## Utenti di test

Creati da `npm run seed`, tutti con password `password123`:

| Ruolo | Email |
|---|---|
| Amministratore | admin@test.it |
| Operatore (Prima A) | operatore1@test.it |
| Operatore (Seconda B) | operatore2@test.it |
| Genitore | genitore1@test.it |
| Genitore | genitore2@test.it |

## Test delle regole

`tests/rules.test.js` verifica la segregazione dei dati (un genitore non
legge i figli di un altro, un operatore non legge un'altra classe, una
query senza filtro viene rifiutata, un utente non può auto-promuoversi
admin, un operatore non può modificare una `presenza` a giornata
chiusa...) contro l'emulatore Firestore:

```bash
npm install -D vitest @firebase/rules-unit-testing
firebase emulators:exec --only firestore "npx vitest run"
```

Richiede **Java 21+** per l'emulatore Firestore.
