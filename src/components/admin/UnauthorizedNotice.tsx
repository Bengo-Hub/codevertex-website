'use client';

import Link from 'next/link';
import { ShieldOff } from 'lucide-react';
import { useAuthStore } from '@/lib/store/auth-store';
import { adminHomeFor } from '@/lib/auth/admin-nav';

/**
 * Access Denied. Someone with some admin pages (an instructor) reached one their role does not
 * open, so they are offered their own start page; someone with none is told to use an admin
 * account.
 */
export function UnauthorizedNotice() {
  const user = useAuthStore((s) => s.user);
  const home = adminHomeFor(user);
  return (
    <div className="min-h-full flex items-center justify-center bg-background py-16">
      <div className="text-center max-w-sm px-4">
        <div className="flex justify-center mb-4">
          <div className="w-16 h-16 rounded-2xl bg-destructive/10 flex items-center justify-center">
            <ShieldOff className="h-8 w-8 text-destructive" />
          </div>
        </div>
        <h1 className="text-2xl font-bold text-foreground mb-2">Access Denied</h1>
        <p className="text-muted-foreground text-sm mb-6">
          {home
            ? 'Your role does not include this page. The pages you can use are in the menu.'
            : 'You do not have permission to access the admin area. Please sign in with an admin account.'}
        </p>
        <Link
          href={home ?? '/'}
          className="inline-block px-6 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
        >
          {home ? 'Go to my admin home' : 'Back to Home'}
        </Link>
      </div>
    </div>
  );
}
