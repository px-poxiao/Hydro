import { useEffect, useState } from 'react';

/** Re-render on an interval. Useful for countdowns. */
export function useNow(interval = 1000, active = true): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), interval);
    return () => window.clearInterval(timer);
  }, [interval, active]);

  return now;
}
