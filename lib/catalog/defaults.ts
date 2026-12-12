import type { ProductInput } from './manage';

/** Starting values for forms; plain module so server pages and client forms can both use them. */

export const DEFAULT_SIZES = ['S', 'M', 'L', 'XL', 'XXL'];

export function emptyProductInput(): ProductInput {
  return {
    name: '',
    categoryId: null,
    sizeChartId: null,
    description: '',
    fabricDetails: '',
    washCare: '',
    mrpRupees: '',
    priceRupees: '',
    isNewArrival: true,
    isBestSeller: false,
    hsnCode: '',
    gstRate: 5,
    weightGrams: 400,
    variants: DEFAULT_SIZES.map((size) => ({ size, stockQty: 0, isActive: true, priceOverrideRupees: '' })),
  };
}

export type SizeChartValue = {
  id?: string;
  name: string;
  unit: 'in' | 'cm';
  columns: string[];
  rows: Record<string, string>[];
  howToMeasure: string;
};

export const NEW_SIZE_CHART: SizeChartValue = {
  name: '',
  unit: 'in',
  columns: ['Size', 'Chest', 'Length', 'Shoulder'],
  rows: DEFAULT_SIZES.map((size) => ({ Size: size, Chest: '', Length: '', Shoulder: '' })),
  howToMeasure: '',
};
