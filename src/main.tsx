import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { db } from './db/schema';
import { seedIfNeeded } from './db/seed';
import './index.css';
import { setupPersistence } from './pwa/persist';

setupPersistence();

const root = createRoot(document.getElementById('root') as HTMLElement);

// Seed before the first render so the very first screen already shows the wardrobe.
seedIfNeeded(db)
  .catch((err: unknown) => console.error('Seed non riuscito', err))
  .finally(() => {
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  });
