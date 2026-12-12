import { Figtree, Fraunces } from 'next/font/google';
import { StoreFooter } from '@/components/store/footer';
import { StoreHeader } from '@/components/store/header';
import { Splash } from '@/components/store/splash';

const storeFont = Figtree({ subsets: ['latin'], variable: '--font-store' });
const displayFont = Fraunces({ subsets: ['latin'], variable: '--font-display', style: ['normal', 'italic'] });

export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={`${storeFont.variable} ${displayFont.variable} store-theme flex min-h-screen flex-col bg-background`}
    >
      <Splash />
      <StoreHeader />
      <div className="flex-1">{children}</div>
      <StoreFooter />
    </div>
  );
}
