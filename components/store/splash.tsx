'use client';

import { useEffect, useState } from 'react';

/** Brand logo first, then the shop (brief). Once per browser session; skipped for reduced motion. */
export function Splash() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || sessionStorage.getItem('ww-splash')) return;
    sessionStorage.setItem('ww-splash', '1');
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), 900);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) return null;
  return (
    <div aria-hidden className="fixed inset-0 z-[100] flex items-center justify-center bg-primary">
      <span className="splash-mark font-display text-5xl text-white italic sm:text-6xl">Wrrap Wear</span>
    </div>
  );
}
