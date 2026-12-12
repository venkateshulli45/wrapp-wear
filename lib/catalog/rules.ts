/** URL slug: lowercase letters and digits joined by single hyphens, at most 80 characters. */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
}

/** Why a product can't go on the store yet; empty when it can be published. */
export function publishProblems(product: {
  imageCount: number;
  pricePaise: number;
  mrpPaise: number;
  description: string;
  variants: { isActive: boolean; stockQty: number }[];
}): string[] {
  const problems: string[] = [];
  if (product.imageCount < 1) problems.push('Add at least one photo.');
  if (product.pricePaise <= 0) problems.push('Set a selling price.');
  else if (product.pricePaise > product.mrpPaise) problems.push('The selling price can’t be more than the MRP.');
  if (!product.description.trim()) problems.push('Write a description.');
  if (!product.variants.some((variant) => variant.isActive && variant.stockQty > 0)) {
    problems.push('Add stock for at least one size.');
  }
  return problems;
}
