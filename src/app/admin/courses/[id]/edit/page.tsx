import type { Metadata } from 'next';
import { CourseEditorPage } from '@/components/admin/CoursesPage';

export const metadata: Metadata = { title: 'Edit course' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CourseEditorPage courseId={decodeURIComponent(id)} />;
}
