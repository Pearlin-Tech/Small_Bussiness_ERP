import React, { useEffect, useRef } from 'react';

/**
 * The Bizora mark, drawn from particles. They drift in and gather into the two overlapping forms and the
 * gold spark. As you scroll, the mark turns slowly and eases smoothly, then breaks apart past the midpoint
 * and re-forms when you scroll back. Moving the pointer over it pushes nearby particles aside; they spring
 * back into place. Drawn on a 2D canvas, animated only while visible. With reduced motion it is drawn once.
 */
const C1 = { x: 25, y: 32, r: 18 };
const C2 = { x: 39, y: 32, r: 18 };
const SPARK = { x: 32, y: 32, r: 3.4 };
const FILL = { spark: '#e0b75a', left: '#5eead4', right: '#2dd4bf', edge: '#f0fdfa' };
const inside = (c, x, y) => (x - c.x) ** 2 + (y - c.y) ** 2 <= c.r ** 2;

export function ParticleScene({ height = 640, label = 'The Bizora mark, drawn from particles that gather, respond to your pointer, and break apart as you scroll' }) {
  const boxRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    const box = boxRef.current;
    const canvas = canvasRef.current;
    if (!box || !canvas) return undefined;
    const ctx = canvas.getContext('2d');
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const mobile = window.innerWidth < 640;
    const COUNT = mobile ? 1600 : 3200;
    const rnd = Math.random;

    // Sample target points inside the mark (mark units: 64 x 64, origin top-left)
    const parts = [];
    while (parts.length < COUNT) {
      const k = rnd();
      let x; let y; let kind;
      if (k < 0.07) {
        // outline of the two forms, for crisp edges
        const c = rnd() < 0.5 ? C1 : C2; const a = rnd() * Math.PI * 2;
        x = c.x + Math.cos(a) * c.r; y = c.y + Math.sin(a) * c.r; kind = 'edge';
        if (inside(c === C1 ? C2 : C1, x, y) && c === C1) continue;
        if (inside(c === C1 ? C2 : C1, x, y) && c === C2) continue;
      } else if (k < 0.1) {
        const a = rnd() * Math.PI * 2; const rr = Math.sqrt(rnd()) * SPARK.r;
        x = SPARK.x + Math.cos(a) * rr; y = SPARK.y + Math.sin(a) * rr; kind = 'spark';
      } else {
        const c = rnd() < 0.5 ? C1 : C2;
        const a = rnd() * Math.PI * 2; const rr = Math.sqrt(rnd()) * c.r;
        x = c.x + Math.cos(a) * rr; y = c.y + Math.sin(a) * rr;
        if (inside(c === C1 ? C2 : C1, x, y)) continue; // the cut-away overlap stays empty
        kind = c === C1 ? 'left' : 'right';
      }
      parts.push({
        kind, tx: x, ty: y,
        size: 1.5 + rnd() * 1.4,
        seed: rnd() * 6.283,
        sx: 0, sy: 0, sz: 0,
        ox: 0, oy: 0, vx: 0, vy: 0,
      });
    }

    let w = 0; let h = height; let dpr = 1; let M = 0;
    let frame = 0; let running = false;
    let pointer = null; // pointer position inside the box, or null
    let pS = 0; // eased scroll progress

    const layout = () => {
      w = box.clientWidth;
      dpr = Math.min(1.5, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      M = Math.min(w * 0.6, h * 0.72) / 64; // pixels per mark unit
      parts.forEach((p) => {
        const a = rnd() * Math.PI * 2;
        const d = (0.9 + rnd() * 0.9) * Math.max(w, h) * 0.6;
        p.sx = Math.cos(a) * d; p.sy = Math.sin(a) * d * 0.7; p.sz = (rnd() - 0.5) * 600;
        p.bx = Math.cos(a + 1.3); p.by = Math.sin(a + 1.3);
      });
    };

    const e3 = (x) => 1 - Math.pow(1 - x, 3);
    const eio = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    const clamp01 = (x) => Math.min(1, Math.max(0, x));

    const draw = (time) => {
      const rect = box.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const p = clamp01((vh - rect.top) / (vh + rect.height));
      pS += (p - pS) * 0.09; // ease the scroll so motion never jumps
      const gather = eio(clamp01(pS / 0.3)); // fully formed by the hold
      const shatter = clamp01((pS - 0.62) / 0.3);
      const theta = Math.sin((time / 1000) * 0.35) * 0.28; // slow 3D turn of the mark
      const cs = Math.cos(theta); const sn = Math.sin(theta);
      const cx = w / 2; const cy = h / 2;
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = 1;

      const glow = ctx.createRadialGradient(cx, cy, M * 4, cx, cy, M * 40);
      glow.addColorStop(0, `rgba(20, 184, 166, ${0.14 * gather * (1 - shatter)})`);
      glow.addColorStop(1, 'rgba(20, 184, 166, 0)');
      ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < parts.length; i++) {
        const q = parts[i];
        // position of the formed mark for this particle, turned in 3D with perspective
        const X = (q.tx - 32) * M; const Y = (q.ty - 32) * M;
        const rx = X * cs; const rz = -X * sn;
        const persp = 1 / (1 - rz / (M * 90));
        const fx = cx + rx * persp; const fy = cy + Y * persp + Math.sin(time / 900 + q.seed) * (1 - gather) * 6;

        let x; let y; let alpha;
        if (shatter <= 0) {
          const g = gather;
          x = q.sx * (1 - g) + fx * g;
          y = q.sy * (1 - g) + fy * g;
          alpha = 0.3 + 0.7 * g;
        } else {
          const s = e3(shatter);
          x = fx + q.bx * M * 42 * s;
          y = fy + q.by * M * 42 * s + 200 * shatter * shatter;
          alpha = Math.max(0, 1 - shatter * 1.1);
        }

        // pointer: push nearby particles away, then spring back
        if (pointer) {
          const dx = x + q.ox - pointer.x; const dy = y + q.oy - pointer.y;
          const d2 = dx * dx + dy * dy; const R = 110;
          if (d2 < R * R) {
            const d = Math.sqrt(d2) || 1; const f = (1 - d / R) ** 2 * 2.4;
            q.vx += (dx / d) * f; q.vy += (dy / d) * f;
          }
        }
        q.vx += -q.ox * 0.07; q.vy += -q.oy * 0.07;
        q.vx *= 0.84; q.vy *= 0.84;
        q.ox += q.vx; q.oy += q.vy;
        const px = x + q.ox; const py = y + q.oy;
        if (alpha <= 0.01) continue;

        // fixed colours per kind, varied by alpha: no string work per particle per frame
        ctx.fillStyle = FILL[q.kind];
        ctx.globalAlpha = q.kind === 'spark' ? alpha : alpha * 0.9;
        ctx.fillRect(px, py, q.size * persp, q.size * persp);
      }
    };

    const loop = (time) => {
      draw(time);
      frame = running ? requestAnimationFrame(loop) : 0;
    };

    const onMove = (e) => {
      const r = box.getBoundingClientRect();
      pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onLeave = () => { pointer = null; };

    layout();
    if (reduce) { pS = 0.35; draw(0); return undefined; }
    const io = new IntersectionObserver(([entry]) => {
      running = entry.isIntersecting;
      if (running && !frame) frame = requestAnimationFrame(loop);
    }, { threshold: 0 });
    io.observe(box);
    const onResize = () => { layout(); draw(performance.now()); };
    window.addEventListener('resize', onResize);
    box.addEventListener('pointermove', onMove);
    box.addEventListener('pointerleave', onLeave);
    return () => {
      running = false;
      cancelAnimationFrame(frame);
      io.disconnect();
      window.removeEventListener('resize', onResize);
      box.removeEventListener('pointermove', onMove);
      box.removeEventListener('pointerleave', onLeave);
    };
  }, [height]);

  return (
    <div ref={boxRef} className="particle-scene particle-scene--logo" style={{ height }} role="img" aria-label={label}>
      <canvas ref={canvasRef} />
    </div>
  );
}
