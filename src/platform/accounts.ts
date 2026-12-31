import type {Storage} from './storage';
import {initialState,validateState,type State} from '../core/game';
import {decodeProfile,encodeProfile,mergeProfiles} from '../core/profile';
import {hasOwn} from '../core/compat';
export interface Account {id:string;name?:string}
export interface AccountAdapter {
 readonly available:boolean;
 /** Interactive only after explicit user action. Never prompt from startup/sync. */
 account(interactive:boolean):Promise<Account|null>;
 read(accountId:string):Promise<string|null>;
 write(accountId:string,value:string):Promise<void>;
}
export const guestAccount:AccountAdapter={available:false,account:async()=>null,read:async()=>null,write:async()=>{throw Error('Облако недоступно')}};
interface Vault {
  format: 'profiles-v1';
  active: string;
  // Inactive profiles can come from newer builds. Never decode, migrate or
  // overwrite an inactive slot until the player chooses that account.
  profiles: Record<string, unknown>;
}

export class ProfileStorage implements Storage {
  private vault: Vault = { format: 'profiles-v1', active: 'guest', profiles: {} };
  private initialized = false;
  private writing = false;
  private generation = 0;
  constructor(private base: Storage) {}

  get accountId() { return this.vault.active === 'guest' ? null : this.vault.active; }
  get epoch() { return this.generation; }

  async read() {
    if (!this.initialized) {
      const raw = await this.base.read();
      if (raw !== null) {
        const value = JSON.parse(raw);
        if (value?.format === 'profiles-v1') {
          if (typeof value.active !== 'string' || !value.active ||
              !value.profiles || typeof value.profiles !== 'object' ||
              Array.isArray(value.profiles) || !hasOwn(value.profiles, value.active)) {
            throw Error('Corrupt profiles');
          }
          value.profiles[value.active] = validateState(value.profiles[value.active]);
          this.vault = value;
        } else {
          this.vault.profiles.guest = validateState(value);
        }
        this.base.afterValidatedRead?.(raw);
      }
      this.initialized = true;
    }
    const state = this.vault.profiles[this.vault.active];
    return state ? JSON.stringify(state) : null;
  }

  private existing(id: string) {
    return hasOwn(this.vault.profiles, id)
      ? validateState(this.vault.profiles[id]) : initialState();
  }

  private replaceActive(state: State): Vault {
    return { ...this.vault, profiles: { ...this.vault.profiles, [this.vault.active]: state } };
  }

  /** A cloud merge establishes a new authoritative baseline. */
  async write(value: string) {
    await this.commit(this.replaceActive(validateState(JSON.parse(value))), true);
  }

  /** Internal queue only. Its serialized bytes are already detached from React. */
  async writeSnapshot(raw: string, epoch: number) {
    if (this.epoch !== epoch) throw Error('Profile changed');
    await this.commit(this.replaceActive(JSON.parse(raw)), false, raw);
  }

  private async commit(next: Vault, rebase: boolean, snapshot?: string) {
    if (this.writing) throw Error('Another profile write is active');
    this.writing = true;
    try {
      // Keep a single guest readable by versions before accounts.
      const onlyGuest = next.active === 'guest' && Object.keys(next.profiles).length === 1;
      const raw = onlyGuest ? snapshot ?? JSON.stringify(next.profiles.guest) : JSON.stringify(next);
      await this.base.write(raw);
      this.vault = next;
      if (rebase) this.generation++;
    } finally {
      this.writing = false;
    }
  }

  async connect(id: string, remote: State | null, name?: string) {
    if (!id || id === 'guest') throw Error('Invalid account ID');
    const local = this.existing(id);
    let state = remote ? mergeProfiles(local, remote) : local;
    if (this.vault.active === 'guest' && hasOwn(this.vault.profiles, 'guest')) {
      state = mergeProfiles(this.existing('guest'), state);
    }
    if (!state.profile) state.profile = { name: name?.slice(0, 32) || 'Игрок', updatedAt: Date.now() };
    const profiles = { ...this.vault.profiles, [id]: state };
    // Guest progress is transferred only once, atomically with the account switch.
    if (this.vault.active === 'guest') profiles.guest = initialState();
    await this.commit({ ...this.vault, active: id, profiles }, true);
    return state;
  }

  async disconnect() {
    const state = this.existing('guest');
    await this.commit({
      ...this.vault, active: 'guest', profiles: { ...this.vault.profiles, guest: state },
    }, true);
    return state;
  }
}

export async function fetchProfile(adapter:AccountAdapter,id:string){const raw=await adapter.read(id);return raw?decodeProfile(raw):null}
export async function pushProfile(adapter:AccountAdapter,id:string,state:State){await adapter.write(id,await encodeProfile(state))}
