import {validateState,type State} from '../core/game';
import {Native,isAndroid} from './native';
export interface Storage {
  read(): Promise<string | null>;
  write(value: string): Promise<void>;
  // A profile store changes epochs after a successful switch or cloud merge.
  readonly epoch?: number;
  writeSnapshot?(value: string, epoch: number): Promise<void>;
  afterValidatedRead?(raw: string): void;
}
export class BrowserStorage implements Storage {
 private db:Promise<IDBDatabase>;
 constructor(){this.db=new Promise((resolve,reject)=>{const r=indexedDB.open('sudoku-doku',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Закройте другую вкладку игры и обновите страницу.'))})}
 async read(){const db=await this.db;return new Promise<string|null>((resolve,reject)=>{const t=db.transaction('state','readonly'),r=t.objectStore('state').get('root');r.onsuccess=()=>resolve(r.result??null);r.onerror=()=>reject(r.error)})}
 async write(value:string){const db=await this.db;return new Promise<void>((resolve,reject)=>{const t=db.transaction('state','readwrite');t.objectStore('state').put(value,'root');t.oncomplete=()=>resolve();t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error??Error('Save aborted'))})}
}
export const nativeStorage:Storage={read:async()=>(await Native.read()).value,write:async value=>Native.write({value})};
export function defaultStorage(){return isAndroid()?nativeStorage:new BrowserStorage()}

type Snapshot = { revision: number; raw: string };
type PendingSave = {
  snapshot: Snapshot;
  resolve: () => void;
  reject: (reason: unknown) => void;
};

/** One writer for the lifetime of a local profile. Only complete states can
 * replace a pending write. Callers wait for the snapshot that superseded theirs. */
export class SaveQueue {
  private latest?: Snapshot;
  private tail: Promise<void> = Promise.resolve();
  private failed = false;
  private pending: PendingSave | null = null;
  private draining = false;
  private readonly epoch: number;

  constructor(private storage: Storage) {
    this.epoch = storage.epoch ?? 0;
  }

  async load() {
    if (this.draining) throw Error('Write in progress');
    const raw = await this.storage.read();
    if (raw === null) return null;
    const state = validateState(JSON.parse(raw));
    if (!this.latest) this.latest = { revision: state.revision, raw: JSON.stringify(state) };
    return state;
  }

  async save(s: State) {
    return this.saveLocal(validateState(s));
  }

  /** Capture the bytes before yielding. No caller-owned objects enter the queue. */
  saveLocal(s: State): Promise<void> {
    try {
      if ((this.storage.epoch ?? 0) !== this.epoch) throw Error('Profile changed');
      const revision = s.revision;
      if (!Number.isSafeInteger(revision) || revision < 0) throw Error('Invalid revision');
      if (this.latest && revision < this.latest.revision) throw Error('Stale revision');
      const snapshot = { revision, raw: JSON.stringify(s) };
      if (revision === this.latest?.revision) {
        if (snapshot.raw !== this.latest.raw) throw Error('Conflicting revision');
        // Share the in-flight or successful write. Only retry the same bytes after failure.
        if (!this.failed) return this.tail;
      }
      this.latest = snapshot;
      this.failed = false;
      if (this.pending) {
        this.pending.snapshot = snapshot;
      } else {
        this.tail = new Promise<void>((resolve, reject) => {
          this.pending = { snapshot, resolve, reject };
        });
      }
      if (!this.draining) {
        this.draining = true;
        queueMicrotask(() => { void this.drain(); });
      }
      return this.tail;
    } catch (error) {
      return Promise.reject(error);
    }
  }

  private async drain() {
    while (this.pending) {
      const batch = this.pending;
      this.pending = null;
      try {
        const raw = batch.snapshot.raw;
        if (this.storage.writeSnapshot) await this.storage.writeSnapshot(raw, this.epoch);
        else await this.storage.write(raw);
        batch.resolve();
      } catch (error) {
        if (this.latest === batch.snapshot) this.failed = true;
        batch.reject(error);
      }
    }
    this.draining = false;
  }

  flush() { return this.tail; }
}
