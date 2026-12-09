import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import QRCode from 'qrcode';

/**
 * Writes a Y4M video (the format Chromium accepts as a fake camera) showing a QR code,
 * so the scanner can be tested end to end with real decoding.
 */
export function writeQrVideo(
  path: string,
  text: string,
  width = 640,
  height = 480,
  frames = 10,
): void {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const n = qr.modules.size;
  const quiet = 4;
  const scale = Math.floor(Math.min(width, height) / (n + quiet * 2));
  const size = (n + quiet * 2) * scale;
  const ox = Math.floor((width - size) / 2);
  const oy = Math.floor((height - size) / 2);

  const y = Buffer.alloc(width * height, 235);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!qr.modules.get(r, c)) continue;
      for (let dy = 0; dy < scale; dy++) {
        const row = oy + (r + quiet) * scale + dy;
        y.fill(
          16,
          row * width + ox + (c + quiet) * scale,
          row * width + ox + (c + quiet + 1) * scale,
        );
      }
    }
  }
  const chroma = Buffer.alloc((width / 2) * (height / 2), 128);
  const frame = Buffer.concat([Buffer.from('FRAME\n'), y, chroma, chroma]);
  const header = Buffer.from(`YUV4MPEG2 W${width} H${height} F10:1 Ip A1:1 C420jpeg\n`);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, Buffer.concat([header, ...Array.from({ length: frames }, () => frame)]));
}
