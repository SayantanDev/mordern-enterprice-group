import mongoose, { Model, Schema } from 'mongoose';

export interface IIdempotencyKey {
  _id: string;
  userId?: number;
  method: string;
  path: string;
  status: 'IN_PROGRESS' | 'DONE';
  responseStatus?: number;
  responseBody?: unknown;
  createdAt: Date;
}

const idempotencyKeySchema = new Schema<IIdempotencyKey>(
  {
    _id: { type: String, required: true },
    userId: Number,
    method: { type: String, required: true },
    path: { type: String, required: true },
    status: { type: String, enum: ['IN_PROGRESS', 'DONE'], default: 'IN_PROGRESS' },
    responseStatus: Number,
    responseBody: Schema.Types.Mixed,
    createdAt: { type: Date, default: Date.now, expires: 300 },
  },
  { versionKey: false }
);

export const IdempotencyKey: Model<IIdempotencyKey> =
  (mongoose.models.IdempotencyKey as Model<IIdempotencyKey>) ||
  mongoose.model<IIdempotencyKey>('IdempotencyKey', idempotencyKeySchema, 'idempotency_keys');

export default IdempotencyKey;
