# Pubblicare Armadio Smart su Cloudflare Pages

L'app è un sito statico: la build (`dist/`) contiene HTML, JavaScript, CSS, icone e service
worker. Non serve un server né un database remoto: i dati restano nel browser del telefono.
Cloudflare Pages la pubblica gratis su un indirizzo HTTPS stabile, per esempio
`https://armadio-smart.pages.dev`.

## Cosa è già pronto nel progetto

- `base: '/'` in `vite.config.ts` e hash router (`#/box/…`): ogni pagina è `index.html`, quindi
  non servono regole di riscrittura (`_redirects`).
- `public/_headers` (copiato in `dist/`):
  - `sw.js`, `registerSW.js`, `manifest.webmanifest` e `index.html` sono sempre ricontrollati
    (`Cache-Control: no-cache`), così i telefoni ricevono gli aggiornamenti;
  - i file in `/assets/` hanno l'hash nel nome e sono messi in cache per un anno
    (`immutable`).
- `.nvmrc` (`22`) e `engines` in `package.json`: Node 22.
- `VITE_PUBLIC_URL`: l'indirizzo stampato nei QR. Senza la variabile vale
  `https://armadio-smart.pages.dev/`.

## Primo deploy (dal pannello di Cloudflare)

1. Accedi a <https://dash.cloudflare.com> (crea un account gratuito se non ce l'hai).
2. Vai in **Workers & Pages** → **Create** (Crea) → scheda **Pages** → **Import an existing Git
   repository** (Connetti a Git).
3. Scegli **GitHub** e autorizza l'app «Cloudflare Pages». Il repository è privato: alla domanda
   su quali repository autorizzare scegli **Only select repositories** e seleziona
   `armadio-smart`.
4. Seleziona il repository `armadio-smart` → **Begin setup**.
5. Impostazioni di build:

   | Campo                  | Valore                 |
   | ---------------------- | ---------------------- |
   | Project name           | `armadio-smart`        |
   | Production branch      | `main`                 |
   | Framework preset       | `None` (oppure `Vite`) |
   | Build command          | `npm run build`        |
   | Build output directory | `dist`                 |
   | Root directory         | (vuoto)                |

6. Apri **Environment variables (advanced)** e aggiungi:

   | Nome              | Valore                             |
   | ----------------- | ---------------------------------- |
   | `NODE_VERSION`    | `22`                               |
   | `VITE_PUBLIC_URL` | `https://armadio-smart.pages.dev/` |

7. **Save and Deploy**. Dopo un paio di minuti il sito è su `https://<project-name>.pages.dev`.

### Se il nome `armadio-smart` è già preso

Cloudflare assegna un indirizzo diverso, per esempio `https://armadio-smart-abc.pages.dev`.
Allora:

1. in **Settings** → **Variables and Secrets** (Variabili d'ambiente) del progetto metti
   `VITE_PUBLIC_URL` uguale all'indirizzo vero;
2. in **Deployments** fai **Retry deployment** sull'ultimo deploy: la variabile è letta durante
   la build, quindi serve un nuovo deploy.

In alternativa (o in attesa del nuovo deploy) puoi scrivere l'indirizzo dal telefono in
**Impostazioni → Etichette → «Indirizzo pubblico per le etichette»**: vale solo per quel
dispositivo ma ha la precedenza sulla variabile.

**Stampa le etichette solo dopo aver fissato l'indirizzo definitivo**: è quello che finisce nei QR.

## Deploy automatici

Ogni `git push` su `main` avvia una nuova build e la pubblica in produzione. I push su altri
branch creano anteprime su indirizzi separati (`<branch>.<project-name>.pages.dev`): le anteprime
hanno dati separati (origin diverso) e non vanno usate per stampare etichette.

Quando il telefono riapre l'app dopo un deploy, il service worker scarica la nuova versione.

## Controlli dopo il primo deploy

1. Apri l'indirizzo dal telefono: compare la mappa con i dati di esempio.
2. **Impostazioni → Etichette**: l'indirizzo mostrato deve essere quello del sito.
3. Installa l'app (Condividi → «Aggiungi alla schermata Home» su iPhone; «Installa app» su
   Android) e prova in modalità aereo: deve funzionare offline.
4. Se usavi l'app dall'indirizzo di rete locale (`https://192.168.x.x:4173`), trasferisci i dati:
   esporta un backup dal vecchio indirizzo e importalo nel nuovo in modalità «Sostituisci»
   (vedi **Impostazioni → Trasferisci i dati**).

## Verificare gli header (facoltativo)

Da un computer:

```bash
curl -sI https://armadio-smart.pages.dev/sw.js | grep -i cache-control
```

Deve rispondere `cache-control: no-cache`.
