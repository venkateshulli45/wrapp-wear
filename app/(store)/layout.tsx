import { Figtree, Fraunces } from 'next/font/google';
import { CartProvider } from '@/components/store/cart/cart-provider';
import { StoreFooter } from '@/components/store/footer';
import { StoreHeader } from '@/components/store/header';
import { Splash } from '@/components/store/splash';
import { cartCount } from '@/lib/cart/core';
import { getCustomer } from '@/lib/customer-auth';

const storeFont = Figtree({ subsets: ['latin'], variable: '--font-store' });
const displayFont = Fraunces({ subsets: ['latin'], variable: '--font-display', style: ['normal', 'italic'] });

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const customer = await getCustomer();
  const count = customer ? await cartCount(customer.id) : 0;
  return (
    <div
      className={`${storeFont.variable} ${displayFont.variable} store-theme flex min-h-screen flex-col bg-background`}
    >
      <CartProvider signedIn={Boolean(customer)} initialCount={count}>
        <Splash />
        <StoreHeader />
        <div className="flex-1">{children}</div>
        <StoreFooter />
      </CartProvider>
    </div>
  );
}
