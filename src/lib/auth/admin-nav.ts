import {
  LayoutDashboard, BookOpen, GraduationCap, MessageSquare, Mail,
  Calendar, CreditCard, Library, BadgePercent, Users, ShieldCheck, KeyRound, Newspaper,
  School, Images, Network,
} from 'lucide-react';
import { DIGITIKA_MODULES, digitikaPerm, hasBypassRole } from '@/lib/digitika-rbac-catalog';
import type { UserProfile } from '@/lib/store/auth-store';

/**
 * True when the signed-in user may open the admin panel at all (platform admin roles,
 * or any Digitika permission). Shared by the admin layout guard and the public navbar,
 * which uses it to send staff to /admin and students to /student.
 */
export function canAccessAdminPanel(user: UserProfile | null | undefined): boolean {
  if (!user) return false;
  return hasBypassRole(user.roles, user.is_platform_owner, user.tenant_slug) || (user.permissions?.length ?? 0) > 0;
}

export interface AdminNavItem {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
  permission: string;
  /** Open to everyone who may use the admin panel; the page shows what their role allows. */
  open?: boolean;
}

export interface AdminNavGroup {
  label: string;
  /** Matches library-ui's Sidebar `NavGroup.defaultCollapsed` — collapsed unless the active route is inside it. */
  defaultCollapsed?: boolean;
  items: AdminNavItem[];
}

// href/icon per module key — DIGITIKA_MODULES (src/lib/digitika-rbac-catalog.ts) is the
// single source of truth for WHICH modules exist and their permission codes; this map only
// adds the UI-specific bits (route + icon) so the two never drift out of sync.
const MODULE_UI: Record<
  string,
  { href: string; icon: typeof LayoutDashboard; exact?: boolean }
> = {
  dashboard: { href: '/admin', icon: LayoutDashboard, exact: true },
  enrollments: { href: '/admin/enrollments', icon: BookOpen },
  students: { href: '/admin/students', icon: GraduationCap },
  leads: { href: '/admin/leads', icon: MessageSquare },
  contacts: { href: '/admin/contacts', icon: Mail },
  courses: { href: '/admin/courses', icon: Library },
  content: { href: '/admin/content', icon: BookOpen },
  classroom: { href: '/admin/classroom', icon: School },
  certificates: { href: '/admin/certificates', icon: GraduationCap },
  blog: { href: '/admin/blog', icon: Newspaper },
  projects: { href: '/admin/projects', icon: Images },
  cohorts: { href: '/admin/cohorts', icon: Calendar },
  installments: { href: '/admin/installments', icon: CreditCard },
  discounts: { href: '/admin/discounts', icon: BadgePercent },
  users: { href: '/admin/users', icon: Users },
  roles: { href: '/admin/roles', icon: ShieldCheck },
};

function navItem(moduleKey: string): AdminNavItem {
  const mod = DIGITIKA_MODULES.find((m) => m.key === moduleKey);
  const ui = MODULE_UI[moduleKey];
  if (!mod || !ui) {
    throw new Error(`admin-nav: "${moduleKey}" is missing from DIGITIKA_MODULES or MODULE_UI`);
  }
  // The dashboard is role based (src/components/admin/RoleDashboard.tsx): every staff member has
  // one, showing the sections their permissions allow, so its link and route are open to all.
  return { label: mod.label, href: ui.href, icon: ui.icon, exact: ui.exact, permission: digitikaPerm(moduleKey, 'view'), open: moduleKey === 'dashboard' };
}

// Sidebar grouping — adapted from library-ui's collapsible NavGroup sections
// (library-service/library-ui/src/components/sidebar.tsx): a single-item "Overview" group,
// a few domain groups, and a defaultCollapsed "Administration" group at the bottom. Purely
// presentational — DIGITIKA_MODULES + MODULE_UI above stay the single source of truth for
// which modules exist, their routes, and their permission codes; groups just organize them.
export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    label: 'Overview',
    items: ['dashboard'].map(navItem),
  },
  {
    label: 'Academy',
    items: ['courses', 'content', 'classroom', 'certificates', 'cohorts'].map(navItem),
  },
  {
    label: 'Admissions',
    items: ['enrollments', 'students', 'installments', 'discounts'].map(navItem),
  },
  {
    label: 'Growth',
    items: ['leads', 'contacts', 'blog', 'projects'].map(navItem),
  },
  {
    label: 'Administration',
    defaultCollapsed: true,
    items: [
      ...['users', 'roles'].map(navItem),
      // Permissions is a read-only catalog view, not its own module/action pair — it shares
      // the "roles" module's view permission (same administrative area as Roles).
      { label: 'Permissions', href: '/admin/permissions', icon: KeyRound, permission: digitikaPerm('roles', 'view') },
      // Internal architecture map and site review: staff only, moved off the public site.
      { label: 'Platform map', href: '/admin/platform', icon: Network, permission: digitikaPerm('roles', 'view') },
    ],
  },
];

// Flat list, derived from the groups above so the two can never drift apart — kept for
// requiredPermissionForPath's longest-prefix-match guard in components/admin/AdminShell.tsx.
export const ADMIN_NAV_ITEMS: AdminNavItem[] = ADMIN_NAV_GROUPS.flatMap((g) => g.items);

/**
 * Where a signed-in user's admin area starts: the role-based dashboard, which every staff member
 * may open. Null for someone with no admin access. /admin used to need dashboard.view, so an
 * instructor was sent to Access Denied straight after sign-in (Dec 2026).
 */
export function adminHomeFor(user: UserProfile | null | undefined): string | null {
  if (!user || !canAccessAdminPanel(user)) return null;
  return '/admin';
}

/** Longest-prefix match — returns the permission code guarding a given admin pathname. */
export function requiredPermissionForPath(pathname: string): string | null {
  const matches = ADMIN_NAV_ITEMS
    .filter((item) => !item.open)
    .filter((item) => (item.exact ? pathname === item.href : pathname.startsWith(item.href)))
    .sort((a, b) => b.href.length - a.href.length);
  return matches[0]?.permission ?? null;
}
