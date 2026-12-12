import mongoose, { Model, Schema } from 'mongoose';
import { base, BaseFields } from './plugins';

export interface IItem extends BaseFields {
  type: 'Product' | 'Accessories' | 'Service';
  name: string;
  code?: string;
  size?: string;
  category?: number;
  brand?: number;
  uom?: number;
  taxesId?: number;
  taxType?: string;
  hsnSac?: string;
  description?: string;
  openingStock: number;
  shopStock: number; 
  reorderQuantity: number;
  isInInventory: boolean;
  isAvailable: boolean;
  costPrice: number;
  costPriceType?: string;
  mrp: number;
  salesPrice: number;
  salesPriceType?: string;
  wholesalePrice: number;
  wholesaleType?: string;
}

const itemSchema = new Schema<IItem>({
  type: { type: String, enum: ['Product', 'Accessories', 'Service'], default: 'Product' },
  name: { type: String, required: true, trim: true, index: true },
  code: String,
  size: String,
  category: { type: Number, ref: 'ItemCategory' },
  brand: { type: Number, ref: 'ItemBrand' },
  uom: { type: Number, ref: 'Uom' },
  taxesId: Number,
  taxType: String,
  hsnSac: String,
  description: String,
  openingStock: { type: Number, default: 0 },
   shopStock: { type: Number, default: 0 },
  reorderQuantity: { type: Number, default: 0 },
  isInInventory: { type: Boolean, default: false },
  isAvailable: { type: Boolean, default: false },
  costPrice: { type: Number, default: 0 },
  costPriceType: String,
  mrp: { type: Number, default: 0 },
  salesPrice: { type: Number, default: 0 },
  salesPriceType: String,
  wholesalePrice: { type: Number, default: 0 },
  wholesaleType: String,
});
base(itemSchema);

export const Item: Model<IItem> =
  (mongoose.models.Item as Model<IItem>) || mongoose.model<IItem>('Item', itemSchema, 'items');

export default Item;
