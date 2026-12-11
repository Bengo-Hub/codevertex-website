import type { Metadata } from 'next';
import { UnauthorizedNotice } from '@/components/admin/UnauthorizedNotice';

export const metadata: Metadata = { title: 'Unauthorized' };

export default function UnauthorizedPage() {
  return <UnauthorizedNotice />;
}
