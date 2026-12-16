// Highlight number that counts from zero to the value the first time it appears (docs/09, section 7): up to 600 ms,
// no loop, once per key for the page's lifetime. With reduced motion, or already seen, it appears final.
// The screen reader gets only the final text.
import { useEffect, useState } from 'preact/hooks';

const seen = new Set<string>();
const DURATION_MS = 600;

function reduced(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function CountUp(p: { id: string; value: number; render: (v: number) => string }) {
  const animate = !seen.has(p.id) && !reduced() && p.value > 0;
  const [v, setV] = useState(animate ? 0 : p.value);
  useEffect(() => {
    seen.add(p.id);
    if (!animate) return;
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / DURATION_MS);
      setV(Math.round(p.value * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <span class="num">
      <span aria-hidden="true">{p.render(v)}</span>
      <span class="sr-only">{p.render(p.value)}</span>
    </span>
  );
}
