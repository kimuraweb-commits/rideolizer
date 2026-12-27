import React, { useEffect, useState } from 'react';

const POLL_MS = 5000;
const TIMEOUT_MS = 3500;

async function probeConnection(): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch('/api/health', { signal: controller.signal, cache: 'no-store' });
    if (!res.ok) return false;
    const data = await res.json();
    return data?.database === 'connected';
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export const ConnectionDot: React.FC = () => {
  const [online, setOnline] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timer = 0;

    const tick = async () => {
      const next = await probeConnection();
      if (!cancelled) setOnline(next);
      if (!cancelled) timer = window.setTimeout(() => { void tick(); }, POLL_MS);
    };

    void tick();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <span
      className="inline-block h-3 w-3 shrink-0 rounded-full border-[2px] border-black"
      style={{ background: online ? '#22c55e' : '#ef4444' }}
      title={online ? 'Kapcsolat él' : 'Kapcsolat áll'}
      aria-label={online ? 'Kapcsolat él' : 'Kapcsolat áll'}
      role="status"
    />
  );
};
