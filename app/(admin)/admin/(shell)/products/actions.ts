'use server';

import { runAction } from '@/lib/actions';
import {
  addProductImageCore,
  createProductCore,
  moveProductImageCore,
  type ProductInput,
  removeProductImageCore,
  saveCategoryCore,
  saveSizeChartCore,
  setProductStatusCore,
  updateProductCore,
} from '@/lib/catalog/manage';
import { saveUpload } from '@/lib/media/storage';
import { GuardError } from '@/lib/users/guards';

export async function createProduct(input: ProductInput) {
  return runAction('catalog:manage', (ctx) => createProductCore(ctx, input));
}

export async function updateProduct(input: ProductInput & { id: string }) {
  return runAction('catalog:manage', (ctx) => updateProductCore(ctx, input));
}

export async function setProductStatus(input: { id: string; status: 'active' | 'draft' | 'archived' }) {
  return runAction('catalog:manage', (ctx) => setProductStatusCore(ctx, input));
}

/** Upload one photo (multipart form: productId, file). */
export async function uploadProductImage(formData: FormData) {
  return runAction('catalog:manage', async (ctx) => {
    const productId = String(formData.get('productId') ?? '');
    const file = formData.get('file');
    if (!(file instanceof File) || file.size === 0) throw new GuardError('Choose a photo to upload.');
    const { url } = await saveUpload(file);
    return addProductImageCore(ctx, { productId, url, alt: '' });
  });
}

export async function removeProductImage(input: { imageId: string }) {
  return runAction('catalog:manage', (ctx) => removeProductImageCore(ctx, input));
}

export async function moveProductImage(input: { imageId: string; direction: 'up' | 'down' }) {
  return runAction('catalog:manage', (ctx) => moveProductImageCore(ctx, input));
}

export async function saveCategory(input: { id?: string; name: string; isActive: boolean; sortOrder: number }) {
  return runAction('catalog:manage', (ctx) => saveCategoryCore(ctx, input));
}

export async function saveSizeChart(input: {
  id?: string;
  name: string;
  unit: 'in' | 'cm';
  columns: string[];
  rows: Record<string, string>[];
  howToMeasure: string;
}) {
  return runAction('catalog:manage', (ctx) => saveSizeChartCore(ctx, input));
}
