import mongoose, { Model, Schema } from 'mongoose';

export interface ISyncLogResult {
  key?: string;
  target?: string;
  kind?: string;
  count?: number;
  total?: number;
  ms?: number;
  error?: string;
}

export interface ISyncLog {
  status: 'running' | 'success' | 'partial' | 'failed';
  startedAt: Date;
  finishedAt?: Date;
  only: string[];
  results: ISyncLogResult[];
}

const syncLogSchema = new Schema<ISyncLog>(
  {
    status: { type: String, enum: ['running', 'success', 'partial', 'failed'], default: 'running' },
    startedAt: { type: Date, default: Date.now },
    finishedAt: Date,
    only: [String],
    results: [
      {
        _id: false,
        key: String,
        target: String,
        kind: String,
        count: Number,
        total: Number,
        ms: Number,
        error: String,
      },
    ],
  },
  { collection: 'sync_logs' }
);

export const SyncLog: Model<ISyncLog> =
  (mongoose.models.SyncLog as Model<ISyncLog>) ||
  mongoose.model<ISyncLog>('SyncLog', syncLogSchema);

export default SyncLog;
