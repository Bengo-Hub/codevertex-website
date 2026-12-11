import type { Metadata } from 'next';
import { CourseEditorPage } from '@/components/admin/CoursesPage';

export const metadata: Metadata = { title: 'New course' };

export default async function Page({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const { category } = await searchParams;
  return <CourseEditorPage categoryId={category} />;
}
