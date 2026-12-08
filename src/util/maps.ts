/**
 * Small Map helpers used across the model, input and constraint code.
 * Generic: they know nothing about courses or schedules.
 */

/**
 * Map lookup for a key that must be there. Used where the key comes from
 * validated input or a Problem built from it, so a miss is a bug (an id
 * got past validation), and it fails loudly instead of carrying on with a
 * guess. Checks for undefined, so stored values like 0 or "" are fine.
 */
export function mustGet<K, V>(map: ReadonlyMap<K, V>, key: K): V {
  const value = map.get(key);
  if (value === undefined) throw new Error(`unknown id "${String(key)}" (validation should have caught this)`);
  return value;
}

/** Appends to the list stored under `key`, starting the list if needed. */
export function addTo<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}
