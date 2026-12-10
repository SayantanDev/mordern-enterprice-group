import mongoose, { Model, Schema } from 'mongoose';

export interface CounterDoc {
  _id: string;
  seq: number;
}

const counterSchema = new Schema<CounterDoc>(
  { _id: String, seq: Number },
  { versionKey: false }
);

// Auto-increment counters. Each model keeps the portal's numeric id as _id,
// and new records continue from the highest existing id.
export const Counter: Model<CounterDoc> =
  (mongoose.models.Counter as Model<CounterDoc>) ||
  mongoose.model<CounterDoc>('Counter', counterSchema, 'counters');

export async function nextSeq<T>(name: string, TargetModel?: Model<T>): Promise<number> {
  let c = await Counter.findOneAndUpdate({ _id: name }, { $inc: { seq: 1 } }, { new: true });
  if (!c) {
    const last = TargetModel
      ? await TargetModel.findOne({}, { _id: 1 }).sort({ _id: -1 }).lean<{ _id?: number } | null>()
      : null;
    c = await Counter.findOneAndUpdate(
      { _id: name },
      { $max: { seq: last ? Number(last._id) : 0 } },
      { upsert: true, new: true }
    );
    c = await Counter.findOneAndUpdate({ _id: name }, { $inc: { seq: 1 } }, { new: true });
  } else if (TargetModel && (await TargetModel.exists({ _id: c.seq }))) {
    const last = await TargetModel.findOne({}, { _id: 1 })
      .sort({ _id: -1 })
      .lean<{ _id?: number } | null>();
    const nextVal = Math.max(Number(last?._id || 0), c.seq) + 1;
    c = await Counter.findOneAndUpdate(
      { _id: name },
      { $max: { seq: nextVal } },
      { upsert: true, new: true }
    );
    return nextVal;
  }
  return c!.seq;
}

export interface BaseFields {
  _id: number;
  id?: number;
  addedBy?: number;
  isDeleted: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

// Shared fields and behavior for every entity.
export function base<T, TModel, TMethods>(
  schema: Schema<T, TModel, TMethods>,
  { counter }: { counter?: string } = {}
): void {
  (schema as unknown as Schema<BaseFields>).add({
    _id: Number,
    addedBy: { type: Number, ref: 'User' },
    isDeleted: { type: Boolean, default: false, index: true },
  });
  schema.set('timestamps', true);
  schema.set('versionKey', false);
  schema.set('toJSON', {
    virtuals: true,
    transform: (_doc, ret: Record<string, unknown>) => {
      ret.id = ret._id;
      delete ret.passwordHash;
      return ret;
    },
  });
  schema.pre('save', async function () {
    const doc = this as unknown as { isNew: boolean; _id?: number; constructor: Model<unknown> };
    if (doc.isNew && (doc._id === undefined || doc._id === null)) {
      const ctor = doc.constructor;
      doc._id = await nextSeq(counter || ctor.collection.name, ctor);
    }
  });
}
