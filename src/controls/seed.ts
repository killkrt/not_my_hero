/**
 * The seed of the map, chosen by the Player in the address bar: `?seed=1234`.
 * A seed is a whole number from 0 to 4294967295; any other text is turned
 * into one, always the same for the same text.
 *
 * With no seed in the address, a new one is drawn and written into the
 * address bar, so that reloading or sharing the address gives the same map.
 */
export function chooseSeed(): number {
  const address = new URL(window.location.href);
  const text = address.searchParams.get('seed')?.trim();
  if (text) return seedFromText(text);

  // Outside the Simulation, so the browser's random source is fine here.
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  address.searchParams.set('seed', String(seed));
  window.history.replaceState(null, '', address);
  return seed;
}

function seedFromText(text: string): number {
  if (/^\d+$/.test(text)) {
    const value = Number(text);
    if (value <= 0xffffffff) return value;
  }
  // FNV-1a hash.
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  }
  return hash >>> 0;
}
