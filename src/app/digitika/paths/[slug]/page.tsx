import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PathMap } from '@/components/digitika/paths/PathMap';
import { PathStages } from '@/components/digitika/paths/PathStages';
import { PhotoCredit } from '@/components/site/PhotoCredit';
import { COURSE_COVER_CREDITS } from '@/config/courses';
import { JsonLd, breadcrumbJsonLd, careerPathJsonLd } from '@/lib/json-ld';
import { absoluteUrl, DEFAULT_OG_IMAGE, pageMetadata } from '@/lib/seo';
import { pathCourseIds } from '@/lib/career-paths';
import { getCareerPaths, getPathCourses, pathCover } from '@/lib/path-progress';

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
  const cover = pathCover(path, courses);

  return (
    <main className="min-h-screen bg-background px-4 pb-20 pt-24 sm:px-6 sm:pt-28">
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
      <div className="mx-auto max-w-6xl">
        <Link href="/digitika/paths" className="text-sm font-semibold text-primary underline underline-offset-2">All career paths</Link>
        <header className="mt-5 grid gap-8 lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-start lg:gap-12">
          {cover && (
            <div className="relative aspect-[16/9] overflow-hidden rounded-xl bg-muted lg:order-last lg:aspect-[4/3]">
              <Image src={cover} alt="" fill priority sizes="(min-width: 1024px) 416px, 100vw" className="object-cover" />
              {COURSE_COVER_CREDITS[cover] && <PhotoCredit credit={COURSE_COVER_CREDITS[cover]} />}
            </div>
          )}
          <div>
            <h1 className="text-balance text-4xl font-bold tracking-tight text-foreground sm:text-5xl">{path.name}</h1>
            <p className="mt-4 max-w-prose text-lg leading-relaxed text-muted-foreground">{path.description}</p>
            <dl className="mt-6 space-y-4 text-base">
              {path.audience && (
                <div>
                  <dt className="font-semibold text-foreground">Who it is for</dt>
                  <dd className="mt-1 max-w-prose text-muted-foreground">{path.audience}</dd>
                </div>
              )}
              {path.roles.length > 0 && (
                <div>
                  <dt className="font-semibold text-foreground">Work it prepares you for</dt>
                  <dd className="mt-1 max-w-prose text-muted-foreground">{path.roles.join(', ')}</dd>
                </div>
              )}
            </dl>
          </div>
        </header>
        <div className="mt-12 border-y border-border py-10 max-lg:hidden">
          <PathMap path={path} courses={courses} />
        </div>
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
