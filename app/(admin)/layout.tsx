import { Instrument_Sans } from 'next/font/google';

const adminFont = Instrument_Sans({ subsets: ['latin'], variable: '--font-admin' });

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${adminFont.variable} admin-theme min-h-screen bg-background text-foreground`}>{children}</div>
  );
}
