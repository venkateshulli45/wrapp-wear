'use client';

import { SignInForm } from './sign-in-form';
import { SignUpForm } from './sign-up-form';

// Task 7 adds the guest-cart merge here (afterSignIn), shared by both forms.
export function StoreSignInForm() {
  return <SignInForm />;
}

export function StoreSignUpForm() {
  return <SignUpForm />;
}
