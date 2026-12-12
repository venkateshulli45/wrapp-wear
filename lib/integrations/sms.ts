/** SMS sending, for mobile login codes later. No provider is chosen yet (spec: SMS later). */
export type SmsProvider = { send(to: string, message: string): Promise<void> };

export const noopSmsProvider: SmsProvider = {
  async send(to, message) {
    if (process.env.NODE_ENV !== 'production') console.info(`[sms:noop] to ${to}: ${message}`);
  },
};
