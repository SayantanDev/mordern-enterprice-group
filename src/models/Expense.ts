import mongoose, { Model, Schema } from 'mongoose';
import { base, BaseFields } from './plugins';

export interface IExpense extends BaseFields {
  category: number;
  categoryName?: string;
  amount: number;
  expenseDate: Date;
  remarks?: string;
  addedByName?: string;
}

const expenseSchema = new Schema<IExpense>({
  category: { type: Number, ref: 'ExpenseCategory', required: true, index: true },
  categoryName: String,
  amount: { type: Number, required: true },
  expenseDate: { type: Date, default: Date.now, index: true },
  remarks: String,
  addedByName: String,
});
base(expenseSchema);

export const Expense: Model<IExpense> =
  (mongoose.models.Expense as Model<IExpense>) ||
  mongoose.model<IExpense>('Expense', expenseSchema, 'expenses');

export default Expense;
