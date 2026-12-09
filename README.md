# Armadio Smart

App web installabile (PWA) per l'inventario di un armadio a vani "a tunnel" con box in fila.
Ogni box ha un'etichetta con QR code: inquadrandola vedi subito cosa contiene; cercando un capo
scopri **dove si trova** e **quante box devi spostare** per raggiungerlo.

- Funziona **offline** e si installa sul telefono come un'app.
- Tutti i dati restano **sul dispositivo** (IndexedDB): nessun server, nessun account.
- Interfaccia in italiano, pensata per il telefono: le azioni frequenti richiedono al massimo 2 tocchi.

## Requisiti

- Node.js 20 o successivo (provato con Node 22) e npm.
- Un telefono e un computer sulla **stessa rete Wi-Fi** (per usare la fotocamera dal telefono).

## Avvio in locale

```bash
npm install
npm run dev
```

Apri `http://localhost:5173/`. Al primo avvio l'app carica i dati di esempio (3 vani, 9 box).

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

## Aprirla dal telefono (HTTPS sulla stessa rete Wi-Fi)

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

> **Importante:** il QR contiene l'indirizzo da cui stampi le etichette. Stampa le etichette
> aprendo l'app dall'indirizzo di rete (non da `localhost`), oppure scrivi l'indirizzo giusto nel
> campo «Indirizzo nei QR» della pagina di stampa. L'app ti avvisa se stai per stampare QR con
> `localhost`.

## Installarla come app

- **Android (Chrome)**: Impostazioni dell'app → sezione «App» → «Installa l'app», oppure menu ⋮ →
  «Installa app».
- **iPhone (Safari)**: tocca Condividi → «Aggiungi alla schermata Home».

Dopo l'installazione l'app si apre a schermo intero e funziona anche senza rete.

## Flusso consigliato

1. **Sistema i vani** (Impostazioni → Gestisci i vani) e **le box** (pagina Box: rinomina,
   aggiungi, scegli frequenza d'uso, stagione e colore).
2. **Stampa le etichette** (Box → Stampa etichette): foglio A4, etichette 9 × 6 cm con QR, codice
   grande (A1…), nome e banda colorata. In stampa scegli scala 100% e ritaglia lungo le linee
   tratteggiate.
3. **Attaccale** sul fronte di ogni box.
4. **Scatta le foto**: apri ogni box (scansionandola) → «Scatta foto». Una foto del contenuto vale
   più di una lista.
5. **Usa la ricerca**: scrivi «jeans» e l'app ti dice «Vano basso → centro, 1 box da spostare».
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

## Backup

I dati esistono solo sul dispositivo: se cancelli i dati del browser o cambi telefono li perdi.

- **Esporta**: Impostazioni → Backup → «Esporta backup». Scarica un file JSON con tutto, foto incluse.
- **Importa**: «Importa backup» → l'app controlla il file e mostra quanti vani, box, capi e foto
  contiene. Scegli:
  - **Unisci**: aggiunge i dati del file a quelli attuali; per lo stesso elemento vince la versione
    più recente. Una box del file che trova la sua posizione occupata va in «Fuori dall'armadio».
  - **Sostituisci**: cancella tutto e usa solo il file (chiede conferma).

Consiglio: esporta un backup dopo ogni sessione di foto e tienilo nel cloud o sul computer.
Per passare i dati da un dispositivo all'altro: esporta sul primo e importa con «Sostituisci» sul
secondo.

## Limiti noti

- **Nessuna sincronizzazione** tra dispositivi: i dati vivono in un solo browser. Si spostano solo
  con il backup.
- **Torcia**: disponibile solo dove il browser la espone (Chrome su Android). Su iPhone il pulsante
  non compare.
- **Certificato HTTPS locale**: va accettato a mano su ogni dispositivo. Al riavvio del server il
  certificato può cambiare e l'avviso ricomparire.
- **Indirizzo nei QR**: se l'indirizzo IP del computer cambia, i QR stampati puntano al vecchio
  indirizzo. Con l'app installata sul telefono puoi sempre usare la pagina Scansiona, che riconosce
  il codice della box da qualunque indirizzo, oppure inserire l'etichetta (es. «B2») a mano.
- **iPhone e spazio**: Safari può cancellare i dati dei siti non usati per settimane. Installare
  l'app sulla schermata Home riduce il rischio; fai comunque backup periodici.
- **Parser «nome ×N»**: un numero finale fino a 3 cifre è sempre letto come quantità
  («jeans 501» → 501 jeans). Scrivi «jeans 501 ×1» se il numero fa parte del nome.
- **Dettatura vocale**: dipende dal browser e su alcuni telefoni usa il riconoscimento vocale del
  sistema, che può richiedere la connessione. Dove non è disponibile il microfono non compare.
- **Annulla**: vale solo per l'ultima azione e per pochi secondi.
- **Test «iPhone»**: gli e2e emulano viewport, tocco e user agent di iPhone su Chromium; Safari
  reale va provato a mano.

## Documentazione per sviluppatori

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): moduli, modello dati, flussi principali.
- [`DECISIONS.md`](DECISIONS.md): decisioni prese e motivazioni.
- [`PROGRESS.md`](PROGRESS.md): avanzamento, punteggi Lighthouse, riepilogo.
