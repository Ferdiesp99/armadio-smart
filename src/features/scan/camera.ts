import type { IScannerControls } from '@zxing/browser';

export interface ScannerHandle {
  stop: () => void;
  /** Present only when the camera supports a torch. */
  setTorch?: (on: boolean) => Promise<void>;
}

class InsecureContextError extends Error {
  override name = 'InsecureContextError';
}

/**
 * Starts the rear camera and decodes QR codes continuously into `video`.
 * Uses @zxing/browser, which works on iOS Safari as well as Android browsers.
 */
export async function startQrScanner(
  video: HTMLVideoElement,
  onText: (text: string) => void,
): Promise<ScannerHandle> {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    throw new InsecureContextError('La fotocamera richiede HTTPS');
  }
  const { BrowserQRCodeReader } = await import('@zxing/browser');
  const reader = new BrowserQRCodeReader(undefined, { delayBetweenScanAttempts: 150 });
  const controls: IScannerControls = await reader.decodeFromConstraints(
    { audio: false, video: { facingMode: { ideal: 'environment' } } },
    video,
    (result) => {
      if (result) onText(result.getText());
    },
  );
  const torch = controls.switchTorch;
  return {
    stop: () => controls.stop(),
    ...(torch ? { setTorch: (on: boolean) => torch(on) } : {}),
  };
}
