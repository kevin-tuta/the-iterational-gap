import { useMemo } from "react";
import { QUIET_ZONE, matrixPath, qrMatrix } from "../qr.js";

/**
 * A QR code as SVG: dark modules on a white card with the quiet zone scanners need, whatever the
 * page's theme. Scales to any size with crisp edges.
 */
export function QrCode({ text, label, className }: { text: string; label: string; className?: string }) {
  const code = useMemo(() => {
    try {
      const m = qrMatrix(text);
      return { size: m.size, path: matrixPath(m) };
    } catch {
      return null;
    }
  }, [text]);
  if (!code) return null;
  const total = code.size + QUIET_ZONE * 2;
  return (
    <svg
      className={className ?? "qr"}
      role="img"
      aria-label={label}
      viewBox={`${-QUIET_ZONE} ${-QUIET_ZONE} ${total} ${total}`}
      shapeRendering="crispEdges"
    >
      <rect x={-QUIET_ZONE} y={-QUIET_ZONE} width={total} height={total} fill="#fff" />
      <path d={code.path} fill="#000" />
    </svg>
  );
}
