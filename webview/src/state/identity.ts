/**
 * Follows individual elements of a sequence between steps, so a swap can be
 * shown as two cells trading places rather than two labels changing.
 */

export interface TrackedSequence {
  keys: number[];
  values: any[];
  nextKey: number;
}

function same(a: any, b: any): boolean {
  return a === b || (typeof a === 'object' && JSON.stringify(a) === JSON.stringify(b));
}

export function trackSequence(previous: TrackedSequence | null, values: any[]): TrackedSequence {
  let nextKey = previous?.nextKey ?? 0;
  if (!previous) {
    return { keys: values.map(() => nextKey++), values, nextKey };
  }

  const old = previous.values;
  const shared = Math.min(old.length, values.length);
  let prefix = 0;
  while (prefix < shared && same(old[prefix], values[prefix])) prefix++;
  let suffix = 0;
  while (
    suffix < shared - prefix &&
    same(old[old.length - 1 - suffix], values[values.length - 1 - suffix])
  ) {
    suffix++;
  }

  const keys: number[] = new Array(values.length).fill(-1);
  for (let i = 0; i < prefix; i++) keys[i] = previous.keys[i];
  for (let i = 1; i <= suffix; i++) keys[values.length - i] = previous.keys[old.length - i];

  const unclaimed = new Set<number>();
  for (let i = prefix; i < old.length - suffix; i++) unclaimed.add(i);
  const claim = (index: number, from: number) => {
    keys[index] = previous.keys[from];
    unclaimed.delete(from);
  };

  const middle = values.slice(prefix, values.length - suffix).map((_, i) => i + prefix);
  for (const i of middle) if (unclaimed.has(i) && same(old[i], values[i])) claim(i, i);
  for (const i of middle) {
    if (keys[i] !== -1) continue;
    const from = [...unclaimed].find((j) => same(old[j], values[i]));
    if (from !== undefined) claim(i, from);
  }
  // Whatever is left was overwritten in place, or is new.
  for (const i of middle) {
    if (keys[i] !== -1) continue;
    if (old.length === values.length && unclaimed.has(i)) claim(i, i);
    else keys[i] = nextKey++;
  }
  return { keys, values, nextKey };
}
