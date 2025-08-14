"use client";
import { useEffect, useRef } from 'react';
import QRCode from 'qrcode';

export default function QRPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const c = params.get('c') || '';
    const canvas = canvasRef.current!;
    if (c) QRCode.toCanvas(canvas, c, () => {});
  }, []);

  return (
    <main style={{ padding: 24 }}>
      <h1>QR</h1>
      <canvas ref={canvasRef} width={200} height={200} />
    </main>
  );
}
