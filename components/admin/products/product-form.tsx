'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { createProduct, updateProduct } from '@/app/(admin)/admin/(shell)/products/actions';
import { Section, TextField } from '@/components/admin/settings/fields';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { ProductInput, VariantInput } from '@/lib/catalog/manage';
import { formatINR } from '@/lib/format';
import { rupeesToPaise } from '@/lib/money';
import { discountPercent } from '@/lib/pricing';

const selectClass =
  'h-9 w-full rounded-md border border-input bg-card px-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export function ProductForm({
  productId,
  initial,
  categories,
  sizeCharts,
}: {
  productId?: string;
  initial: ProductInput;
  categories: { id: string; name: string }[];
  sizeCharts: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [values, setValues] = useState<ProductInput>(initial);
  const [pending, startTransition] = useTransition();
  const set = <K extends keyof ProductInput>(key: K, value: ProductInput[K]) =>
    setValues((current) => ({ ...current, [key]: value }));
  const setVariant = (index: number, patch: Partial<VariantInput>) =>
    set(
      'variants',
      values.variants.map((variant, i) => (i === index ? { ...variant, ...patch } : variant)),
    );

  const mrp = rupeesToPaise(values.mrpRupees);
  const price = rupeesToPaise(values.priceRupees);
  const off = mrp && price ? discountPercent(mrp, price) : 0;
  const totalStock = values.variants.filter((v) => v.isActive).reduce((sum, v) => sum + (v.stockQty || 0), 0);

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      if (productId) {
        const result = await updateProduct({ id: productId, ...values });
        if (!result.ok) return void toast.error(result.error);
        toast.success('Product saved');
        router.refresh();
      } else {
        const result = await createProduct(values);
        if (!result.ok) return void toast.error(result.error);
        toast.success('Draft created. Add photos, then publish.');
        router.push(`/admin/products/${result.data.id}`);
      }
    });
  }

  return (
    <form method="post" onSubmit={onSubmit} className="rounded-lg border bg-card p-6">
      <Section title="Basics" description="What customers see first on the product card.">
        <TextField
          id="name"
          label="Product name"
          required
          value={values.name}
          onChange={(e) => set('name', e.target.value)}
          placeholder="Coastal Linen Shirt"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="category">Category</Label>
            <select
              id="category"
              className={selectClass}
              value={values.categoryId ?? ''}
              onChange={(e) => set('categoryId', e.target.value || null)}
            >
              <option value="">No category</option>
              {categories.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="sizeChart">Size chart</Label>
            <select
              id="sizeChart"
              className={selectClass}
              value={values.sizeChartId ?? ''}
              onChange={(e) => set('sizeChartId', e.target.value || null)}
            >
              <option value="">No size chart</option>
              {sizeCharts.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex flex-wrap gap-6">
          <div className="flex items-center gap-2">
            <Checkbox
              id="isNewArrival"
              checked={values.isNewArrival}
              onCheckedChange={(checked) => set('isNewArrival', checked === true)}
            />
            <Label htmlFor="isNewArrival" className="font-normal">
              Show in New Arrivals
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="isBestSeller"
              checked={values.isBestSeller}
              onCheckedChange={(checked) => set('isBestSeller', checked === true)}
            />
            <Label htmlFor="isBestSeller" className="font-normal">
              Show in Best Sellers
            </Label>
          </div>
        </div>
      </Section>

      <Section title="Price" description="Customers see the selling price, the MRP crossed out and the % off.">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id="mrp"
            label="MRP"
            prefix="₹"
            inputMode="decimal"
            required
            value={values.mrpRupees}
            onChange={(e) => set('mrpRupees', e.target.value)}
            placeholder="1999"
          />
          <TextField
            id="price"
            label="Selling price"
            prefix="₹"
            inputMode="decimal"
            required
            value={values.priceRupees}
            onChange={(e) => set('priceRupees', e.target.value)}
            placeholder="1499"
          />
        </div>
        {price ? (
          <p className="text-sm" aria-live="polite">
            Shown as <span className="font-semibold">{formatINR(price)}</span>
            {mrp && mrp > price ? (
              <>
                {' '}
                <span className="text-muted-foreground line-through">{formatINR(mrp)}</span>{' '}
                <span className="font-medium text-[var(--success)]">{off}% off</span>
              </>
            ) : null}
          </p>
        ) : null}
      </Section>

      <Section
        title="Sizes and stock"
        description={`Sold-out sizes show greyed out on the store. ${totalStock} in stock in total.`}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted-foreground text-xs">
                <th className="pb-2 font-medium">Size</th>
                <th className="pb-2 font-medium">In stock</th>
                <th className="pb-2 font-medium">Own price (optional)</th>
                <th className="pb-2 font-medium">On sale</th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody>
              {values.variants.map((variant, index) => (
                <tr key={variant.id ?? `new-${index}`}>
                  <td className="py-1 pr-2">
                    <Input
                      aria-label="Size"
                      value={variant.size}
                      onChange={(e) => setVariant(index, { size: e.target.value })}
                      className="h-8 w-20"
                    />
                  </td>
                  <td className="py-1 pr-2">
                    <Input
                      aria-label={`Stock for size ${variant.size}`}
                      type="number"
                      min={0}
                      value={variant.stockQty}
                      onChange={(e) =>
                        setVariant(index, { stockQty: Math.max(0, Math.floor(Number(e.target.value) || 0)) })
                      }
                      className="h-8 w-24"
                    />
                  </td>
                  <td className="py-1 pr-2">
                    <Input
                      aria-label={`Price for size ${variant.size}`}
                      inputMode="decimal"
                      placeholder="Same as above"
                      value={variant.priceOverrideRupees ?? ''}
                      onChange={(e) => setVariant(index, { priceOverrideRupees: e.target.value })}
                      className="h-8 w-32"
                    />
                  </td>
                  <td className="py-1 pr-2">
                    <Checkbox
                      aria-label={`Sell size ${variant.size}`}
                      checked={variant.isActive}
                      onCheckedChange={(checked) => setVariant(index, { isActive: checked === true })}
                    />
                  </td>
                  <td className="py-1 text-right">
                    {variant.id ? null : (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={`Remove size ${variant.size}`}
                        onClick={() =>
                          set(
                            'variants',
                            values.variants.filter((_, i) => i !== index),
                          )
                        }
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-fit"
          onClick={() =>
            set('variants', [...values.variants, { size: '', stockQty: 0, isActive: true, priceOverrideRupees: '' }])
          }
        >
          <Plus className="size-4" />
          Add a size
        </Button>
      </Section>

      <Section title="Details" description="Shown under the price on the product page.">
        <div className="grid gap-2">
          <Label htmlFor="description">Description</Label>
          <Textarea
            id="description"
            rows={4}
            value={values.description}
            onChange={(e) => set('description', e.target.value)}
            placeholder="Relaxed fit, breathable linen for Vizag summers."
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="fabric">Fabric</Label>
          <Textarea
            id="fabric"
            rows={2}
            value={values.fabricDetails}
            onChange={(e) => set('fabricDetails', e.target.value)}
            placeholder="100% linen, 160 GSM"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="washCare">Wash and care</Label>
          <Textarea
            id="washCare"
            rows={2}
            value={values.washCare}
            onChange={(e) => set('washCare', e.target.value)}
            placeholder="Machine wash cold, dry in shade"
          />
        </div>
      </Section>

      <Section title="Tax and shipping" description="For invoices and Delhivery's weight slab.">
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            id="hsn"
            label="HSN code"
            value={values.hsnCode}
            onChange={(e) => set('hsnCode', e.target.value)}
            placeholder="6205"
          />
          <TextField
            id="gst"
            label="GST"
            suffix="%"
            type="number"
            min={0}
            max={28}
            value={values.gstRate}
            onChange={(e) => set('gstRate', Math.floor(Number(e.target.value) || 0))}
          />
          <TextField
            id="weight"
            label="Packed weight"
            suffix="g"
            type="number"
            min={1}
            value={values.weightGrams}
            onChange={(e) => set('weightGrams', Math.floor(Number(e.target.value) || 0))}
          />
        </div>
      </Section>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="submit" disabled={pending}>
          {pending ? 'Saving…' : productId ? 'Save product' : 'Create draft'}
        </Button>
      </div>
    </form>
  );
}
