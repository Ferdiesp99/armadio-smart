import { useState } from 'react';
import { db } from '../../db/schema';
import { saveSettings } from '../../db/settings';
import { normalizeBaseUrl, resolvePublicUrl } from '../../lib/qr';
import { BUILD_PUBLIC_URL } from '../../config';

/** "Indirizzo pubblico per le etichette": overrides the build value, saved in the database. */
export function PublicUrlField({ saved }: { saved: string }) {
  const [value, setValue] = useState(saved);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const fallback = resolvePublicUrl('', BUILD_PUBLIC_URL);

  async function onSave() {
    if (!value.trim()) {
      await saveSettings(db, { qrBaseUrl: '' });
      setMessage({ text: `Salvato: le etichette useranno ${fallback}` });
      return;
    }
    const n = normalizeBaseUrl(value);
    if (!n) {
      setMessage({
        text: 'Indirizzo non valido: deve iniziare con https:// o http://',
        error: true,
      });
      return;
    }
    await saveSettings(db, { qrBaseUrl: n });
    setValue(n);
    setMessage({ text: `Salvato: le etichette useranno ${n}` });
  }

  return (
    <div>
      <label htmlFor="public-url" className="mb-1 block font-medium">
        Indirizzo pubblico per le etichette
      </label>
      <div className="flex gap-2">
        <input
          id="public-url"
          value={value}
          placeholder={fallback}
          onChange={(e) => {
            setValue(e.target.value);
            setMessage(null);
          }}
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3"
        />
        <button
          type="button"
          className="min-h-11 rounded-lg border border-slate-300 px-3 font-medium"
          onClick={() => void onSave()}
        >
          Salva
        </button>
      </div>
      <p className="mt-1 text-sm text-slate-600">
        Tutti i QR usano questo indirizzo, qualunque sia quello da cui apri l’app. Vuoto ={' '}
        {fallback}
      </p>
      {message && (
        <p
          role={message.error ? 'alert' : 'status'}
          className={`mt-1 text-sm ${message.error ? 'text-red-700' : 'text-green-700'}`}
        >
          {message.text}
        </p>
      )}
    </div>
  );
}
