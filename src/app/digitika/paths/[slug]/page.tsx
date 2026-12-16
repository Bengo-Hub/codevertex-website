import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PathStages } from '@/components/digitika/paths/PathStages';
import { JsonLd, breadcrumbJsonLd, careerPathJsonLd } from '@/lib/json-ld';
import { absoluteUrl, DEFAULT_OG_IMAGE, pageMetadata } from '@/lib/seo';
import { pathCourseIds } from '@/lib/career-paths';
import { getCareerPaths, getPathCourses } from '@/lib/path-progress';

export const dynamic = 'force-dynamic';

interface Props {
  params: Promise<{ slug: string }>;
}

const findPath = async (slug: string) => (await getCareerPaths()).find((p) => p.slug === slug) ?? null;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const path = await findPath((await params).slug);
  if (!path) return { title: 'Career path not found' };
  return pageMetadata({
    title: `${path.name} career path | Digitika Academy`,
    description: path.description,
    path: `/digitika/paths/${path.slug}`,
    image: path.coverImage
      ? { url: absoluteUrl(path.coverImage), width: 1200, height: 630, alt: path.name }
      : { ...DEFAULT_OG_IMAGE, alt: `${path.name} at Digitika Academy` },
  });
}

export default async function CareerPathPage({ params }: Props) {
  const [path, courses] = await Promise.all([findPath((await params).slug), getPathCourses()]);
  if (!path) notFound();
  const listed = pathCourseIds(path.stages).flatMap((id) => courses.get(id) ?? []);

  return (
    <main className="min-h-screen bg-background px-4 pb-20 pt-28 sm:px-6">
      <JsonLd
        data={[
          careerPathJsonLd(path, listed),
          breadcrumbJsonLd([
            { name: 'Home', path: '/' },
            { name: 'Digitika Academy', path: '/digitika' },
            { name: 'Career paths', path: '/digitika/paths' },
            { name: path.name, path: `/digitika/paths/${path.slug}` },
          ]),
        ]}
      />
      <div className="mx-auto max-w-4xl">
        <Link href="/digitika/paths" className="text-sm font-semibold text-primary underline underline-offset-2">All career paths</Link>
        <header className="mt-5 max-w-2xl">
          <h1 className="text-balance text-4xl font-bold tracking-tight text-foreground sm:text-5xl">{path.name}</h1>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{path.description}</p>
        </header>
        <dl className="mt-8 grid gap-6 border-y border-border py-6 text-base sm:grid-cols-2">
          {path.audience && (
            <div>
              <dt className="font-semibold text-foreground">Who it is for</dt>
              <dd className="mt-1 text-muted-foreground">{path.audience}</dd>
            </div>
          )}
          {path.roles.length > 0 && (
            <div>
              <dt className="font-semibold text-foreground">Work it prepares you for</dt>
              <dd className="mt-1 text-muted-foreground">{path.roles.join(', ')}</dd>
            </div>
          )}
        </dl>
        <div className="mt-12">
          <PathStages path={path} courses={courses} />
        </div>
        <p className="mt-12 text-base text-muted-foreground">
          Not sure where you fit? <Link href="/contact" className="font-semibold text-primary underline underline-offset-2">Ask us</Link> and we will help you pick a starting course.
        </p>
      </div>
    </main>
  );
}
