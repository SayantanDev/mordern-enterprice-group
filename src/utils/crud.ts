import { NextResponse } from 'next/server';
import type { HydratedDocument, Model, PopulateOptions } from 'mongoose';
import { notFound, conflict, escapeRx, dateRange } from './http';
import { withApi, type ApiContext, type RouteOptions } from './route';
import { publishRealtime } from './realtime';

export interface CrudOptions<T = Record<string, unknown>, TMethods = object> {
  search?: string[];
  filters?: string[];
  dateField?: string;
  populate?: PopulateOptions | PopulateOptions[];
  sort?: Record<string, 1 | -1>;
  prepare?: (
    body: Record<string, unknown>,
    ctx: ApiContext,
    existingDoc?: HydratedDocument<T, TMethods>
  ) => Promise<Record<string, unknown>> | Record<string, unknown>;
  afterSave?: (
    doc: HydratedDocument<T, TMethods>,
    ctx: ApiContext,
    before?: Record<string, unknown>
  ) => Promise<void> | void;
  extraQuery?: (q: Record<string, string>) => Record<string, unknown>;
}

export interface CrudController<T = Record<string, unknown>, TMethods = object> {
  list: (ctx: ApiContext) => Promise<Record<string, unknown>>;
  get: (ctx: ApiContext) => Promise<HydratedDocument<T, TMethods>>;
  create: (ctx: ApiContext) => Promise<NextResponse>;
  update: (ctx: ApiContext) => Promise<HydratedDocument<T, TMethods>>;
  remove: (ctx: ApiContext) => Promise<{ message: string; id: unknown }>;
  restore: (ctx: ApiContext) => Promise<HydratedDocument<T, TMethods>>;
  buildQuery: (q: Record<string, string>) => Record<string, unknown>;
  load: (id: string | number) => Promise<HydratedDocument<T, TMethods>>;
}

/**
 * Builds list/get/create/update/remove/restore handlers for a Mongoose model.
 */
export function crud<T = Record<string, unknown>, TQueryHelpers = object, TMethods = object>(
  TargetModel: Model<T, TQueryHelpers, TMethods>,
  opts: CrudOptions<T, TMethods> = {}
): CrudController<T, TMethods> {
  const { search = [], filters = [], dateField, populate, sort = { _id: -1 }, prepare, afterSave, extraQuery } = opts;

  const buildQuery = (q: Record<string, string>) => {
    const query: Record<string, unknown> = q.includeDeleted === 'true' ? {} : { isDeleted: { $ne: true } };
    for (const f of filters) {
      if (q[f] === undefined || q[f] === '') continue;
      const v = q[f];
      query[f] = v === 'true' ? true : v === 'false' ? false : /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v;
    }
    if (q.search && search.length) {
      const rx = new RegExp(escapeRx(q.search), 'i');
      const orClauses: Record<string, unknown>[] = search.map((f) => ({ [f]: rx }));
      if (/^\d+$/.test(q.search)) orClauses.push({ _id: Number(q.search) });
      query.$or = orClauses;
    }
    if (dateField) {
      const r = dateRange(q.from, q.to);
      if (r) query[dateField] = r;
    }
    if (extraQuery) {
      const extra = extraQuery(q);
      if (extra && Object.keys(extra).length > 0) {
        return { $and: [query, extra] };
      }
    }
    return query;
  };

  const list = async (ctx: ApiContext) => {
    const q = ctx.query;
    const hasSearch = Boolean(q.search && q.search.trim());
    const fetchAll = String(q.limit || '').toLowerCase() === 'all' || hasSearch;
    const page = fetchAll ? 1 : Math.max(Number(q.page) || 1, 1);
    const limit = fetchAll ? 0 : Math.min(Math.max(Number(q.limit) || 20, 1), 10000);
    let sortSpec: Record<string, 1 | -1> = sort;
    if (q.sort) {
      sortSpec = {};
      String(q.sort)
        .split(',')
        .forEach((f) => {
          sortSpec[f.replace(/^-/, '')] = f.startsWith('-') ? -1 : 1;
        });
    }
    const query = buildQuery(q);
    const cursor = TargetModel.find(query as Record<string, never>).sort(sortSpec);
    if (!fetchAll) {
      cursor.skip((page - 1) * limit).limit(limit);
    }
    if (q.fields) cursor.select(String(q.fields).split(',').join(' '));
    if (populate && q.populate === '1') cursor.populate(populate);
    const [data, total] = await Promise.all([
      cursor.lean({ virtuals: true }) as unknown as Promise<Record<string, unknown>[]>,
      TargetModel.countDocuments(query as Record<string, never>),
    ]);
    data.forEach((d) => (d.id = d._id));
    return {
      total,
      page,
      limit: fetchAll ? total : limit,
      pages: fetchAll ? 1 : Math.ceil(total / limit),
      data,
    };
  };

  const load = async (id: string | number): Promise<HydratedDocument<T, TMethods>> => {
    let q = TargetModel.findById(Number(id));
    if (populate) q = q.populate(populate);
    const doc = await q;
    if (!doc) throw notFound(TargetModel.modelName);
    return doc as HydratedDocument<T, TMethods>;
  };

  const get = async (ctx: ApiContext) => load(ctx.params.id);

  const create = async (ctx: ApiContext) => {
    let body: Record<string, unknown> = { ...ctx.body };
    delete body._id;
    delete body.id;
    delete body._expectedUpdatedAt;
    delete body.expectedUpdatedAt;
    if (prepare) body = await prepare(body, ctx);
    const doc = new TargetModel({ ...body, addedBy: ctx.user?._id });
    await doc.save();
    if (afterSave) await afterSave(doc as HydratedDocument<T, TMethods>, ctx);
    const docId = (doc as unknown as { _id: number })._id;
    const out = afterSave ? await load(docId) : doc;
    publishRealtime({
      collection: TargetModel.collection.name,
      id: docId,
      action: 'create',
      actorId: ctx.user?._id,
      actorName: ctx.user?.fullName || ctx.user?.username,
    });
    return NextResponse.json(out, { status: 201 });
  };

  const update = async (ctx: ApiContext) => {
    const doc = await TargetModel.findById(Number(ctx.params.id));
    if (!doc) throw notFound(TargetModel.modelName);
    const before = doc.toObject() as Record<string, unknown>;
    let body: Record<string, unknown> = { ...ctx.body };
    const expectedUpdatedAt = body._expectedUpdatedAt ?? body.expectedUpdatedAt;
    ['_id', 'id', 'addedBy', 'createdAt', 'updatedAt', '_expectedUpdatedAt', 'expectedUpdatedAt'].forEach(
      (k) => delete body[k]
    );

    const expectedTs = (doc as unknown as { updatedAt?: Date }).updatedAt;
    if (expectedUpdatedAt) {
      const expectedMs = new Date(String(expectedUpdatedAt)).getTime();
      const currentMs = expectedTs ? new Date(expectedTs).getTime() : NaN;
      if (Number.isFinite(expectedMs) && Number.isFinite(currentMs) && expectedMs !== currentMs) {
        throw conflict(
          'This record was updated by another user while you were editing. Reload the latest data before saving.',
          { code: 'CONFLICT', currentUpdatedAt: expectedTs }
        );
      }
    }

    if (prepare) body = await prepare(body, ctx, doc as HydratedDocument<T, TMethods>);

    let savedDoc: HydratedDocument<T, TMethods>;
    if (expectedUpdatedAt && expectedTs) {
      // Atomic compare-and-swap on updatedAt closes even sub-millisecond concurrent ties
      const swapped = (await TargetModel.findOneAndUpdate(
        { _id: Number(ctx.params.id), updatedAt: expectedTs } as unknown as Record<string, never>,
        { $set: body } as unknown as Record<string, never>,
        { new: true, runValidators: true }
      )) as HydratedDocument<T, TMethods> | null;

      if (!swapped) {
        throw conflict(
          'This record was updated by another user while you were editing. Reload the latest data before saving.',
          { code: 'CONFLICT' }
        );
      }
      savedDoc = swapped;
    } else {
      doc.set(body);
      await doc.save();
      savedDoc = doc as HydratedDocument<T, TMethods>;
    }

    if (afterSave) await afterSave(savedDoc, ctx, before);
    const docId = (savedDoc as unknown as { _id: number })._id;
    publishRealtime({
      collection: TargetModel.collection.name,
      id: docId,
      action: 'update',
      actorId: ctx.user?._id,
      actorName: ctx.user?.fullName || ctx.user?.username,
    });
    return afterSave ? await load(docId) : savedDoc;
  };

  // Soft delete, like the portal (is_deleted flag). ?hard=true removes it permanently.
  const remove = async (ctx: ApiContext) => {
    const doc = await TargetModel.findById(Number(ctx.params.id));
    if (!doc) throw notFound(TargetModel.modelName);
    const before = doc.toObject() as Record<string, unknown>;
    if (ctx.query.hard === 'true') await doc.deleteOne();
    else {
      (doc as unknown as { isDeleted: boolean }).isDeleted = true;
      await doc.save();
    }
    if (afterSave) await afterSave(doc as HydratedDocument<T, TMethods>, ctx, before);
    const docId = (doc as unknown as { _id: unknown })._id;
    publishRealtime({
      collection: TargetModel.collection.name,
      id: typeof docId === 'number' || typeof docId === 'string' ? docId : undefined,
      action: 'delete',
      actorId: ctx.user?._id,
      actorName: ctx.user?.fullName || ctx.user?.username,
    });
    return { message: `${TargetModel.modelName} deleted`, id: docId };
  };

  const restore = async (ctx: ApiContext) => {
    const doc = await TargetModel.findByIdAndUpdate(Number(ctx.params.id), { isDeleted: false }, { new: true });
    if (!doc) throw notFound(TargetModel.modelName);
    if (afterSave) await afterSave(doc as HydratedDocument<T, TMethods>, ctx);
    const docId = (doc as unknown as { _id: number })._id;
    publishRealtime({
      collection: TargetModel.collection.name,
      id: docId,
      action: 'restore',
      actorId: ctx.user?._id,
      actorName: ctx.user?.fullName || ctx.user?.username,
    });
    return doc as HydratedDocument<T, TMethods>;
  };

  return { list, get, create, update, remove, restore, buildQuery, load };
}

export function crudCollectionHandlers<T, TMethods>(c: CrudController<T, TMethods>, opts: RouteOptions = {}) {
  return {
    GET: withApi(c.list, opts),
    POST: withApi(c.create, opts),
  };
}

export function crudItemHandlers<T, TMethods>(c: CrudController<T, TMethods>, opts: RouteOptions = {}) {
  return {
    GET: withApi<{ id: string }>(c.get, opts),
    PUT: withApi<{ id: string }>(c.update, opts),
    PATCH: withApi<{ id: string }>(c.update, opts),
    DELETE: withApi<{ id: string }>(c.remove, opts),
  };
}

export function crudRestoreHandler<T, TMethods>(c: CrudController<T, TMethods>, opts: RouteOptions = {}) {
  return {
    POST: withApi<{ id: string }>(c.restore, opts),
  };
}
