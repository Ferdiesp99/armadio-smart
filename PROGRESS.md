# Avanzamento

## Milestone

- [x] **M1 – Fondamenta**: scaffolding (Vite + React 18 + TS strict, Tailwind, ESLint, Prettier), hash router, Dexie versionato, seed idempotente, layout con navigazione in basso, script npm, test seed e vincoli di posizione, primo e2e.
- [ ] M2 – Mappa dell'armadio
- [ ] M3 – Dettaglio box e aggiornamento rapido
- [ ] M4 – Ricerca
- [ ] M5 – Scansione QR
- [ ] M6 – Etichette stampabili
- [ ] M7 – Rotazione stagionale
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
