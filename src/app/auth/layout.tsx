import type { Metadata } from 'next';

// Sign-in and the sign-in callback are client pages; this layout keeps them out of search engines.
export const metadata: Metadata = {
  title: 'Sign in',
  robots: { index: false, follow: false },
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return children;
}
