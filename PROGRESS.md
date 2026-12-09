# Avanzamento

## Milestone

- [x] **M1 – Fondamenta**: scaffolding (Vite + React 18 + TS strict, Tailwind, ESLint, Prettier), hash router, Dexie versionato, seed idempotente, layout con navigazione in basso, script npm, test seed e vincoli di posizione, primo e2e.
- [x] **M2 – Mappa dell'armadio**: sezione laterale dei vani (anta a sinistra, parete a destra), tessere colorate con etichetta e badge di frequenza, spostamento con drag & drop o "Sposta" + tap, scambio con conferma, `MoveLog`, avvisi ergonomici, area "Fuori dall'armadio", evidenziazione con `?evidenzia=<id>`.
- [x] **M3 – Dettaglio box e aggiornamento rapido**: foto grande con "Scatta/Aggiorna foto" (fotocamera, compressione JPEG 1280 px q 0.7), +/− a un tap, aggiunta rapida "nome ×N" (anche `#tag`), posizione in chiaro, ultimo aggiornamento e "da verificare" (giorni configurabili), pulsante "Verificata", modifica box e capi, creazione ed eliminazione box.
- [x] **M4 – Ricerca**: ricerca istantanea su capi, tag, nomi ed etichette box e note; insensibile a maiuscole e accenti; tollera un errore di battitura (anche inversione di due lettere) nelle parole di almeno 5 lettere; ogni risultato mostra capo, box, posizione e box da spostare; tap → mappa con la box evidenziata, "Apri" → dettaglio; ordinamento per qualità della corrispondenza e poi per accessibilità.
- [x] **M5 – Scansione QR**: fotocamera posteriore con mirino e torcia (se supportata), apertura immediata della box, errori in italiano (permesso negato con istruzioni per iPhone/Android, nessuna fotocamera, fotocamera occupata, HTTPS mancante), QR sconosciuto, inserimento manuale di ID o etichetta. Il link del QR (`<origin>/#/box/<id>`) funziona anche dalla fotocamera nativa.
- [x] **M6 – Etichette stampabili**: pagina `#/stampa` (link da Box), scelta delle box (tutte/nessuna), anteprima su A4 in scala, etichette 9 × 6 cm (8 per foglio) con QR da 3,6 cm, etichetta grande, nome, codice e banda colorata; CSS di stampa con `@page` A4, margini 10 mm, linee di taglio tratteggiate, interfaccia nascosta; indirizzo dei QR configurabile con avviso se è `localhost`.
- [x] **M7 – Rotazione stagionale**: mesi di inverno ed estate configurabili (default nov–mar, mag–set; un mese non può stare in entrambe); motore `suggestRotations` come funzione pura; banner in home "Inverno: porta «Uscita invernale» più avanti" con "Applica" (conferma + scambio) e "Non ora".
- [ ] M8 – Backup, impostazioni, PWA
- [ ] M9 – Qualità e test end-to-end
- [ ] M10 – Documentazione

## Miglioramenti extra

- [ ] Modalità "Prepara borsa"
- [ ] Dettatura vocale
- [ ] Undo con toast "Annulla"
- [ ] Tema scuro automatico
- [ ] Più armadi

## Checklist finale

- [ ] M1–M10 completate
- [ ] lint, test, test:e2e e build senza errori
- [ ] Copertura logica pura ≥ 80%
- [ ] Nessun `any` implicito; nessun TODO non tracciato
- [ ] Interfaccia interamente in italiano
- [ ] Commit per ogni milestone
- [ ] Riepilogo finale

## Note per milestone

### M1

- `npm run lint`, `npm test` (31 test), `npm run test:e2e` (4 test, iPhone + Android) e `npm run build`: tutti verdi.
- Copertura `src/lib`: 99% righe.
- Le pagine Cerca e Scansiona sono segnaposto (arrivano in M4 e M5); la mappa è un elenco provvisorio (schema completo in M2).

### M2

- 49 test unitari/componente (spostamento, scambio, annullamento, drag & drop, avvisi) e 6 e2e: verdi.

### M3

- 95 test unitari/componente e 10 e2e (incluso "+1 persiste dopo reload" e foto salvata come JPEG): verdi.

### M4

- 24 test sulla ricerca (21 casi di `search` + helper), 122 test in totale, 12 e2e: verdi.

### M5

- 132 test unitari/componente, 16 e2e: verdi. L'e2e della scansione usa una fotocamera finta di Chromium che trasmette un video con un QR reale: la decodifica è provata davvero.

### M6

- 140 test unitari/componente, 20 e2e (inclusa la misura reale 90 × 60 mm in modalità stampa e la generazione del PDF): verdi.

### M7

- 18 test sul motore di rotazione (15 scenari + stagioni + mesi), 161 test in totale, 24 e2e (con orologio fissato a dicembre e luglio): verdi.
