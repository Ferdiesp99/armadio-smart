import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { StartupError } from './components/StartupError';
import { db } from './db/schema';
import { seedIfNeeded } from './db/seed';
import './index.css';
import { setupPersistence } from './pwa/persist';

setupPersistence();

const root = createRoot(document.getElementById('root') as HTMLElement);

// Open the database first: if an upgrade fails, nothing is changed and an error screen
// is shown instead of an app that would never finish loading.
db.open().then(
  () =>
    // Seed before the first render so the very first screen already shows the wardrobe.
    seedIfNeeded(db)
      .catch((err: unknown) => console.error('Seed non riuscito', err))
      .finally(() => {
        root.render(
          <StrictMode>
            <App />
          </StrictMode>,
        );
      }),
  (err: unknown) => {
    console.error('Apertura del database non riuscita', err);
    root.render(<StartupError error={err} />);
  },
);
