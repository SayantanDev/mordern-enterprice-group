import { EventEmitter } from 'node:events';
import { mongoose } from '@/config/db';

export type RealtimeAction = 'create' | 'update' | 'delete' | 'restore';

export interface RealtimeEvent {
  collection: string;
  id?: string | number;
  action: RealtimeAction;
  actorId?: number;
  actorName?: string;
  at: string;
}

// support_tickets are private to whoever raised them, so they are not broadcast
const IGNORED_COLLECTIONS = new Set(['counters', 'synclogs', 'sync_logs', 'support_tickets']);

interface RealtimeState {
  emitter: EventEmitter;
  recentKeys: Map<string, number>;
  watchStarted: boolean;
  changeStream: { close?: () => Promise<void> } | null;
}

const g = globalThis as typeof globalThis & { __megRealtime?: RealtimeState };
if (!g.__megRealtime) {
  const emitter = new EventEmitter();
  emitter.setMaxListeners(500);
  g.__megRealtime = {
    emitter,
    recentKeys: new Map<string, number>(),
    watchStarted: false,
    changeStream: null,
  };
}

const state = g.__megRealtime;

function pruneRecent(now: number) {
  if (state.recentKeys.size < 200) return;
  for (const [k, ts] of state.recentKeys) {
    if (now - ts > 3000) state.recentKeys.delete(k);
  }
}

export function publishRealtime(
  input: Omit<RealtimeEvent, 'at'> & { at?: string },
  { dedupe = false }: { dedupe?: boolean } = {}
): void {
  if (!input.collection || IGNORED_COLLECTIONS.has(input.collection)) return;

  const now = Date.now();
  const key = `${input.collection}:${String(input.id ?? '')}:${input.action}`;
  const prevTs = state.recentKeys.get(key);
  if (dedupe && prevTs && now - prevTs < 1500) {
    return;
  }
  state.recentKeys.set(key, now);
  pruneRecent(now);

  const payload: RealtimeEvent = {
    ...input,
    at: input.at || new Date(now).toISOString(),
  };
  state.emitter.emit('change', payload);
}

export function subscribeRealtime(listener: (ev: RealtimeEvent) => void): () => void {
  state.emitter.on('change', listener);
  return () => {
    state.emitter.off('change', listener);
  };
}

export function ensureMongoChangeStream(): void {
  if (state.watchStarted) return;
  const db = mongoose.connection.db;
  if (!db) return;

  state.watchStarted = true;
  try {
    const stream = db.watch();
    state.changeStream = stream;

    stream.on('change', (change: Record<string, unknown>) => {
      const ns = (change.ns || {}) as { coll?: string };
      const collection = ns.coll;
      if (!collection || IGNORED_COLLECTIONS.has(collection)) return;

      const op = String(change.operationType || '');
      const docKey = (change.documentKey || {}) as { _id?: unknown };
      const updateDesc = (change.updateDescription || {}) as {
        updatedFields?: { isDeleted?: boolean };
      };
      const fullDoc = (change.fullDocument || {}) as { isDeleted?: boolean };

      let action: RealtimeAction = 'update';
      if (op === 'insert') action = 'create';
      else if (op === 'delete') action = 'delete';
      else if (op === 'update' || op === 'replace') {
        const deletedFlag = updateDesc.updatedFields?.isDeleted ?? fullDoc.isDeleted;
        action = deletedFlag ? 'delete' : 'update';
      } else {
        return;
      }

      const id =
        typeof docKey._id === 'number' || typeof docKey._id === 'string'
          ? docKey._id
          : undefined;

      publishRealtime({ collection, id, action }, { dedupe: true });
    });

    stream.on('error', () => {
      // Standalone MongoDB instances without replica set do not support watch().
      // Local publishRealtime() calls from controllers still deliver live events.
      state.watchStarted = false;
      state.changeStream = null;
      try {
        void stream.close()?.catch(() => {});
      } catch {
        // ignore close failure
      }
    });

    stream.on('close', () => {
      state.watchStarted = false;
      state.changeStream = null;
    });
  } catch {
    state.watchStarted = false;
    state.changeStream = null;
  }
}
