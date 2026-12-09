export type DeliveryResult = 'shared' | 'downloaded' | 'cancelled';

/** Phones and tablets: the share sheet is the natural way to save a file there. */
function isTouchDevice(): boolean {
  return window.matchMedia?.('(pointer: coarse)').matches === true;
}

export function canShareFile(file: File): boolean {
  return (
    isTouchDevice() &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  );
}

export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * On a phone opens the share sheet (iCloud Drive, Google Drive, WhatsApp, email…),
 * elsewhere, or if sharing fails, downloads the file. Closing the sheet is "cancelled".
 */
export async function shareOrDownload(file: File, title: string): Promise<DeliveryResult> {
  if (canShareFile(file)) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return 'cancelled';
      // NotAllowedError (no user gesture left) and the like: fall back to a download.
    }
  }
  downloadFile(file);
  return 'downloaded';
}
