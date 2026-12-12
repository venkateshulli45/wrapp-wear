// Minimal types for Cashfree's browser SDK (the package ships none).
declare module '@cashfreepayments/cashfree-js' {
  export type CashfreeCheckoutOptions = {
    paymentSessionId: string;
    redirectTarget?: '_self' | '_blank' | '_top' | '_modal';
  };
  export type Cashfree = { checkout(options: CashfreeCheckoutOptions): Promise<unknown> };
  export function load(options: { mode: 'sandbox' | 'production' }): Promise<Cashfree | null>;
}
