# Architettura

App statica (nessun backend): Vite + React 18 + TypeScript strict, React Router con hash router,
Dexie (IndexedDB), Tailwind CSS 4, `vite-plugin-pwa` (Workbox) per offline e installazione.

## Moduli

```
src/
├── main.tsx              avvio: seed (se serve) → render
├── App.tsx, routes.tsx   hash router; le route sono la mappa dell'app
├── index.css             Tailwind, token colore, tema scuro, CSS di stampa delle etichette
├── db/                   persistenza (unico punto che tocca IndexedDB)
│   ├── types.ts          modello dati
│   ├── schema.ts         ArmadioDB (Dexie), schema versionato
│   ├── seed.ts, seedData.ts   dati di esempio idempotenti, ripristino
│   ├── actions.ts        scritture transazionali (sposta, +/−, aggiunta rapida, box, vani)
│   ├── backup.ts         esporta / importa (sostituisci, unisci)
│   ├── settings.ts       impostazioni nella tabella meta
│   ├── wardrobes.ts      armadi: crea/rinomina/elimina, armadio attivo (meta), hook
│   └── hooks.ts          hook di lettura reattiva (useLiveQuery)
├── lib/                  logica pura, senza React né IndexedDB (copertura ≥ 80%)
│   ├── positions.ts      posizioni, vincoli, piano di spostamento/scambio, testi "dove"
│   ├── ergonomics.ts     avvisi ergonomici
│   ├── search.ts, text.ts    ricerca full-text, normalizzazione, distanza di edit
│   ├── parseItem.ts      parser "nome ×N" e #tag
│   ├── rotation.ts       motore dei suggerimenti stagionali
│   ├── backup.ts         formato e validazione del backup, conflitti di unione
│   ├── qr.ts, qrSvg.ts   URL dei QR, lettura dei QR, QR in SVG, impaginazione
│   ├── stats.ts          statistiche
│   ├── bag.ts            piano «Prepara borsa» (cosa togliere, aprire, rimettere)
│   ├── wardrobes.ts      filtri per armadio, nomi dei vani con l'armadio
│   ├── spoken.ts         testo dettato → sintassi dell'aggiunta rapida
│   ├── settings.ts, time.ts, labels.ts, color.ts, id.ts, image.ts, base64.ts
├── pwa/                  piattaforma: installazione, archiviazione persistente, condivisione file,
│                         esportazione del backup
├── config.ts             variabili di build (VITE_PUBLIC_URL)
├── components/           UI condivisa (layout, navigazione, dialoghi, icone, QR,
│                         toast «Annulla», selettore dell'armadio)
├── features/             una cartella per pagina
│   ├── map/              Mappa (home), tessere, drag & drop, banner stagionale
│   ├── search/           Cerca
│   ├── scan/             Scansiona (fotocamera con @zxing/browser, caricata solo qui)
│   ├── boxes/            elenco Box e dettaglio box (foto, capi, modifica, dettatura)
│   ├── print/            Stampa etichette
│   ├── compartments/     gestione Vani
│   ├── stats/            Statistiche
│   ├── bag/              Prepara borsa
│   ├── wardrobes/        gestione Armadi
│   └── settings/         Impostazioni, backup, installazione
└── test/                 setup di Vitest e helper
e2e/                      Playwright (iPhone + Android), fotocamera finta con QR reale
```

Dipendenze tra livelli: `features → components → db → lib`. `lib` non importa nulla dagli altri
livelli (solo i tipi da `db/types.ts`), quindi è testabile come funzioni pure.

## Modello dati

```mermaid
erDiagram
  Wardrobe ||--o{ Compartment : contiene
  Compartment ||--o{ Box : "posizioni 0..slots-1"
  Box ||--o{ Item : contiene
  Box ||--o{ MoveLog : "storico spostamenti"

  Wardrobe { string id string name }
  Compartment {
    string id
    string wardrobeId
    string name
    tuple heightFromFloorCm
    object innerSizeCm
    number openingWidthCm
    number slots
    number order
  }
  Box {
    string id "nel QR, non cambia mai"
    string label "A1, M3…"
    string name
    string compartmentId "null = fuori"
    number slotIndex "0 davanti … slots-1 fondo"
    enum frequency "daily weekly seasonal rare"
    enum season "all winter summer"
    string color
    blob photoBlob
    number photoUpdatedAt
    string notes
    number updatedAt "ultimo controllo del contenuto"
  }
  Item { string id string boxId string name number quantity array tags number updatedAt }
  MoveLog { string id string boxId string from string to number at }
```

Più una tabella `meta` (chiave/valore) per il flag del seed (`seededAt`) e le impostazioni
(`settings`: giorni "da verificare", mesi di inverno ed estate, indirizzo nei QR).

### Schema IndexedDB (Dexie, versione 1)

| Tabella        | Indici                                                |
| -------------- | ----------------------------------------------------- |
| `wardrobes`    | `id`                                                  |
| `compartments` | `id, wardrobeId, order`                               |
| `boxes`        | `id, label, compartmentId, [compartmentId+slotIndex]` |
| `items`        | `id, boxId, name`                                     |
| `moveLogs`     | `id, boxId, at`                                       |
| `meta`         | `key`                                                 |

Migrazioni: non si modifica mai una versione esistente. Si aggiunge
`this.version(N + 1).stores({...}).upgrade(tx => …)` in `src/db/schema.ts`, con un test.

### Regole

- **Posizioni uniche**: `planMove` (pura) restituisce `noop`, `move` o `swap`; `moveBox` lo applica
  in una transazione e registra ogni box spostata nel `MoveLog` (`VALTO:2` → `VALTO:0`, `outside`).
- **QR stabile**: il QR codifica `<base>#/box/<id>`; l'id non cambia mai, quindi spostare una box
  non richiede di ristampare l'etichetta.
- **"Da verificare"**: `updatedAt` cambia solo quando cambia il contenuto (capi, foto, "Verificata"),
  non con gli spostamenti o con la modifica di nome e colore.

## Flussi principali

```mermaid
flowchart LR
  QR[QR sull'etichetta] -->|fotocamera nativa| URL["#/box/ID"]
  QR -->|pagina Scansiona| Scan[zxing] --> parse[parseScannedText] --> URL
  URL --> Detail[Dettaglio box]
  Search[Cerca] --> search["search() in lib"] --> Result[capo · box · dove · box da spostare]
  Result -->|tap| Map["Mappa ?evidenzia=ID"]
  Map -->|Sposta + tap / drag & drop| plan[planMove] -->|swap?| Confirm[Conferma] --> moveBox
  Home[Mappa] --> rot["suggestRotations()"] --> Banner --> Confirm
```

- **Avvio**: `main.tsx` esegue `seedIfNeeded` (in una transazione, idempotente) e poi monta l'app.
- **Lettura reattiva**: le pagine leggono con `useLiveQuery`; ogni scrittura in `db/actions.ts`
  aggiorna da sola tutte le viste aperte.
- **Annulla**: le azioni che si possono annullare passano a `useUndo()` una funzione inversa
  (`undoMove`, `restoreItem`); il toast in `Layout` la esegue solo se i dati non sono cambiati nel frattempo.
- **Più armadi**: l'armadio attivo sta in `meta`; mappa e vani filtrano con `compartmentsOf`/`boxesIn`,
  le altre pagine usano `withWardrobeNames` per scrivere «Armadio · Vano → posizione».
- **Offline**: Workbox precarica tutti i file della build (compreso il modulo dello scanner) e
  serve `index.html` per ogni navigazione; i dati sono già locali.

## Test

| Livello           | Strumento                    | Dove                                                                                                 |
| ----------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------- |
| Logica pura       | Vitest                       | `src/lib/*.test.ts` (copertura ≥ 80%, oggi ~99%)                                                     |
| Database          | Vitest + fake-indexeddb      | `src/db/*.test.ts`                                                                                   |
| Componenti/pagine | Testing Library              | `src/**/*.test.tsx` (app intera con router in memoria)                                               |
| End-to-end        | Playwright, iPhone + Android | `e2e/*.spec.ts`: flussi, stampa (misure reali), scansione con fotocamera finta, backup, offline, axe |
