'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';

const SORTS = [
  { value: 'new', label: 'Newest first' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'discount', label: 'Biggest discount' },
];
const SIZES = ['S', 'M', 'L', 'XL', 'XXL'];
const selectClass =
  'h-9 rounded-md border border-input bg-white px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

/** Sort and size filters that update the URL, so results are shareable and the back button works. */
export function ListingFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('page');
    router.push(`${pathname}?${next.toString()}`);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">Size</span>
        <select
          className={selectClass}
          value={params.get('size') ?? ''}
          onChange={(e) => update('size', e.target.value)}
        >
          <option value="">Any</option>
          {SIZES.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">Sort</span>
        <select
          className={selectClass}
          value={params.get('sort') ?? 'new'}
          onChange={(e) => update('sort', e.target.value === 'new' ? '' : e.target.value)}
        >
          {SORTS.map((sort) => (
            <option key={sort.value} value={sort.value}>
              {sort.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
