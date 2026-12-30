// A calculation as a web address, so that it can be sent to somebody: ?test=logistic&effect=2&p0=0.2
// Only what differs from the defaults is written.
import { inputsSchema } from './model.ts';
import { DEFAULTS, type Inputs } from './power.ts';

const KEYS = Object.keys(DEFAULTS) as (keyof Inputs)[];

export function inputsToQuery(i: Inputs): string {
  const q = new URLSearchParams({ test: i.test });
  for (const k of KEYS) if (k !== 'test' && i[k] !== DEFAULTS[k]) q.set(k, String(i[k]));
  return q.toString();
}

/** The inputs in an address, or null when it names no test. Values that make no sense are left at their defaults. */
export function inputsFromQuery(query: string | URLSearchParams): Inputs | null {
  const q = new URLSearchParams(query);
  if (!q.has('test')) return null;
  const only = inputsSchema.safeParse({ test: q.get('test') });
  if (!only.success) return null;
  let out = only.data as Inputs;
  for (const k of KEYS) {
    const v = q.get(k);
    if (k === 'test' || v === null || v.trim() === '') continue;
    const r = inputsSchema.safeParse({ ...out, [k]: typeof DEFAULTS[k] === 'number' ? Number(v) : v });
    if (r.success) out = r.data as Inputs;
  }
  return out;
}
