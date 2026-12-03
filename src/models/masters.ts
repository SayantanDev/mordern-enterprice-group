import mongoose, { Model, Schema, SchemaDefinition } from 'mongoose';
import { base, BaseFields } from './plugins';

function simple<T>(name: string, collection: string, fields: SchemaDefinition): Model<T & BaseFields> {
  if (mongoose.models[name]) return mongoose.models[name] as Model<T & BaseFields>;
  const s = new Schema(fields);
  base(s);
  return mongoose.model<T & BaseFields>(name, s, collection);
}

export interface IItemCategory extends BaseFields {
  name: string;
  description?: string;
}
export const ItemCategory = simple<IItemCategory>('ItemCategory', 'item_categories', {
  name: { type: String, required: true, trim: true },
  description: String,
});

export interface IItemBrand extends BaseFields {
  name: string;
  description?: string;
  isAvailable: boolean;
}
export const ItemBrand = simple<IItemBrand>('ItemBrand', 'item_brands', {
  name: { type: String, required: true, trim: true },
  description: String,
  isAvailable: { type: Boolean, default: true },
});

export interface IExpenseCategory extends BaseFields {
  name: string;
  description?: string;
  isActive: boolean;
}
export const ExpenseCategory = simple<IExpenseCategory>('ExpenseCategory', 'expense_categories', {
  name: { type: String, required: true, trim: true },
  description: String,
  isActive: { type: Boolean, default: true },
});

export interface IUom extends BaseFields {
  name: string;
  shortName?: string;
  description?: string;
}
export const Uom = simple<IUom>('Uom', 'uoms', {
  name: { type: String, required: true, trim: true },
  shortName: String,
  description: String,
});

export interface IStaff extends BaseFields {
  name: string;
}
// "Staff / Cutter" — workers assigned to sales invoices
export const Staff = simple<IStaff>('Staff', 'staff', {
  name: { type: String, required: true, trim: true },
});

export interface IReferredBy extends BaseFields {
  name: string;
  mobile?: string;
  address?: string;
}
export const ReferredBy = simple<IReferredBy>('ReferredBy', 'referred_by', {
  name: { type: String, required: true, trim: true },
  mobile: String,
  address: String,
});

export interface IEmployee extends BaseFields {
  firstName: string;
  middleName?: string;
  lastName?: string;
  email?: string;
  mobile?: string;
  dob?: Date;
  hireDate?: Date;
  address?: string;
}
export const Employee = simple<IEmployee>('Employee', 'employees', {
  firstName: { type: String, required: true },
  middleName: String,
  lastName: String,
  email: String,
  mobile: String,
  dob: Date,
  hireDate: Date,
  address: String,
});
