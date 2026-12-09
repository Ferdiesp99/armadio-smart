import { useMemo, type CSSProperties } from 'react';
import { qrMatrix } from '../lib/qrSvg';

interface Props {
  text: string;
  className?: string;
  title?: string;
  style?: CSSProperties;
}

export function QrCode({ text, className, title, style }: Props) {
  const m = useMemo(() => qrMatrix(text), [text]);
  return (
    <svg
      viewBox={`0 0 ${m.size} ${m.size}`}
      className={className}
      style={style}
      shapeRendering="crispEdges"
      role="img"
      aria-label={title ?? `QR: ${text}`}
      data-testid="label-qr"
      data-qr-text={text}
    >
      <rect width={m.size} height={m.size} fill="#fff" />
      <path d={m.path} fill="#000" />
    </svg>
  );
}
