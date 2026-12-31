import { validateState } from '../core/game';
import type { Storage } from './storage';

const key = 'sudoku-doku-v1';
const prefix = 'sudoku-local-gzip-v1:';
type WebStore = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

// This is a lossless envelope around the entire local vault, including inactive
// profiles, unlike the platform's optional per-account cloud representation.
async function unpack(raw: string | null) {
  if (raw === null || !raw.startsWith(prefix)) return raw;
  const bytes = Uint8Array.from(atob(raw.slice(prefix.length)), c => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

async function store(target: WebStore, raw: string) {
  try {
    target.setItem(key, raw);
    return raw;
  } catch (error) {
    if (!(error instanceof Error) || error.name !== 'QuotaExceededError' ||
        typeof CompressionStream !== 'function' || typeof DecompressionStream !== 'function') {
      throw error;
    }
  }
  // A failed setItem leaves the confirmed snapshot untouched. Only use the
  // compressed form on quota pressure so ordinary saves stay backwards readable.
  const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  const chunks = [];
  for (let i = 0; i < bytes.length; i += 8192) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
  }
  const packed = prefix + btoa(chunks.join(''));
  target.setItem(key, packed);
  return packed;
}

// While the SDK is unavailable, keep the identity of the exact vault from
// which offline edits started. A logout changes the active slot, so a revision
// comparison alone cannot distinguish that case from two unrelated accounts.
async function fingerprint(raw: string) {
  try {
    if (!globalThis.crypto?.subtle) return undefined;
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
    return btoa(String.fromCharCode(...new Uint8Array(bytes)));
  } catch {
    // A restricted browser may not expose Web Crypto. Keep local play available.
    return undefined;
  }
}

// Both copies are device-local. Compare revisions only within one profile
// with identical inactive slots. Cloud revisions are not device clocks.
async function offlineAhead(local: string, sdk: string) {
  try {
    const a = JSON.parse(local), b = JSON.parse(sdk);
    if (a.format !== b.format) return false;
    if (a.format === 'profiles-v1') {
      if (typeof a.offlineBase === 'string') {
        if (a.offlineBase !== await fingerprint(sdk)) return false;
        validateState(b.profiles[b.active]);
        return true;
      }
      if (a.active !== b.active || typeof a.active !== 'string') return false;
      const { [a.active]: localSlot, ...localOther } = a.profiles;
      const { [b.active]: sdkSlot, ...sdkOther } = b.profiles;
      if (JSON.stringify(localOther) !== JSON.stringify(sdkOther)) return false;
      return validateState(localSlot).revision > validateState(sdkSlot).revision;
    }
    return validateState(a).revision > validateState(b).revision;
  } catch {
    // A malformed or future copy must not authorize replacing the other.
    return false;
  }
}

/** Choose the SDK store once per boot. Never let a late SDK response replace
 * a session that already started on the legacy key. */
export class YandexStorage implements Storage {
  private active?: WebStore;
  private legacyMirror?: WebStore;
  private migrateTo?: WebStore;
  private offlineBase?: string;

  private async legacyRead(raw: string | null) {
    const value = await unpack(raw);
    if (value !== null) {
      const vault = JSON.parse(value);
      if (vault?.format === 'profiles-v1') {
        this.offlineBase = typeof vault.offlineBase === 'string'
          ? vault.offlineBase : await fingerprint(value);
      }
    }
    return value;
  }

  constructor(private sdkStore?: WebStore) {}

  async read() {
    let sdkRaw: string | null = null;
    try {
      sdkRaw = this.sdkStore?.getItem(key) ?? null;
      this.active = this.sdkStore;
    } catch {
      // A restricted bridge can expose getStorage but reject reads.
      this.active = undefined;
    }
    let legacy: WebStore | undefined;
    let localRaw: string | null = null;
    try {
      const browser = window.localStorage;
      localRaw = browser.getItem(key);
      legacy = browser;
    } catch (error) {
      if (!this.active) throw error;
    }

    if (!this.active || this.active === legacy) {
      this.active = legacy;
      return this.active === this.sdkStore ? unpack(localRaw) : this.legacyRead(localRaw);
    }
    const canonical = await unpack(sdkRaw);
    if (localRaw !== null && legacy && localRaw !== sdkRaw) {
      let local: string | null = null;
      try { local = await unpack(localRaw); }
      catch (e) { if (canonical === null) throw e; }
      if (local !== null && (canonical === null || await offlineAhead(local, canonical))) {
        // Delay migration until the active slot has passed validation.
        this.migrateTo = this.active;
        this.active = legacy;
        const vault = JSON.parse(local);
        if (vault?.format === 'profiles-v1' && typeof vault.offlineBase === 'string') {
          this.offlineBase = vault.offlineBase;
          delete vault.offlineBase;
          return JSON.stringify(vault);
        }
        return local;
      }
    }
    // Distinct pre-existing snapshots may belong to different accounts.
    // Leave an unrelated legacy copy untouched rather than guessing at a merge.
    if (localRaw === null || localRaw === sdkRaw) this.legacyMirror = legacy;
    return canonical;
  }

  afterValidatedRead(raw: string) {
    const target = this.migrateTo;
    if (!target) return;
    this.migrateTo = undefined;
    try {
      target.setItem(key, raw);
      this.legacyMirror = this.active;
      this.active = target;
      if (this.offlineBase) {
        this.offlineBase = undefined;
        try { this.legacyMirror?.setItem(key, raw); } catch { /* SDK migration succeeded. */ }
      }
    } catch {
      // Continue writing to the old key on an unavailable/read-only SDK.
    }
  }

  async write(raw: string): Promise<void> {
    if (!this.active) throw Error('Storage not initialized');
    let stored: string;
    try {
      if (this.offlineBase) {
        const vault = JSON.parse(raw);
        if (vault.format === 'profiles-v1') raw = JSON.stringify({ ...vault, offlineBase: this.offlineBase });
      }
      stored = await store(this.active, raw);
    } catch (error) {
      // A bridge may allow reads but reject writes. Never switch to or
      // overwrite an unrelated browser profile after a failed SDK operation.
      const fallback = this.legacyMirror;
      if (!fallback) throw error;
      const sdkRaw = this.active.getItem(key);
      const localRaw = fallback.getItem(key);
      if (localRaw !== null && localRaw !== sdkRaw) throw error;
      await this.legacyRead(sdkRaw);
      this.active = fallback;
      this.legacyMirror = undefined;
      return this.write(raw);
    }
    // getStorage can return a wrapper around the same localStorage. Do not
    // double-write it, and never let an optional offline copy block a save.
    try {
      if (this.legacyMirror && this.legacyMirror.getItem(key) !== stored) {
        this.legacyMirror.setItem(key, stored);
      }
    } catch { /* The primary setItem already succeeded. */ }
  }
}
