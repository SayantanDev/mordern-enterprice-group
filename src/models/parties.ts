import mongoose, { HydratedDocument, Model, Schema } from 'mongoose';
import bcrypt from 'bcryptjs';
import { base, BaseFields } from './plugins';

// ---------- Customer ----------
export interface ICustomer extends BaseFields {
  name: string;
  mobile?: string;
  email?: string;
  address?: string;
  type: 'CASH' | 'CREDIT';
  creditLimit: number;
  creditNote: number;
  balance: number;
  ledgerRemarks?: string;
}

const customerSchema = new Schema<ICustomer>({
  name: { type: String, required: true, trim: true, index: true },
  mobile: { type: String, trim: true, index: true },
  email: String,
  address: String,
  type: { type: String, enum: ['CASH', 'CREDIT'], default: 'CASH' },
  creditLimit: { type: Number, default: 0 },
  creditNote: { type: Number, default: 0 },
  balance: { type: Number, default: 0 }, // outstanding = invoices payable - payments (kept in sync by services/billing)
  ledgerRemarks: String, // history of ledgers moved to or from this customer
});
base(customerSchema);
export const Customer: Model<ICustomer> =
  (mongoose.models.Customer as Model<ICustomer>) ||
  mongoose.model<ICustomer>('Customer', customerSchema, 'customers');

// ---------- Supplier ----------
export interface ISupplier extends BaseFields {
  name: string;
  mobile?: string;
  email?: string;
  address?: string;
  gstin?: string;
  balance: number;
}

const supplierSchema = new Schema<ISupplier>({
  name: { type: String, required: true, trim: true, index: true },
  mobile: String,
  email: String,
  address: String,
  gstin: String,
  balance: { type: Number, default: 0 },
});
base(supplierSchema);
export const Supplier: Model<ISupplier> =
  (mongoose.models.Supplier as Model<ISupplier>) ||
  mongoose.model<ISupplier>('Supplier', supplierSchema, 'suppliers');

// ---------- User (login accounts) ----------
export const ACCESS = [
  'DASHBOARD',
  'ITEM',
  'SALES',
  'PAYMENT IN',
  'SALES RETURN',
  'CREDIT NOTES',
  'MONEY RECEIPT',
  'QUOTATION',
  'CUSTOMER',
  'REFERRED BY',
  'PURCHASE',
  'PURCHASE PAYMENT',
  'PURCHASE RETURN',
  'SUPPLIER',
  'EXPENSE',
  'REPORT',
  'STAFF CUTTER',
] as const;

export type AccessArea = (typeof ACCESS)[number];

export interface IUser extends BaseFields {
  empId?: string;
  fullName: string;
  username: string;
  passwordHash?: string;
  contactNo?: string;
  role: string;
  employeeType?: 'SHOP' | 'GODOWN';
  roleId?: number;
  permissionType: 'ALL' | 'CUSTOM';
  access: string[];
  isActive: boolean;
  mustResetPassword: boolean;
}

export interface IUserMethods {
  setPassword(pw: string): Promise<void>;
  checkPassword(pw: string): Promise<boolean>;
  can(area: string): boolean;
}

export type UserModelType = Model<IUser, object, IUserMethods> & {
  ACCESS: readonly string[];
};

export type UserDocument = HydratedDocument<IUser, IUserMethods>;

const userSchema = new Schema<IUser, UserModelType, IUserMethods>({
  empId: String,
  fullName: { type: String, required: true },
  username: { type: String, required: true, unique: true, trim: true },
  passwordHash: { type: String, select: false },
  contactNo: String,
  role: { type: String, default: 'STAFF' }, // ADMIN, MANAGER, SALES, ...
  employeeType: { type: String, enum: ['SHOP', 'GODOWN'] },
  roleId: Number,
  permissionType: { type: String, enum: ['ALL', 'CUSTOM'], default: 'ALL' },
  access: [{ type: String, enum: [...ACCESS] }],
  isActive: { type: Boolean, default: true },
  mustResetPassword: { type: Boolean, default: false },
});
base(userSchema);
userSchema.methods.setPassword = async function (pw: string) {
  this.passwordHash = await bcrypt.hash(pw, 12);
  this.mustResetPassword = false;
};
userSchema.methods.checkPassword = async function (pw: string) {
  return this.passwordHash ? bcrypt.compare(pw, this.passwordHash) : false;
};
userSchema.methods.can = function (area: string) {
  return this.role === 'ADMIN' || this.permissionType === 'ALL' || this.access.includes(area);
};

const existingUserModel = mongoose.models.User;
const existingAccessEnum = (
  existingUserModel?.schema.path('access') as unknown as {
    caster?: { enumValues?: string[] };
  }
)?.caster?.enumValues;
if (
  existingUserModel &&
  (!existingUserModel.schema.path('employeeType') ||
    !existingAccessEnum?.includes('DASHBOARD'))
) {
  delete mongoose.models.User;
}

const CompiledUser =
  (mongoose.models.User as UserModelType) ||
  mongoose.model<IUser, UserModelType>('User', userSchema, 'users');
CompiledUser.ACCESS = ACCESS;
export const User: UserModelType = CompiledUser;

// ---------- Company (single settings document, _id = 1) ----------
export interface ICompany extends BaseFields {
  name?: string;
  state?: string;
  address?: string;
  phone?: string;
  phone2?: string;
  email?: string;
  gstin?: string;
  isdCode?: string;
  logo?: string;
  headerContent?: string;
  terms?: string;
  purchasePrefix?: string;
  purchaseSequence: number;
  salesPrefix: string;
  salesSequence: number;
  bank?: {
    name?: string;
    accountDetails?: string;
    branch?: string;
    ifsc?: string;
  };
}

const companySchema = new Schema<ICompany>({
  name: String,
  state: String,
  address: String,
  phone: String,
  phone2: String,
  email: String,
  gstin: String,
  isdCode: String,
  logo: String,
  headerContent: String,
  terms: String,
  purchasePrefix: String,
  purchaseSequence: { type: Number, default: 0 },
  salesPrefix: { type: String, default: 'ME' },
  salesSequence: { type: Number, default: 0 },
  bank: { name: String, accountDetails: String, branch: String, ifsc: String },
});
base(companySchema);
export const Company: Model<ICompany> =
  (mongoose.models.Company as Model<ICompany>) ||
  mongoose.model<ICompany>('Company', companySchema, 'company');
