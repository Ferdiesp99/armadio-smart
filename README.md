# Armadio Smart

App web installabile (PWA) per l'inventario di un armadio a vani "a tunnel" con box in fila.
È configurata sull'armadio reale (148 × 260 cm, 12 vani di cui 6 per le box, box DRÖNA piccole «S»
e grandi «L»), ma i vani si possono cambiare.
Ogni box ha un'etichetta con QR code: inquadrandola vedi subito cosa contiene; cercando un capo
scopri **dove si trova** e **quante box devi spostare** per raggiungerlo.

- Funziona **offline** e si installa sul telefono come un'app.
- Tutti i dati restano **sul dispositivo** (IndexedDB): nessun server, nessun account.
- Interfaccia in italiano, pensata per il telefono: le azioni frequenti richiedono al massimo 2 tocchi.

## Uso da telefono (consigliato)

L'app è un sito statico: una volta pubblicata su **Cloudflare Pages** (gratis) si usa solo dal
telefono, senza computer acceso, all'indirizzo fisso `https://armadio-smart.pages.dev`.

1. **Pubblicala una volta** seguendo [`docs/DEPLOY.md`](docs/DEPLOY.md): colleghi il repository
   GitHub a Cloudflare Pages dal pannello e a ogni `git push` su `main` il sito si aggiorna da solo.
2. **Aprila dal telefono** all'indirizzo del sito (Safari su iPhone, Chrome su Android).
3. **Installala** sulla schermata Home: l'app stessa te lo propone con un banner.
   - **iPhone**: tocca Condividi (il quadrato con la freccia) → «Aggiungi alla schermata Home».
     È importante: Safari cancella i dati dei siti non usati per 7 giorni, ma non quelli delle app
     installate.
   - **Android**: tocca «Installa» nel banner, oppure menu ⋮ → «Installa app».
4. Da quel momento funziona **anche offline**. Quando esce una versione nuova compare «Nuova
   versione disponibile → Aggiorna».
5. **Se avevi già dei dati** sull'indirizzo di rete locale (`https://192.168.x.x:4173`),
   portali sul nuovo indirizzo con **Impostazioni → Trasferisci i dati**: esporta dal vecchio,
   apri il nuovo, importa con «Sostituisci».

Tieni premuta l'icona dell'app per le scorciatoie **Scansiona** e **Cerca**. In Impostazioni trovi
«Archiviazione persistente: sì/no»: con «sì» il browser non cancella i dati quando manca spazio.

### Etichette e QR

I QR contengono sempre l'**indirizzo pubblico** (`https://armadio-smart.pages.dev/#/box/<codice>`),
non quello da cui stai usando l'app: le etichette stampate funzionano per sempre. L'indirizzo si
fissa in fase di build con la variabile `VITE_PUBLIC_URL` e si può cambiare in **Impostazioni →
Etichette → «Indirizzo pubblico per le etichette»**. Se stampi da `localhost` o da un IP di casa,
la pagina di stampa te lo ricorda: «Le etichette puntano a …». La pagina Scansiona riconosce
comunque i QR di qualunque indirizzo, anche quelli stampati in passato.

## Installarla come app

- **Android (Chrome)**: banner «Installa», oppure Impostazioni → sezione «App» → «Installa
  l'app», oppure menu ⋮ → «Installa app».
- **iPhone (Safari)**: tocca Condividi → «Aggiungi alla schermata Home».

Dopo l'installazione l'app si apre a schermo intero e funziona anche senza rete.

## Aggiornamento alla configurazione reale dell'armadio

Chi aveva già l'app con i 3 vani di esempio trova, al primo avvio dopo l'aggiornamento, la schermata
**«Armadio aggiornato»**: elenca le box spostate, quelle create, quelle messe «Fuori dall'armadio» e
le etichette da ristampare. Nulla va perso:

- **Backup automatico**: prima di migrare l'app salva una copia completa (foto comprese) dentro il
  telefono. In **Impostazioni → «Backup pre-aggiornamento»** puoi **ripristinarla** o
  **esportarla** in un file.
- **Le etichette già stampate funzionano**: il QR contiene il codice della box, che non cambia.
  Cambia solo il codice scritto (es. «D1·1»): «Stampa le etichette cambiate» prepara solo quelle.
- **Capi, foto e storico** restano dove sono; le box dei vani che non esistono più vanno nei vani
  reali o «Fuori dall'armadio».

### La mappa

In alto c'è la **vista frontale** in proporzione: G e la colonna A in alto, B, la cassettiera C e
D in basso, lo zoccolo. I vani grigi non sono disponibili. Ogni vano disponibile mostra le sue box
viste dall'alto (in basso quella davanti, vicino all'anta); toccalo per scendere al dettaglio. Usa
**−/+** per ingrandire. Nel dettaglio ogni box ha il badge **S** o **L**; una posizione libera ha
**«Assegna»**. Una box grande non entra in un vano per box piccole (e viceversa): l'app lo dice,
per esempio «Questa box è grande: entra solo in A2 e D2.».

**Vista 3D**: dalla vista frontale tocca «Vista 3D». Ruoti l'armadio con un dito e fai lo zoom con
due; puoi aprire e chiudere le ante, mostrare le tasche, le zone di comodità e una persona della tua
altezza. Tocca una box per aprirla. Serve WebGL (c'è su tutti i telefoni recenti); senza, la
pagina mostra solo l'elenco delle box.

### Comodità

In **Impostazioni → Comodità** scrivi la tua altezza (predefinita 173 cm). Le zone sono **verde**
tra metà e tre quarti della tua altezza, **gialla** più in basso o fino alla testa, **rossa** sopra
la testa o vicino a terra; per un vano conta l'altezza a metà. La ricerca e il dettaglio box lo
dicono per esteso: «Vano A3 · 128–169 cm da terra · zona gialla · centro · 1 box da spostare». Gli
avvisi segnalano le box quotidiane non davanti o in zona rossa e le box rare o fuori stagione che
occupano il posto migliore mentre una box più usata sta peggio.

## Flusso consigliato

1. **Sistema i vani** (Impostazioni → Gestisci i vani) e **le box** (Armadio → Elenco box: rinomina,
   aggiungi, scegli frequenza d'uso, stagione e colore).
2. **Stampa le etichette** (Armadio → Elenco box → Stampa etichette): foglio A4, etichette 9 × 6 cm con QR, codice
   grande (D1·0…), nome, badge S/L e banda colorata. In stampa scegli scala 100% e ritaglia lungo le linee
   tratteggiate.
3. **Attaccale** sul fronte di ogni box.
4. **Scatta le foto**: apri ogni box (scansionandola) → «Scatta foto». Una foto del contenuto vale
   più di una lista.
5. **Usa la ricerca**: scrivi «jeans» e l'app ti dice «Vano D1 · 91–123 cm · zona verde · centro ·
   1 box da spostare».
   Un tocco ti porta alla box evidenziata sulla mappa.
6. **Tieni aggiornato con poco**: `+`/`−` a un tocco, aggiunta rapida con «maglie ×3», pulsante
   «Verificata». Le box non aggiornate da 60 giorni (modificabile) vengono segnate «da verificare».
   Hai sbagliato? Per qualche secondo compare «Annulla» in basso: vale per spostamenti, quantità ed
   eliminazione di un capo.
7. **Cambio di stagione**: in home compaiono suggerimenti come «Inverno: porta «Uscita invernale»
   più avanti»; un tocco applica lo scambio, con conferma.
8. **Prepara la borsa**: dalla mappa («Prepara borsa») o dal dettaglio di una box («Come
   prenderla») scegli cosa ti serve; l'app elenca, vano per vano, quali box togliere, quale aprire
   e cosa rimettere a posto.
9. **Detta invece di scrivere**: nel dettaglio box tocca il microfono e di' per esempio «tre
   maglie» o «calzini per sei». Il pulsante compare solo nei browser che supportano la dettatura
   (Chrome su Android, Safari su iPhone) e richiede il permesso del microfono.

Hai più di un armadio? Impostazioni → «Gestisci gli armadi» → «Nuovo armadio». Da quel momento in alto
compare il selettore «Armadio». Per portare una box da un armadio all'altro spostala «Fuori», cambia
armadio e mettila al suo posto.

Il tema scuro si attiva da solo se il telefono è impostato in modalità scura.

## Inventario e prelievi

Ogni capo è registrato singolarmente: tipo (con icona), colore, secondo colore, vestibilità
(Oversize, Regular, Slim), marca, taglia, tag, note, foto, **box di casa** e **posizione attuale**
(in una box, fuori, da lavare, pronto da riporre, appeso). I capi uguali compaiono come «×N».
All'aggiornamento i vecchi capi «nome ×N» diventano N capi singoli segnati «da completare»: prima
l'app salva un backup automatico (Impostazioni → «Esporta backup pre-inventario»), e i codici delle
box non cambiano, quindi i QR stampati continuano a funzionare.

- **Capi** (barra in basso): riepilogo («142 capi · 118 nelle box · 9 fuori · 6 da lavare…»),
  ricerca a parole («felpa nera oversize», «nike») e filtri a chip combinabili (posizione, da
  completare, tipo, colore, vestibilità, marca, box) con i conteggi. Un tocco apre la scheda del
  capo: foto, attributi da modificare (per tutti gli uguali o solo per quello), box di casa,
  storico e le azioni Preleva, Deposita, Da lavare, Elimina. Mappa ed elenco delle box sono sotto
  **Armadio**.
- **Aggiungere capi**: «Aggiungi capi» (o, nella box, «Aggiungi con le icone»): tipo, colore,
  vestibilità, marca, «Quanti uguali?» e box. «Salva e aggiungi un altro simile» tiene tipo, marca
  e box. Funziona ancora anche l'aggiunta a testo nella box («5 t-shirt nere regular Nike»).
- **Completare i capi migrati**: «Completa (N)» mostra un capo alla volta a schermo intero
  («12 di 87»); con «Questi 5 sono uguali» la scelta vale per tutto il gruppo. «Avanti» o uno
  scorrimento a sinistra passano al successivo.
- **Importare da un foglio di calcolo**: Capi → «Importa CSV» → «Scarica il modello». Colonne
  `tipo, colore, colore2, vestibilita, marca, taglia, tag, box, quantita, note`; vanno bene
  maiuscole, accenti, sinonimi («nera», «tshirt») e il punto e virgola di Excel. L'anteprima
  segnala gli errori riga per riga («Riga 3: colore «verdone» sconosciuto»); il testo si può
  correggere nella pagina e nulla viene importato finché c'è un errore.
- **Prendere e rimettere**: scansiona il QR → **Preleva** → tocca il capo (un tocco = uno in più,
  pressione lunga o «Tutti» = tutto il gruppo) → **Conferma**. **Deposita** propone prima i capi di
  quella box (quelli puliti in testa), poi gli altri fuori, con ricerca. Se un capo di solito sta
  altrove l'app avvisa («Di solito sta in Calcio (A3 · centro)») e puoi depositarlo comunque o
  renderla la sua box. Ogni azione si può annullare dal toast.
- **Bucato**: nella card **Fuori adesso** della pagina iniziale «Da lavare» sposta un capo tra
  quelli da lavare; «Ho fatto il bucato» li rende pronti da riporre; **Rimetti a posto** riporta
  ogni capo pulito nella sua box e riassume dove («D1·1: 2 capi, A3·1: 1 capo»).
- **Storico e statistiche**: ogni box mostra «Ultimi 30 giorni: X prelievi» e gli ultimi
  movimenti; Statistiche aggiunge i capi più usati, quelli mai prelevati in 6 mesi, la
  distribuzione per tipo, colore e marca e le box più aperte, con il consiglio di spostare in un
  posto più comodo quelle scomode. La ricerca trova anche i capi fuori («è fuori da 2 giorni»).

## Backup

I dati esistono solo sul dispositivo: se cancelli i dati del browser o cambi telefono li perdi.

- **Esporta**: Impostazioni → Backup → «Esporta backup». Sul telefono si apre il foglio di
  condivisione: salva il file `armadio-backup-AAAA-MM-GG.json` su iCloud Drive o Google Drive,
  oppure mandalo via email o WhatsApp. Sul computer viene scaricato. Contiene tutto, foto incluse.
- **Promemoria**: dopo 20 modifiche o 30 giorni senza backup compare un avviso discreto con «Fai
  backup ora». In Impostazioni vedi la data dell'ultimo backup.
- **Importa**: «Importa backup» → scegli il file (anche se arriva da una chat e ha perso
  l'estensione) → l'app controlla il file e mostra quanti vani, box, capi e foto contiene. Scegli:
  - **Unisci**: aggiunge i dati del file a quelli attuali; per lo stesso elemento vince la versione
    più recente. Una box del file che trova la sua posizione occupata va in «Fuori dall'armadio».
  - **Sostituisci**: cancella tutto e usa solo il file (chiede conferma).
- **Cambi telefono o indirizzo?** Impostazioni → **Trasferisci i dati** spiega i tre passi.

## In alternativa: uso in locale

Senza pubblicare nulla puoi far girare l'app dal tuo computer e aprirla dal telefono sulla stessa
rete Wi-Fi. Serve il computer acceso e il certificato HTTPS locale va accettato su ogni telefono.

### Requisiti

- Node.js 22 (vedi `.nvmrc`) e npm.
- Un telefono e un computer sulla **stessa rete Wi-Fi** (per usare la fotocamera dal telefono).

### Avvio in locale

```bash
npm install
npm run dev
```

Apri `http://localhost:5173/`. Al primo avvio l'app carica i dati di esempio: l'armadio reale con
12 vani e 12 box.

Altri comandi:

| Comando                           | Cosa fa                                                               |
| --------------------------------- | --------------------------------------------------------------------- |
| `npm run dev`                     | Server di sviluppo (solo questo computer)                             |
| `npm run dev:https -- --host`     | Server di sviluppo in HTTPS, raggiungibile dal telefono               |
| `npm run build`                   | Controllo dei tipi e build di produzione in `dist/`                   |
| `npm run preview`                 | Serve la build di produzione                                          |
| `npm run preview:https -- --host` | Serve la build in HTTPS sulla rete (offline e installazione completi) |
| `npm run test`                    | Test unitari e di componente (Vitest)                                 |
| `npm run test:coverage`           | Come sopra, con la copertura di `src/lib` (soglia 80%)                |
| `npm run test:e2e`                | Test end-to-end (Playwright, viewport iPhone e Android)               |
| `npm run lint`                    | ESLint (zero warning) e controllo dei tipi                            |
| `npm run format`                  | Prettier                                                              |

### Aprirla dal telefono (HTTPS sulla stessa rete Wi-Fi)

I browser concedono la fotocamera solo su connessioni sicure, quindi dal telefono serve HTTPS.

1. Sul computer avvia:

   ```bash
   npm run dev:https -- --host
   ```

   Il terminale mostra un indirizzo **Network**, per esempio `https://192.168.1.10:5173/`.

2. Sul telefono apri quell'indirizzo. Il certificato è generato in locale e non è firmato da
   un'autorità, quindi il browser mostra un avviso:
   - **iPhone (Safari)**: tocca «Mostra dettagli» → «visita questo sito web» → conferma.
   - **Android (Chrome)**: tocca «Avanzate» → «Procedi su 192.168.1.10 (non sicuro)».

   Va fatto una volta sola per indirizzo.

3. Se il telefono non raggiunge il computer, controlla che il firewall del computer permetta
   connessioni in entrata sulla porta 5173.

Per l'uso quotidiano conviene la build di produzione, che funziona offline e si installa:

```bash
npm run build
npm run preview:https -- --host
```

In questo caso l'indirizzo usa la porta 4173 (es. `https://192.168.1.10:4173/`).

> **Importante:** i QR contengono sempre l'indirizzo pubblico (vedi «Etichette e QR»), non
> l'indirizzo di rete locale. Se usi l'app solo in locale, scrivi l'indirizzo di rete in
> Impostazioni → Etichette → «Indirizzo pubblico per le etichette» prima di stampare.

## Limiti noti

- **Nessuna sincronizzazione** tra dispositivi: i dati vivono in un solo browser. Si spostano solo
  con il backup.
- **Torcia**: disponibile solo dove il browser la espone (Chrome su Android). Su iPhone il pulsante
  non compare.
- **Dati legati all'indirizzo**: ogni indirizzo (e ogni anteprima di Cloudflare) ha i suoi dati.
  Si passano con «Trasferisci i dati».
- **Uso in locale**: il certificato HTTPS va accettato a mano su ogni dispositivo e può cambiare
  al riavvio del server.
- **iPhone e spazio**: Safari può cancellare i dati dei siti non usati per 7 giorni. Le app
  installate nella schermata Home ne sono escluse; fai comunque backup periodici.
- **Fotografare i QR con la fotocamera di sistema** apre l'indirizzo pubblico: se l'app installata
  usa un altro indirizzo, usa la pagina Scansiona dell'app.
- **Parser «nome ×N»**: un numero finale fino a 3 cifre è sempre letto come quantità
  («jeans 501» → 501 jeans). Scrivi «jeans 501 ×1» se il numero fa parte del nome.
- **Dettatura vocale**: dipende dal browser e su alcuni telefoni usa il riconoscimento vocale del
  sistema, che può richiedere la connessione. Dove non è disponibile il microfono non compare.
- **Annulla**: vale solo per l'ultima azione e per pochi secondi.
- **Test «iPhone»**: gli e2e emulano viewport, tocco e user agent di iPhone su Chromium; Safari
  reale va provato a mano.

## Documentazione per sviluppatori

- [`docs/DEPLOY.md`](docs/DEPLOY.md): pubblicazione su Cloudflare Pages passo passo.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): moduli, modello dati, flussi principali.
- [`DECISIONS.md`](DECISIONS.md): decisioni prese e motivazioni.
- [`PROGRESS.md`](PROGRESS.md): avanzamento, punteggi Lighthouse, riepilogo.
