'use client';

import { mergeGuestCartAfterSignIn } from '@/components/store/cart/cart-provider';
import { SignInForm } from './sign-in-form';
import { SignUpForm } from './sign-up-form';

/** Both forms move a guest's browser cart into the account straight after signing in. */
export function StoreSignInForm() {
  return <SignInForm afterSignIn={mergeGuestCartAfterSignIn} />;
}

export function StoreSignUpForm() {
  return <SignUpForm afterSignIn={mergeGuestCartAfterSignIn} />;
}
