import type { ApiContract, ApiErrorBody, ApiRouteKey } from '@/types/api';

/** Грешката, която вижда браузърът: от API-то или „няма връзка“ (NETWORK). */
export interface ClientError {
  code: ApiErrorBody['error']['code'] | 'NETWORK';
  messageKey: ApiErrorBody['error']['messageKey'] | 'errors.NETWORK';
  fields?: ApiErrorBody['error']['fields'];
}

export type ClientResult<T> = { ok: true; data: T } | { ok: false; status: number; error: ClientError };

type Params = Record<string, string>;

interface CallOptions<K extends ApiRouteKey> {
  params?: Params;
  query?: ApiContract[K]['query'];
  body?: ApiContract[K]['body'];
  signal?: AbortSignal;
}

const NETWORK_ERROR: ClientError = { code: 'NETWORK', messageKey: 'errors.NETWORK' };

/** Типизирана заявка към API-то: api('POST /api/sessions', { body }) → { ok, data | error }. */
export async function api<K extends ApiRouteKey>(
  route: K,
  opts: CallOptions<K> = {},
): Promise<ClientResult<ApiContract[K]['response']>> {
  const [method, template] = route.split(' ') as [string, string];
  let path = template.replace(/:(\w+)/g, (_, name: string) => encodeURIComponent(opts.params?.[name] ?? ''));
  if (opts.query) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(opts.query as Record<string, unknown>)) {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    }
    const s = qs.toString();
    if (s) path += `?${s}`;
  }

  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: opts.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: opts.signal,
      credentials: 'same-origin',
      cache: 'no-store',
    });
  } catch {
    return { ok: false, status: 0, error: NETWORK_ERROR };
  }

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // празно тяло
  }
  if (res.ok) return { ok: true, data: data as ApiContract[K]['response'] };
  const err = (data as ApiErrorBody | null)?.error;
  return { ok: false, status: res.status, error: err ?? { code: 'INTERNAL', messageKey: 'errors.INTERNAL' } };
}

/**
 * UUID за idempotencyKey (randomUUID липсва по HTTP на някои телефони).
 * Вика се и при сървърното рендиране (useRef(newKey())), където няма `window` — там проверката
 * за сигурен контекст се пропуска, а не хвърля ReferenceError.
 */
export function newKey(): string {
  const secure = typeof window === 'undefined' || window.isSecureContext;
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto && secure) return crypto.randomUUID();
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}
