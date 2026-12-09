import { useEffect, useState } from 'react';

/** Object URL for a stored Blob, revoked automatically. */
export function usePhotoUrl(blob: Blob | undefined): string | null {
  const [entry, setEntry] = useState<{ blob: Blob; url: string } | null>(null);
  useEffect(() => {
    if (!blob || typeof URL.createObjectURL !== 'function') return;
    const url = URL.createObjectURL(blob);
    // The object URL is an external resource tied to this effect's lifecycle (created here,
    // revoked in the cleanup), so it must be stored from inside the effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEntry({ blob, url });
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return entry && entry.blob === blob ? entry.url : null;
}
