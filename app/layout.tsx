import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { ImpersonationBanner } from '@/components/impersonation-banner';
import { ThemeProvider } from '@/components/theme-provider';
import { Toaster } from '@/components/ui/sonner';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

// Change these per project.
const APP_NAME = 'Wrrap Wear';

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: 'Premium clothing from Visakhapatnam, delivered to your door.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <ImpersonationBanner />
          {children}
          <Toaster richColors />
        </ThemeProvider>
      </body>
    </html>
  );
}
