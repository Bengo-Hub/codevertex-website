import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';

// A server layout so the admin area can carry metadata; the guard and frame are client code.
export const metadata: Metadata = {
  title: 'Admin',
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
