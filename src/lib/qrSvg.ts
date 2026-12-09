import QRCode from 'qrcode';

export interface QrMatrix {
  /** Modules per side, quiet zone included. */
  size: number;
  /** SVG path drawing every dark module as a 1×1 square. */
  path: string;
}

/** Builds a QR as an SVG path (synchronous, no canvas). */
export function qrMatrix(text: string, quiet = 2): QrMatrix {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const n = qr.modules.size;
  let path = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.modules.get(r, c)) path += `M${c + quiet} ${r + quiet}h1v1h-1z`;
    }
  }
  return { size: n + quiet * 2, path };
}

/** Labels per A4 sheet for 9×6 cm labels within 10 mm margins: 2 columns × 4 rows. */
export const LABELS_PER_SHEET = 8;

export function chunk<T>(list: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}
