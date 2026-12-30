import React from 'react';
import qrcode from 'qrcode-generator';

/** Black on white with a margin in both themes, because scanners need the contrast. */
export function QrCode({ text, label }: { text: string; label: string }) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const size = qr.getModuleCount(), margin = 4;
  let path = '';
  for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) if (qr.isDark(row, col)) path += `M${col + margin} ${row + margin}h1v1h-1z`;
  return (
    <svg role="img" aria-label={label} width={220} height={220} viewBox={`0 0 ${size + margin * 2} ${size + margin * 2}`} shapeRendering="crispEdges">
      <rect width="100%" height="100%" fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}
