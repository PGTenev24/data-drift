'use client';

import { useNow } from './useConfig';

/** „1:05:09“ или „05:09“. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Оставащото време до `endAt` по сървърния часовник, обновявано всяка секунда. */
export function useCountdown(endAt: string | null) {
  const now = useNow(1000);
  const remainingMs = endAt ? new Date(endAt).getTime() - now.getTime() : 0;
  return {
    remainingMs,
    text: formatCountdown(remainingMs),
    minutesLeft: Math.max(0, Math.ceil(remainingMs / 60_000)),
    done: remainingMs <= 0,
  };
}
