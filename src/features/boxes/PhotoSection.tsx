import { useNow } from '../../components/useNow';
import { useState, type ChangeEvent } from 'react';
import type { Box } from '../../db/types';
import { db } from '../../db/schema';
import { setBoxPhoto } from '../../db/actions';
import { compressImage } from '../../lib/image';
import { formatRelative } from '../../lib/time';
import { usePhotoUrl } from './usePhotoUrl';

export function PhotoSection({ box }: { box: Box }) {
  const url = usePhotoUrl(box.photoBlob);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const now = useNow();

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      let blob: Blob = file;
      try {
        blob = await compressImage(file);
      } catch {
        // Browsers that cannot decode the image: keep the original file.
      }
      await setBoxPhoto(db, box.id, blob);
    } catch {
      setError('Non è stato possibile salvare la foto.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-4">
      {url ? (
        <img
          src={url}
          alt={`Contenuto della box ${box.name}`}
          className="max-h-[60vh] w-full rounded-xl bg-slate-200 object-contain"
        />
      ) : (
        <div className="flex h-32 w-full items-center justify-center rounded-xl bg-slate-200 text-slate-600">
          Nessuna foto del contenuto
        </div>
      )}
      <div className="mt-2 flex items-center justify-between gap-2">
        <label className="inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-brand-600 px-4 font-medium text-on-accent">
          {busy ? 'Salvataggio…' : box.photoBlob ? 'Aggiorna foto' : 'Scatta foto'}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(e) => void onFile(e)}
            disabled={busy}
          />
        </label>
        {box.photoUpdatedAt && (
          <span className="text-sm text-slate-600">
            Foto: {formatRelative(box.photoUpdatedAt, now)}
          </span>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-1 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
