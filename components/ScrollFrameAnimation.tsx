'use client';

import { useEffect, useRef, useState } from 'react';

const FRAME_COUNT = 96;
const FRAME_DIR = '/Woman_turning_head_and_winking_jpg-frames';

// Frames are exported as ezgif-frame-001.jpg ... ezgif-frame-096.jpg
const frameSrc = (index: number) =>
  `${FRAME_DIR}/ezgif-frame-${String(index + 1).padStart(3, '0')}.jpg`;

// Easing factor for the frame interpolation (0..1). Lower = smoother/laggier.
const EASE = 0.12;

// Zoom relative to the "cover" fit. 1 = portrait fills the frame (tight crop),
// values < 1 zoom out and reveal more of the figure (white fills the gaps).
const ZOOM = 0.5;

// Framing after the zoom-out (0 = top/left, 1 = bottom/right, 0.5 = centred).
const FOCUS_X = 0.5;
const FOCUS_Y = 0.25;

// Soft blurred frame that fills the whole card behind the portrait, so the
// side areas read as a natural continuation of the artwork (no hard seams).
const BACKDROP_BLUR = 5; // px, applied on a small offscreen canvas
const BACKDROP_SCALE = 1.4; // overscale so the blur has no faded edges
const BACKDROP_DESATURATE = 0.65; // pull colour out of the backdrop
const BACKDROP_BRIGHTNESS = 1.25; // lift the backdrop toward white
const BACKDROP_WHITE = 0.3; // white veil over the backdrop (0..1)

// Fraction of the viewport the card travels through before the animation
// finishes (measured from the card's bottom edge).
const FINISH_ANCHOR = 0.5;

export function ScrollFrameAnimation() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Small offscreen canvas used to render the blurred backdrop cheaply.
    const bgCanvas = document.createElement('canvas');
    const bgCtx = bgCanvas.getContext('2d');

    // --- Preload every frame so playback never stutters ---
    const frames: HTMLImageElement[] = [];
    for (let i = 0; i < FRAME_COUNT; i++) {
      const img = new Image();
      img.src = frameSrc(i);
      if (i === 0) img.onload = () => setReady(true);
      frames.push(img);
    }

    let width = 0;
    let height = 0;
    let current = 0; // eased frame position
    let lastDrawn = -1;
    let raf = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      // Size the backdrop canvas to match the card aspect (kept small).
      if (bgCtx && width > 0 && height > 0) {
        const max = 64;
        const ar = width / height;
        if (ar >= 1) {
          bgCanvas.width = max;
          bgCanvas.height = Math.max(1, Math.round(max / ar));
        } else {
          bgCanvas.height = max;
          bgCanvas.width = Math.max(1, Math.round(max * ar));
        }
      }
      lastDrawn = -1; // force a redraw at the new size
    };

    const draw = (index: number) => {
      const img = frames[index];
      if (!img || !img.complete || !img.naturalWidth) return;

      // "cover" fit, then zoomed out so the full portrait is readable
      const cover = Math.max(width / img.naturalWidth, height / img.naturalHeight);
      const scale = cover * ZOOM;
      const w = img.naturalWidth * scale;
      const h = img.naturalHeight * scale;
      const x = (width - w) * FOCUS_X;
      const y = (height - h) * FOCUS_Y;

      ctx.clearRect(0, 0, width, height);

      // Blurred frame filling the whole card, behind the sharp portrait.
      if (bgCtx && bgCanvas.width > 0 && bgCanvas.height > 0) {
        const bw = bgCanvas.width;
        const bh = bgCanvas.height;
        const bScale =
          Math.max(bw / img.naturalWidth, bh / img.naturalHeight) * BACKDROP_SCALE;
        const dw = img.naturalWidth * bScale;
        const dh = img.naturalHeight * bScale;
        bgCtx.clearRect(0, 0, bw, bh);
        bgCtx.filter = `blur(${BACKDROP_BLUR}px) saturate(${BACKDROP_DESATURATE}) brightness(${BACKDROP_BRIGHTNESS})`;
        bgCtx.drawImage(img, (bw - dw) / 2, (bh - dh) * FOCUS_Y, dw, dh);
        bgCtx.filter = 'none';
        ctx.drawImage(bgCanvas, 0, 0, width, height);
        // Wash the backdrop toward white so it stays a subtle, neutral tone.
        ctx.fillStyle = `rgba(255, 255, 255, ${BACKDROP_WHITE})`;
        ctx.fillRect(0, 0, width, height);
      }

      ctx.drawImage(img, x, y, w, h);
    };

    const clamp = (value: number, min: number, max: number) =>
      Math.min(Math.max(value, min), max);

    const tick = () => {
      const rect = canvas.getBoundingClientRect();
      const viewportH = window.innerHeight;

      // Scroll position (relative to the document) at which the animation ends:
      // the moment the card's bottom edge reaches the viewport anchor.
      const docTop = rect.top + window.scrollY;
      const finish = docTop + rect.height - viewportH * FINISH_ANCHOR;
      const span = Math.max(finish, 200);

      const progress = clamp(window.scrollY / span, 0, 1);
      const target = progress * (FRAME_COUNT - 1);

      current += (target - current) * EASE;
      if (Math.abs(target - current) < 0.001) current = target;

      const frame = Math.round(current);
      if (frame !== lastDrawn && frames[frame]?.complete) {
        draw(frame);
        lastDrawn = frame;
      }

      raf = requestAnimationFrame(tick);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, []);

  return (
    <div
      className='relative aspect-3/2 w-full overflow-hidden rounded-lg bg-white shadow-lg mb-4'
      aria-label='Scroll-driven portrait animation'
    >
      <canvas ref={canvasRef} className='h-full w-full' />

      {!ready && (
        <div className='absolute inset-0 flex items-center justify-center bg-white'>
          <span className='text-xs uppercase tracking-[0.3em] text-gray-400'>
            Loading
          </span>
        </div>
      )}
    </div>
  );
}
