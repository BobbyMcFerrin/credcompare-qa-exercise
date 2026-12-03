export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: options.method ?? (options.body === undefined ? 'GET' : 'POST'),
    headers: options.body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? `Request failed (${res.status})`, res.status, data.fields);
  return data as T;
}

export interface Meta {
  locations: { id: number; name: string }[];
  staff: { id: number; name: string; locationId: number }[];
  lenders: { id: number; name: string; tier: number; tierLabel: string }[];
  statuses: { value: string; label: string }[];
}

let metaPromise: Promise<Meta> | undefined;
export function getMeta(): Promise<Meta> {
  metaPromise ??= api<Meta>('/merchant/meta');
  return metaPromise;
}
