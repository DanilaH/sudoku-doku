// Vite transforms syntax, but these built-ins are absent from old Android WebViews.
export function lastItem<T>(items: readonly T[]): T | undefined {
  return items[items.length - 1];
}

export function hasOwn(value: object, key: PropertyKey): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

// Local game identifiers only. No account credentials or authentication tokens.
let sequence = 0;
export function newGameId(): string {
  try {
    if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  } catch {
    // A restricted WebView may still support getRandomValues.
  }

  const bytes = new Uint8Array(16);
  try {
    crypto.getRandomValues(bytes);
  } catch {
    // Preserve uniqueness within this launch even when the fallback RNG repeats.
    for (let i = 0; i < 12; i++) bytes[i] = Math.random() * 256;
    new DataView(bytes.buffer).setUint32(12, ++sequence);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}
