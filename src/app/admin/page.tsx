import type { Metadata } from 'next';
import { RoleDashboard } from '@/components/admin/RoleDashboard';

export const metadata: Metadata = { title: 'Dashboard' };

export default function AdminPage() {
  return <RoleDashboard />;
}
