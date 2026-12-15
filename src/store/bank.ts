import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import * as E from '../domain/engine';
import { createInitialState, STATE_VERSION } from '../domain/seed';
import type { BankState, Profile, Result, Settings } from '../domain/types';

export const STORAGE_KEY = 'velora-simulation-v1';

type Outcome = { ok: true; info?: Record<string, unknown> } | { ok: false; error: string };

interface Actions {
  /** Applies a pure engine operation; commits the resulting state atomically on success. */
  run: (op: (s: BankState) => Result) => Outcome;
  updateProfile: (patch: Partial<Profile>) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  markNotificationRead: (id: string) => void;
  markAllRead: () => void;
  clearNotifications: () => void;
  reset: () => void;
  tick: () => void;
}

export type BankStore = BankState & Actions;

function pickState(s: BankStore): BankState {
  const { run: _r, updateProfile: _u, updateSettings: _s, markNotificationRead: _m, markAllRead: _a, clearNotifications: _c, reset: _x, tick: _t, ...data } = s;
  return data;
}

export const useBank = create<BankStore>()(
  persist(
    (set, get) => ({
      ...createInitialState(),
      run: (op) => {
        let result: Result;
        try {
          result = op(pickState(get()));
        } catch (e) {
          console.error(e);
          return { ok: false, error: 'Une erreur inattendue est survenue. Aucune modification n’a été appliquée.' };
        }
        if (!result.ok) return result;
        set(result.state);
        return { ok: true, info: result.info };
      },
      updateProfile: (patch) => set((s) => ({ profile: { ...s.profile, ...patch } })),
      updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      markNotificationRead: (id) => set((s) => ({ notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)) })),
      markAllRead: () => set((s) => ({ notifications: s.notifications.map((n) => ({ ...n, read: true })) })),
      clearNotifications: () => set({ notifications: [] }),
      reset: () => set({ ...createInitialState() }),
      tick: () => {
        const cur = pickState(get());
        const next = E.applyAutoTransfers(cur);
        if (next !== cur) set(next);
      },
    }),
    {
      name: STORAGE_KEY,
      version: STATE_VERSION,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => pickState(s),
      // Unknown or older shapes are replaced by fresh demo data rather than risking an inconsistent ledger.
      migrate: () => createInitialState() as unknown as BankStore,
    },
  ),
);

/** Live balance helpers bound to the store. */
export const useBalance = (accountId: string) => useBank((s) => E.balanceOf(s, accountId));
export const useTotal = () => useBank((s) => E.totalBalance(s));
