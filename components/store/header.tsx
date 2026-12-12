import { Heart, Search } from 'lucide-react';
import Link from 'next/link';
import { StoreBrand } from '@/components/store/brand';
import { CartButton } from '@/components/store/cart-button';
import { ProfileMenu } from '@/components/store/profile-menu';
import { getCustomer } from '@/lib/customer-auth';

function SearchBox({ className }: { className?: string }) {
  return (
    <form action="/products" role="search" className={className}>
      <label className="relative block">
        <span className="sr-only">Search Wrrap Wear</span>
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <input
          name="q"
          type="search"
          placeholder="Search shirts, kurtis, fabrics…"
          className="h-10 w-full rounded-lg border border-input bg-muted/60 pr-3 pl-9 text-sm outline-none transition-colors focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/20"
        />
      </label>
    </form>
  );
}

export async function StoreHeader() {
  const customer = await getCustomer();
  return (
    <header className="sticky top-0 z-40 border-b bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:h-16 sm:gap-6">
        <StoreBrand />
        <SearchBox className="hidden flex-1 sm:block sm:max-w-xl" />
        <nav aria-label="Your shopping" className="ml-auto flex items-center gap-1">
          <Link href="/wishlist" aria-label="Wishlist" className="rounded-full p-2 hover:bg-muted">
            <Heart className="size-5" />
          </Link>
          <CartButton />
          <ProfileMenu signedIn={Boolean(customer)} name={customer?.name ?? null} />
        </nav>
      </div>
      <div className="px-4 pb-2 sm:hidden">
        <SearchBox />
      </div>
    </header>
  );
}
