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
    <div className="hero" style={{ maxWidth: 420 }}>
      <section className="card">
        <div className="card-body center">
          <div>
            <h1 className="mb-4" style={{ textAlign: 'center' }}>QR</h1>
            <canvas ref={canvasRef} width={200} height={200} />
          </div>
        </div>
      </section>
    </div>
  );
}
