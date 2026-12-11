'use client';

import Link from 'next/link';
import { AdminPageHeader } from './AdminPageHeader';
import { AdminDashboard } from './AdminDashboard';
import { TeachingDashboard } from './TeachingDashboard';
import { useAuthStore } from '@/lib/store/auth-store';
import { ADMIN_NAV_ITEMS } from '@/lib/auth/admin-nav';
import { digitikaPerm, hasBypassRole, hasDigitikaPermission } from '@/lib/digitika-rbac-catalog';

/**
 * The admin home, built from the signed-in person's permissions. Each section has its own API
 * guarded by the same permission, so hiding a section is never the only protection:
 *   business (dashboard.view): enrollments, revenue, leads and installments;
 *   teaching (classroom.view): courses, learners, progress, unanswered questions, badges.
 * Someone with neither gets the list of pages their role opens.
 */
export function RoleDashboard() {
  const user = useAuthStore((s) => s.user);
  const bypass = hasBypassRole(user?.roles, user?.is_platform_owner, user?.tenant_slug);
  const can = (module: string, action: 'view' | 'manage' = 'view') => bypass || hasDigitikaPermission(user?.permissions, digitikaPerm(module, action));

  const business = can('dashboard');
  const teaching = can('classroom');
  const now = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const firstName = (user?.fullName ?? user?.name ?? '').split(' ')[0];

  const pages = ADMIN_NAV_ITEMS.filter((i) => !i.open && (bypass || hasDigitikaPermission(user?.permissions, i.permission)));

  return (
    <div className="max-w-6xl mx-auto space-y-10">
      <AdminPageHeader title={firstName ? `Welcome, ${firstName}` : 'Dashboard'} description={now} />

      {teaching && (
        <section>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground mb-3">Teaching</h2>
          <TeachingDashboard canEditContent={can('content', 'manage')} />
        </section>
      )}

      {business && (
        <section>
          <AdminDashboard embedded />
        </section>
      )}

      {!business && !teaching && (
        <section className="rounded-xl border border-border bg-card p-5">
          <p className="text-sm font-semibold mb-3">Your pages</p>
          {pages.length === 0 ? (
            <p className="text-sm text-muted-foreground">Your role does not open any admin page yet. Ask an administrator to assign one.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {pages.map((p) => (
                <Link key={p.href} href={p.href} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-muted">
                  <p.icon className="h-4 w-4 text-primary" /> {p.label}
                </Link>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
