# Avanzamento

## Milestone

- [x] **M1 – Fondamenta**: scaffolding (Vite + React 18 + TS strict, Tailwind, ESLint, Prettier), hash router, Dexie versionato, seed idempotente, layout con navigazione in basso, script npm, test seed e vincoli di posizione, primo e2e.
- [x] **M2 – Mappa dell'armadio**: sezione laterale dei vani (anta a sinistra, parete a destra), tessere colorate con etichetta e badge di frequenza, spostamento con drag & drop o "Sposta" + tap, scambio con conferma, `MoveLog`, avvisi ergonomici, area "Fuori dall'armadio", evidenziazione con `?evidenzia=<id>`.
- [x] **M3 – Dettaglio box e aggiornamento rapido**: foto grande con "Scatta/Aggiorna foto" (fotocamera, compressione JPEG 1280 px q 0.7), +/− a un tap, aggiunta rapida "nome ×N" (anche `#tag`), posizione in chiaro, ultimo aggiornamento e "da verificare" (giorni configurabili), pulsante "Verificata", modifica box e capi, creazione ed eliminazione box.
- [x] **M4 – Ricerca**: ricerca istantanea su capi, tag, nomi ed etichette box e note; insensibile a maiuscole e accenti; tollera un errore di battitura (anche inversione di due lettere) nelle parole di almeno 5 lettere; ogni risultato mostra capo, box, posizione e box da spostare; tap → mappa con la box evidenziata, "Apri" → dettaglio; ordinamento per qualità della corrispondenza e poi per accessibilità.
- [x] **M5 – Scansione QR**: fotocamera posteriore con mirino e torcia (se supportata), apertura immediata della box, errori in italiano (permesso negato con istruzioni per iPhone/Android, nessuna fotocamera, fotocamera occupata, HTTPS mancante), QR sconosciuto, inserimento manuale di ID o etichetta. Il link del QR (`<origin>/#/box/<id>`) funziona anche dalla fotocamera nativa.
- [x] **M6 – Etichette stampabili**: pagina `#/stampa` (link da Box), scelta delle box (tutte/nessuna), anteprima su A4 in scala, etichette 9 × 6 cm (8 per foglio) con QR da 3,6 cm, etichetta grande, nome, codice e banda colorata; CSS di stampa con `@page` A4, margini 10 mm, linee di taglio tratteggiate, interfaccia nascosta; indirizzo dei QR configurabile con avviso se è `localhost`.
- [x] **M7 – Rotazione stagionale**: mesi di inverno ed estate configurabili (default nov–mar, mag–set; un mese non può stare in entrambe); motore `suggestRotations` come funzione pura; banner in home "Inverno: porta «Uscita invernale» più avanti" con "Applica" (conferma + scambio) e "Non ora".
- [x] **M8 – Backup, impostazioni, PWA**: esporta/importa JSON con foto in base64, validazione con errori in italiano e anteprima dei conteggi, modalità "sostituisci" (con conferma) o "unisci"; pagina Vani (aggiungi, modifica misure e posizioni, riordina, elimina bloccata se il vano contiene box, riduzione posizioni → box in eccesso fuori dall'armadio); PWA con manifest, icone PNG generate da SVG (64/192/512, maskable, apple-touch), offline completo (precache Workbox), sezione "Installa l'app" (prompt nativo o istruzioni per iPhone); pagina Statistiche (capi per box, box da verificare, box più spostate, avvisi ergonomici attivi).
- [x] **M9 – Qualità e test end-to-end**: i 6 flussi richiesti girano con viewport iPhone e Android; controlli automatici di accessibilità (axe, WCAG 2.1 AA) su tutte le pagine e sugli stati interattivi; verifica automatica dei target touch ≥ 44 px; testo leggibile calcolato sul colore della box; Lighthouse ≥ 92 in tutte le categorie.
- [x] **M10 – Documentazione**: `README.md` in italiano (avvio, telefono in HTTPS e certificato, installazione, flusso consigliato, backup, limiti noti), `docs/ARCHITECTURE.md` (moduli, modello dati, schema, flussi, test), `DECISIONS.md` completo. Aggiunto `npm run preview:https` per usare la build offline dal telefono.

## Miglioramenti extra

- [x] Modalità "Prepara borsa" (`#/borsa`, link dalla mappa e "Come prenderla" dal dettaglio box): scegli uno o più kit, l'app elenca per vano cosa togliere, cosa aprire e cosa rimettere, partendo dal vano più facile, con il totale di box da spostare. Funzione pura `planBag` testata.
- [x] Dettatura vocale: pulsante microfono accanto ad "Aggiungi un capo" (Web Speech API, `it-IT`), visibile solo se il browser la supporta. Il testo dettato viene normalizzato ("tre maglie" → `3 maglie`, "maglie per tre" → `maglie ×3`) e aggiunto subito; microfono negato o silenzio mostrano un messaggio. Test unitari con API simulata ed e2e (`e2e/voice.spec.ts`).
- [x] Annulla l'ultima azione: dopo uno spostamento (anche da suggerimento di stagione), un cambio di quantità o l'eliminazione di un capo compare per 6 secondi un toast con «Annulla». Più tocchi su `+`/`−` dello stesso capo si annullano insieme. Se nel frattempo i dati sono cambiati (box spostata di nuovo, posizione occupata, box eliminata) l'app lo spiega invece di annullare. `undoMove`/`restoreItem` testate, toast con test di componente, e2e e axe.
- [x] Tema scuro automatico: segue l'impostazione del sistema (`prefers-color-scheme`). In `index.css` le scale di colore usate per superfici e testi vengono rispecchiate; link, pulsante di pericolo e toast hanno token semantici. In stampa le etichette restano nero su bianco. Verificato con axe su tutte le pagine e sugli stati interattivi in modalità scura (`e2e/dark.spec.ts`).
- [x] Più armadi: pagina «Armadi» (Impostazioni → Gestisci gli armadi) per crearli, rinominarli ed eliminarli (solo se senza box; l'ultimo resta). Con due o più armadi compare in alto il selettore «Armadio»: mappa, vani, ergonomia e suggerimenti di stagione riguardano l'armadio scelto; ricerca, elenco box, dettaglio e «Prepara borsa» riportano il nome dell'armadio nella posizione. Le box «fuori» sono in comune. «Vedi sulla mappa» passa da solo all'armadio della box. Nessuna migrazione: lo schema prevedeva già gli armadi. Funzioni pure in `lib/wardrobes.ts`, azioni in `db/wardrobes.ts`, test unitari, di componente ed e2e.

## Uso da smartphone (Cloudflare Pages)

- [x] **M1 – URL pubblico stabile per i QR**: variabile di build `VITE_PUBLIC_URL` (default `https://armadio-smart.pages.dev/`) e campo «Indirizzo pubblico per le etichette» in Impostazioni (salvato nel DB, ha la precedenza). Etichette e nuovo «QR della box» nel dettaglio usano sempre l'indirizzo pubblico, mai l'origin corrente. La pagina di stampa avvisa «Le etichette puntano a …» se l'app è aperta da `localhost` o da un IP privato. Lo scanner ricava l'ID da `#/box/<id>` con qualunque origin, porta o percorso (anche `/box/<id>` e codifiche rotte). 30 nuovi test unitari.
- [x] **M2 – Deploy-ready per Cloudflare Pages**: `base: '/'` (hash router, nessuna regola di riscrittura), `.nvmrc` 22 ed `engines`, `public/_headers` (no-cache per `sw.js`, `registerSW.js`, `manifest.webmanifest`, `index.html`; asset con hash in cache per un anno, `immutable`), `.env.example`, `docs/DEPLOY.md` con i passi esatti. Test che controllano `_headers`, `.nvmrc` ed `engines`; e2e sulla build servita alla radice.
- [x] **M3 – PWA solida su iPhone e Android**: manifest con `id`, `start_url` e `scope` `/`, `display: standalone`, colori, icone 192/512 + maskable, `apple-touch-icon` 180 e meta `apple-mobile-web-app-*`; scorciatoie «Scansiona» (`#/scan`) e «Cerca» (`#/search`), alias delle route italiane. `navigator.storage.persist()` all'avvio e dopo l'installazione, stato in Impostazioni («Archiviazione persistente: sì/no», o «non disponibile») con «Richiedi di nuovo». Banner di installazione: istruzioni su iPhone («così i dati non vengono cancellati»), `beforeinstallprompt` su Android, «Non ora» per 14 giorni. Service worker in modalità `prompt` con avviso «Nuova versione disponibile → Aggiorna» e controllo ogni ora. Test unitari, di componente ed e2e.
- [x] **M4 – Backup e migrazione facili da telefono**: «Esporta backup» su telefono apre il foglio di condivisione (`navigator.share({ files })`: iCloud Drive, Google Drive, WhatsApp, email), altrimenti scarica il file; chiudere il foglio non conta come backup. Nome `armadio-backup-AAAA-MM-GG.json`. «Ultimo backup» in Impostazioni; promemoria discreto con «Fai backup ora» dopo 20 modifiche o 30 giorni (rimandabile di 3 giorni). Pagina «Trasferisci i dati» (`#/trasferisci`) con i 3 passi e import già in «Sostituisci». Import di file senza estensione o tipo corretto (su iPhone il selettore accetta qualunque file; il contenuto è validato; BOM ignorato). e2e export → import su viewport mobile con foto.
- [x] **M5 – Rifinitura dell'uso con una mano**: target touch ≥ 48 px ovunque (verificato su ogni pagina), barra in basso e contenuti che rispettano le safe area; la barra si nasconde quando è aperta la tastiera virtuale e la ricerca resta fissa in alto (`interactive-widget=resizes-content` per Android); Scansiona parte subito con la fotocamera se il permesso c'è e spiega subito un permesso negato senza richiederlo; vibrazione breve dopo una lettura riuscita; pull-to-refresh disattivato su mappa e scanner. e2e su iPhone SE (320 px), iPhone 13 e Pixel 7: nessun overflow orizzontale in 12 pagine e negli stati interattivi. Corretto un bug trovato dai test: l'anteprima di stampa non si rimpiccioliva sui telefoni (larga 718 px).

### Definizione di finito (uso da smartphone)

- [x] M1–M5 completate
- [x] lint, test (321), test:e2e (185 superati + 1 saltato di proposito: il banner iOS su Android; iPhone 13 + Pixel 7 + iPhone SE) e build verdi
- [x] `docs/DEPLOY.md` e `README.md` aggiornati (prima l'uso da telefono via Cloudflare, poi quello locale)
- [x] Un commit per milestone, push su `main`

## Configurazione reale dell'armadio

- [x] **M1 – Modello dati e migrazione**: i vani hanno `code`, `available`, `pocket`, `rows` × `cols` e `boxModel` (S/L); `slots` resta come campo calcolato. Le box hanno `model` e `slot: { row, col }` al posto di `slotIndex`. Lo schema Dexie passa alla versione 2 con una migrazione, senza reset. Prima di convertire, la migrazione salva una copia completa dei dati v1 (foto comprese) nella nuova tabella `backups`. Poi crea tutti i 12 elementi del modulo reale (anche quelli non disponibili) e abbina le box per nome, senza maiuscole né accenti:
  - le box rinominate tengono ID, foto e capi;
  - «felpe lavoro» e «felpe per uscire» passano a box nuove;
  - i jeans vengono divisi a metà;
  - le box che non corrispondono a nessuna regola vanno «Fuori dall'armadio».

  Le etichette prendono il formato `D1·0` / `G·1B`; ogni spostamento è registrato. Al primo avvio compare la schermata «Armadio aggiornato» (box spostate, create, messe fuori, etichette da ristampare). In Impostazioni ci sono «Esporta backup pre-aggiornamento» e «Ripristina backup pre-aggiornamento», più «Applica di nuovo l'aggiornamento» dopo un ripristino. Un database vuoto riceve direttamente i nuovi dati di esempio. Test:
  - migrazione su un vero database v1: dati di esempio intatti, box rinominate, capi/foto/box dell'utente con un secondo armadio, database vuoto, seconda esecuzione, riapertura, ripristino;
  - pianificatore puro;
  - schermata e sezione Impostazioni;
  - e2e su IndexedDB v1 creato a mano.

- [x] **M2 – Mappa reale**: vista frontale in proporzione 148 × 260 cm, generata dai dati (`lib/frontView.ts`): G e colonna A in alto, B, cassettiera C e D in basso, zoccolo e bastone. I vani non disponibili sono grigi e non si toccano. Ogni vano disponibile mostra la sua mini-griglia vista dall'alto, con i colori delle box; toccandolo si scorre al dettaglio. Zoom con − / + dentro un riquadro scorrevole, senza overflow sull'iPhone SE. Nel dettaglio la fila davanti sta in basso; le tessere hanno il badge S/L. Una posizione libera ha «Assegna», che elenca solo le box compatibili, prima quelle fuori. Durante lo spostamento i vani incompatibili mostrano «Non entra» e il messaggio chiaro («Questa box è grande: entra solo in A2 e D2.»). Scambio, annulla e «Fuori» invariati.
- [x] **M3 – Ergonomia dall'altezza da terra**: in Impostazioni «La tua altezza (cm)» (predefinita 173, tra 100 e 230). La funzione pura `comfortZone` assegna le zone verde (0,5–0,75 H), gialla (0,25–0,5 e 0,75–1 H) e rossa; per ogni vano conta l'altezza a metà (D1 verde, A3 gialla, A2 rossa). Avvisi nuovi: box quotidiana non davanti, box quotidiana in zona rossa, box rara o fuori stagione nel posto migliore mentre una box più usata e compatibile (S/L) sta peggio. La rotazione ordina i bersagli per zona e scambia solo S↔S e L↔L; la ricerca ordina per box da spostare e poi per zona. Ricerca e dettaglio mostrano la frase completa («Vano A3 · 128–169 cm da terra · zona gialla · centro · 1 box da spostare»).
- [x] **M4 – Etichette**: ogni etichetta ha il codice (`D1·0`), il nome, il QR (`<VITE_PUBLIC_URL>/#/box/<id>`, invariato) e il badge S/L. Il codice si rimpicciolisce con la lunghezza, così entra sempre accanto al QR. In Stampa c'è il filtro «Solo etichette cambiate dopo l'aggiornamento», attivo da `/stampa?cambiate=1` (il link della schermata «Armadio aggiornato»), che mostra solo le box rietichettate dalla migrazione.
- [x] **M5 – Vista 3D (facoltativa)**: pagina `#/3d` («Vista 3D» dalla vista frontale), caricata solo quando si apre (three.js in un chunk separato, la home non cresce). La geometria arriva dai dati (`lib/scene3d.ts`, pura e testata): pannelli da 2 cm, zoccolo, bastone, cassettiera, box S/L con etichetta sul fronte. Rotazione e zoom con OrbitControls; ante che si aprono e si chiudono; interruttori per tasche (arancio trasparente), zone di comodità e persona della tua altezza. Un tocco su una box apre il suo dettaglio, ma non attraverso le ante chiuse. Sotto la vista c'è l'elenco accessibile delle box; senza WebGL resta solo l'elenco, con una spiegazione. e2e del tocco su iPhone e Android.

## Inventario dei capi, prelievi e depositi

- [x] **M1 – Modello e migrazione**: nuove tabelle `garments` (un record per capo: tipo, colore, colore 2, vestibilità, marca, taglia, tag, note, foto, box di casa, posizione, «da completare») e `garmentMoves`. Cataloghi modificabili (26 tipi in 7 gruppi con icona Tabler, 20 colori con campione, vestibilità) salvati in `meta`, con i predefiniti finché non si cambiano. Schema Dexie 3: prima il backup automatico `pre-v3` in `backups` (foto comprese), poi ogni vecchio capo «nome ×N» diventa N capi singoli. Il tipo si ricava dal nome con una mappa di parole chiave testata («maglie lavoro» → T-shirt #lavoro, «felpe per uscire» → Felpa #uscita, «jeans» → Jeans); i nomi non riconosciuti vanno in «Altro» con il nome nelle note. Prima di eliminare `items` la migrazione riconta i capi box per box: se non tornano si ferma, non cambia nulla e l'app mostra una schermata d'errore con «Riprova». ID delle box invariati (i QR stampati funzionano). Il dettaglio box mostra i capi raggruppati «×N» con +/− e «Annulla» per tutta la raffica; l'aggiunta rapida legge tipo, colore, vestibilità e marca («5 t-shirt nere regular Nike»). Ricerca, conteggi, statistiche, backup (formato 3: capi, movimenti, cataloghi e foto dei capi; i formati 1 e 2 si importano ancora) e ripristino dei backup automatici lavorano sui capi. In Impostazioni «Esporta/Ripristina backup pre-inventario». Test: dati di esempio, quantità 0 e alte, nomi non riconosciuti, seconda esecuzione idempotente, conti che non tornano (migrazione annullata, dati v2 intatti), ripristino; e2e da un database v2 reale.

- [x] **M2 – Inventario**: nuova scheda «Capi» nella barra in basso (Mappa ed Elenco box unite sotto «Armadio»). Riga di riepilogo («96 capi · 95 nelle box · 1 fuori…»), ricerca a parole («felpa nera oversize»), chip combinabili con conteggi dal vivo (posizione, da completare, tipo, colore, vestibilità, marca, box) salvati nell'URL, elenco raggruppato per tipo con icona, campione di colore, posizione («A3 · centro», «Fuori da 2 giorni», «Da lavare») e «×N». Scheda del capo: foto, attributi a chip modificabili (per tutti gli uguali o solo per questo), box di casa, posizione, storico, azioni Preleva / Deposita / Da lavare / Elimina (con conferma) e «Annulla». Test unitari (filtri, conteggi, movimenti, annullamento) e di componente, e2e su iPhone e Android, nessun overflow su iPhone SE, axe in tema chiaro e scuro.

- [x] **M3 – Inserimento veloce**: «Aggiungi capi» (anche dalla pagina della box, «Aggiungi con le icone») con griglia di icone per il tipo, campioni di colore, 3 chip di vestibilità, marca con suggerimenti, «Quanti uguali?» 1–20 e box di casa preselezionata; «Salva e aggiungi un altro simile» tiene tipo, marca e box. «Completa (N)» apre il completamento guidato a schermo intero: avanzamento «12 di 87», «Questi N sono uguali», «Avanti» o scorrimento a sinistra. «Importa CSV»: modello scaricabile (`tipo, colore, colore2, vestibilita, marca, taglia, tag, box, quantita, note`), file o testo incollato, anteprima riga per riga, errori chiari sulla riga giusta («Riga 3: colore «verdone» sconosciuto»), conferma e «Annulla». Confronto senza maiuscole e accenti, con sinonimi. Test unitari del CSV, test di componente delle tre pagine, e2e dei tre flussi.

- [x] **M4 – Preleva e deposita**: pulsanti grandi «Preleva» e «Deposita» nella pagina della box. Preleva: selezione multipla (un tocco = un capo in più, pressione lunga o «Tutti» = tutto il gruppo), «Conferma» → fuori, toast «2 capi prelevati · Annulla». Deposita: prima i capi di questa box che sono fuori (pronti da riporre in testa), poi gli altri, con ricerca; avviso «Di solito sta in Calcio (A3 · centro)» con «Deposita qui comunque» e «Rendila la sua box». Bucato: «Da lavare» con un tocco, «Ho fatto il bucato» → pronti da riporre. Card «Fuori adesso» nella pagina iniziale con «Rimetti a posto» e riepilogo per box («D1·1: 2 capi, A3·1: 1 capo»). Ogni azione scrive un movimento, «Annulla» ripristina lo stato esatto, breve vibrazione. e2e dalla scansione reale del QR.

- [x] **M5 – Storico e statistiche**: storico per capo (scheda) e per box («Ultimi 30 giorni: 2 prelievi» e ultimi movimenti). Statistiche: capi più usati, mai prelevati negli ultimi 6 mesi, distribuzione per tipo, colore e marca a barre HTML, box più aperte incrociate con le zone di comodità («Valuta di spostarla in un posto più comodo»). La ricerca globale trova anche i capi fuori («È fuori da 2 giorni · di solito in D1·1 Jeans 1»). Sezione README «Inventario e prelievi».

### Definizione di fatto (inventario)

- [x] M1–M5 completate, un commit per milestone
- [x] Migrazione testata: conteggi identici box per box, ID delle box invariati, backup `pre-v3` creato; annullata se i conti non tornano
- [x] e2e: QR → Preleva 2 → Annulla → Preleva → «Fuori adesso» mostra 2 → «Rimetti a posto»; deposito in un'altra box → avviso → «Deposita qui comunque»; aggiunta rapida «5 × T-shirt nera regular Nike» → «×5»; completamento guidato di 3 capi; import CSV con errore sulla riga giusta → correzione → importati; ricerca «felpa nera oversize»
- [x] lint, test, test:e2e (iPhone 13, Pixel 7, iPhone SE per il layout) e build verdi; nessun overflow su iPhone SE, axe senza violazioni in tema chiaro e scuro anche sulle pagine nuove
- [x] README: sezione «Inventario e prelievi»

## Checklist finale

- [x] M1–M10 completate, più i 5 miglioramenti extra
- [x] lint, test (249), test:e2e (120: 60 flussi × iPhone + Android) e build senza errori
- [x] Copertura logica pura ≥ 80%: `src/lib` 99,3% istruzioni, 95,6% rami, 99,6% righe
- [x] Nessun `any` implicito (TypeScript `strict` + `noUncheckedIndexedAccess`, nessun `any` esplicito); nessun TODO nel codice
- [x] Interfaccia interamente in italiano (codice, nomi e commenti in inglese)
- [x] Un commit per milestone e uno per ogni miglioramento extra
- [x] Riepilogo finale (sotto)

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

### M8

- 188 test unitari/componente, 30 e2e (backup export → import "sostituisci" con confronto completo del database, manifest/icone, offline dopo la prima visita): verdi.
- Il test offline ha trovato un bug reale: il manifest compariva due volte nella precache e il service worker falliva l'installazione senza errori visibili. Corretto.

### M9

- Flussi e2e richiesti (ognuno su iPhone e Android):
  1. primo avvio → seed → mappa con 9 box: `e2e/smoke.spec.ts`;
  2. ricerca "jeans" → "Vano basso → centro, 1 box da spostare": `e2e/search.spec.ts`;
  3. sposta "Neve" su "Palestra" → scambio → mappa aggiornata: `e2e/map.spec.ts`;
  4. "+1" su un capo → persiste dopo un reload: `e2e/box.spec.ts`;
  5. export e import "sostituisci" → dati identici (confronto completo di IndexedDB, foto incluse): `e2e/backup.spec.ts`;
  6. pagina stampa → 9 QR: `e2e/print.spec.ts`.
- Accessibilità: `e2e/a11y.spec.ts` (axe su 9 pagine + mappa in spostamento, dialogo, moduli; target touch su 9 pagine): nessuna violazione.
- Liste virtualizzate: non necessarie (decine di elementi, non migliaia).
- Totale: 190 test unitari/componente, 70 e2e, copertura `src/lib` 99,5% righe / 96,8% rami.

#### Punteggi Lighthouse 13.7 (mobile, build di produzione, `vite preview`)

| Pagina              | Performance | Accessibilità | Best practices | SEO |
| ------------------- | ----------- | ------------- | -------------- | --- |
| `/` (mappa)         | 100         | 100           | 100            | 100 |
| `/#/box/JE5H`       | 99          | 100           | 100            | 100 |
| `/#/cerca?q=maglie` | 99          | 100           | 100            | 100 |
| `/#/scansiona`      | 92          | 100           | 100            | 100 |
| `/#/impostazioni`   | 100         | 100           | 100            | 100 |
| `/#/stampa`         | 99          | 100           | 100            | 100 |
| `/#/statistiche`    | 99          | 100           | 100            | 100 |

**PWA:** dalla versione 12 Lighthouse non ha più la categoria PWA. L'installabilità è verificata in `e2e/pwa.spec.ts`:

- Chrome non segnala errori di installabilità (`Page.getInstallabilityErrors` vuoto);
- il manifest e le icone 192/512 sono validi;
- l'app funziona offline dopo la prima visita.

## Riepilogo finale

### Cosa è stato fatto

Armadio Smart è una PWA installabile, interamente offline, che inventaria il contenuto delle box
dell'armadio e dice in un attimo dove si trova una cosa e quante box vanno spostate per prenderla.

- **Mappa** del vano a tunnel (davanti → fondo) con spostamenti e scambi via drag & drop o tocco,
  avvisi ergonomici e suggerimenti di stagione.
- **Box**: foto del contenuto, capi con quantità a un tocco, aggiunta rapida «maglie ×3» o a voce,
  stato «da verificare».
- **Ricerca** istantanea che tollera accenti, maiuscole e un errore di battitura.
- **QR**: etichette A4 stampabili 9 × 6 cm; la scansione apre la box, anche dalla fotocamera nativa.
- **Backup** JSON (foto incluse) con unione o sostituzione; gestione di vani e armadi;
  statistiche.
- **Extra**:
  - «Prepara borsa»;
  - dettatura vocale;
  - annulla l'ultima azione;
  - tema scuro automatico;
  - più armadi.

### Decisioni principali (dettagli in `DECISIONS.md`)

- Nessun backend: IndexedDB tramite Dexie, schema versionato. Si esce dal dispositivo solo con il
  backup.
- Hash router: il QR contiene `<indirizzo>/#/box/<id>`, con un ID corto e fisso. Funziona con
  qualunque hosting statico e offline.
- Tutta la logica di dominio in `src/lib` come funzioni pure (posizioni, ergonomia, ricerca,
  rotazione, borsa, backup, armadi), testate al 99%.
- Spostamenti atomici con scambio confermato e storico (`MoveLog`). `updatedAt` misura solo le
  verifiche del contenuto.
- Accessibilità verificata automaticamente:
  - axe su ogni pagina, sia in tema chiaro sia in scuro;
  - target touch ≥ 44 px.

### Limiti noti

- Niente sincronizzazione tra dispositivi.
- Safari può cancellare i dati dei siti poco usati: va fatto un backup periodico.
- Il certificato HTTPS locale va accettato su ogni telefono. Se l'IP del computer cambia, i QR
  stampati puntano al vecchio indirizzo; la pagina Scansiona però li riconosce comunque.
- Gli e2e «iPhone» emulano l'iPhone su Chromium: Safari reale, dettatura e fotocamera vanno
  provati a mano.
- La dettatura dipende dal browser: su Chrome per Android usa un servizio di riconoscimento del
  sistema, che può richiedere la rete. Dove manca, il pulsante non compare.
- Si annulla solo l'ultima azione, per 6 secondi.
- Con più armadi, la zona «fuori» è in comune: per cambiare armadio a una box si passa da lì.

### Prossimi passi consigliati

1. Provare l'app su un iPhone e un Android reali: installazione, fotocamera, dettatura, stampa.
2. Adattare i dati di esempio al proprio armadio (misure in «Vani», nomi in «Box»), poi stampare
   le etichette.
3. Se serve usarla da più dispositivi, valutare una sincronizzazione. Va però detto che
   richiederebbe un servizio esterno, escluso da questo progetto.
4. Pubblicarla su un hosting statico HTTPS (non fatto, come richiesto) per avere QR con un
   indirizzo stabile.
5. Design definitivo: i colori sono centralizzati in `index.css` (`@theme` e tema scuro).
