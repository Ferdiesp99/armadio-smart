import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { PageHeader } from '../../components/PageHeader';
import { db } from '../../db/schema';
import type { Box } from '../../db/types';
import { classifyCameraError, findBox, parseScannedText, type CameraErrorKind } from '../../lib/qr';
import { startQrScanner, type ScannerHandle } from './camera';

const ERROR_TEXT: Record<CameraErrorKind, { title: string; body: string }> = {
  permission: {
    title: 'Permesso fotocamera negato',
    body: 'Per scansionare serve la fotocamera. Su iPhone: Impostazioni → Safari → Fotocamera → «Consenti», poi ricarica la pagina. Su Android (Chrome): tocca il lucchetto accanto all’indirizzo → Autorizzazioni → Fotocamera → «Consenti». Intanto puoi inserire il codice a mano qui sotto.',
  },
  'no-camera': {
    title: 'Nessuna fotocamera trovata',
    body: 'Questo dispositivo non ha una fotocamera utilizzabile. Inserisci il codice o l’etichetta della box qui sotto.',
  },
  insecure: {
    title: 'Fotocamera non disponibile',
    body: 'Il browser permette la fotocamera solo su connessione sicura (HTTPS). Apri l’app dal suo indirizzo https (es. armadio-smart.pages.dev) o dall’app installata. Intanto puoi inserire il codice a mano.',
  },
  'in-use': {
    title: 'Fotocamera occupata',
    body: 'La fotocamera è usata da un’altra app. Chiudila e riprova.',
  },
  other: {
    title: 'Impossibile avviare la fotocamera',
    body: 'Riprova, oppure inserisci il codice della box qui sotto.',
  },
};

/** Camera permission without prompting; 'unknown' where the Permissions API cannot tell. */
async function cameraPermission(): Promise<PermissionState | 'unknown'> {
  try {
    const status = await navigator.permissions?.query({ name: 'camera' as PermissionName });
    return status?.state ?? 'unknown';
  } catch {
    return 'unknown';
  }
}

export function ScanPage() {
  const navigate = useNavigate();
  const boxes = useLiveQuery(() => db.boxes.toArray(), []);
  const videoRef = useRef<HTMLVideoElement>(null);
  const handleRef = useRef<ScannerHandle | null>(null);
  const boxesRef = useRef<Box[]>([]);
  const lastUnknownRef = useRef<string>('');
  const [error, setError] = useState<CameraErrorKind | null>(null);
  const [unknown, setUnknown] = useState<string | null>(null);
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [manual, setManual] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);

  useEffect(() => {
    boxesRef.current = boxes ?? [];
  }, [boxes]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let cancelled = false;
    // Starts right away (with permission already granted the camera is live immediately);
    // a permission denied for good is reported without asking the browser again.
    void cameraPermission().then((state) => {
      if (cancelled) return;
      if (state === 'denied') {
        setError('permission');
        return;
      }
      start();
    });
    const start = () =>
      startQrScanner(video, (text) => {
        const res = parseScannedText(text, boxesRef.current);
        if (res.kind === 'box') {
          navigator.vibrate?.(50);
          navigate(`/box/${res.boxId}`);
        } else if (res.text !== lastUnknownRef.current) {
          lastUnknownRef.current = res.text;
          setUnknown(res.text);
        }
      })
        .then((handle) => {
          if (cancelled) {
            handle.stop();
            return;
          }
          handleRef.current = handle;
          setError(null);
          setTorchAvailable(Boolean(handle.setTorch));
        })
        .catch((err: unknown) => {
          if (!cancelled) setError(classifyCameraError(err));
        });
    return () => {
      cancelled = true;
      handleRef.current?.stop();
      handleRef.current = null;
    };
  }, [navigate, attempt]);

  async function toggleTorch() {
    const next = !torchOn;
    try {
      await handleRef.current?.setTorch?.(next);
      setTorchOn(next);
    } catch {
      setTorchAvailable(false);
    }
  }

  function onManual(e: FormEvent) {
    e.preventDefault();
    const box = findBox(manual, boxes ?? []);
    if (box) navigate(`/box/${box.id}`);
    else setManualError(`Nessuna box con codice o etichetta «${manual.trim()}».`);
  }

  return (
    <section data-no-pull-refresh>
      <PageHeader title="Scansiona" />
      {error ? (
        <div role="alert" className="mb-4 rounded-xl bg-amber-50 p-4 text-amber-900">
          <h2 className="mb-1 font-semibold">{ERROR_TEXT[error].title}</h2>
          <p className="text-sm">{ERROR_TEXT[error].body}</p>
          {error !== 'no-camera' && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setAttempt((n) => n + 1);
              }}
              className="mt-3 min-h-12 rounded-lg border border-amber-700 px-4 font-medium"
            >
              Riprova
            </button>
          )}
        </div>
      ) : (
        <div className="relative mb-4 overflow-hidden rounded-2xl bg-black">
          <video
            ref={videoRef}
            className="aspect-square w-full object-cover"
            muted
            playsInline
            aria-label="Inquadratura della fotocamera"
          />
          <div
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
            aria-hidden="true"
          >
            <div className="h-3/5 w-3/5 rounded-2xl border-4 border-on-accent/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
          </div>
          {torchAvailable && (
            <button
              type="button"
              onClick={() => void toggleTorch()}
              aria-pressed={torchOn}
              className="absolute right-3 bottom-3 min-h-12 rounded-full bg-white/90 px-4 font-medium text-slate-900"
            >
              {torchOn ? 'Spegni torcia' : 'Accendi torcia'}
            </button>
          )}
        </div>
      )}
      {!error && (
        <p className="mb-4 text-center text-sm text-slate-600">
          Inquadra il QR sull’etichetta della box.
        </p>
      )}
      {unknown && (
        <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">
          QR sconosciuto: non corrisponde a nessuna box di questo armadio.
          <span className="mt-1 block truncate text-xs text-red-700">{unknown}</span>
        </p>
      )}
      <form onSubmit={onManual} className="rounded-xl bg-white p-4 shadow-sm">
        <label htmlFor="manual-code" className="mb-1 block font-medium">
          Inserisci il codice a mano
        </label>
        <div className="flex gap-2">
          <input
            id="manual-code"
            value={manual}
            onChange={(e) => {
              setManual(e.target.value);
              setManualError(null);
            }}
            placeholder="es. B2 oppure JE5H"
            autoCapitalize="characters"
            autoComplete="off"
            className="min-h-12 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 uppercase placeholder:normal-case"
          />
          <button
            type="submit"
            className="min-h-12 rounded-lg bg-brand-600 px-4 font-medium text-on-accent"
          >
            Apri
          </button>
        </div>
        {manualError && (
          <p role="alert" className="mt-1 text-sm text-red-700">
            {manualError}
          </p>
        )}
      </form>
    </section>
  );
}
