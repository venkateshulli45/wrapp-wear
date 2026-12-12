import Link from 'next/link';
import { cn } from '@/lib/utils';

const LINKS = [
  { href: '/admin/products', label: 'Products' },
  { href: '/admin/products/categories', label: 'Categories' },
  { href: '/admin/products/size-charts', label: 'Size charts' },
];

export function CatalogTabs({ active }: { active: string }) {
  return (
    <nav aria-label="Catalog" className="mb-5 flex gap-1 border-b">
      {LINKS.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          aria-current={active === link.href ? 'page' : undefined}
          className={cn(
            '-mb-px border-b-2 px-3 py-2 text-sm',
            active === link.href
              ? 'border-primary font-medium'
              : 'border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
