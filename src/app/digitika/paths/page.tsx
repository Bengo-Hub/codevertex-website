import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { JsonLd, breadcrumbJsonLd } from '@/lib/json-ld';
import { DEFAULT_OG_IMAGE, pageMetadata } from '@/lib/seo';
import { pathCourseIds } from '@/lib/career-paths';
import { formatCurrency } from '@/lib/utils';
import { getCareerPaths, getPathCourses, pathCover } from '@/lib/path-progress';

// Read per request from the in-process cache; the build has no database.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = pageMetadata({
  title: 'Career paths | Digitika Academy',
  description:
    'Choose a career path in software, data, AI, IT and networks, design or the digital workplace. See which course to start with, what comes next and the certificates you earn on the way.',
  path: '/digitika/paths',
  image: { ...DEFAULT_OG_IMAGE, alt: 'Digitika Academy career paths' },
});

export default async function CareerPathsPage() {
  const [paths, courses] = await Promise.all([getCareerPaths(), getPathCourses()]);
  return (
    <main className="min-h-screen bg-background px-4 pb-20 pt-24 sm:px-6 sm:pt-28">
      <JsonLd data={breadcrumbJsonLd([{ name: 'Home', path: '/' }, { name: 'Digitika Academy', path: '/digitika' }, { name: 'Career paths', path: '/digitika/paths' }])} />
      <div className="mx-auto max-w-6xl">
        <header className="max-w-2xl">
          <h1 className="text-balance text-4xl font-bold tracking-tight text-foreground sm:text-5xl">Where do you want to work?</h1>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
            Pick the job you want. Each path shows the course to start with, the choices on the way and the certificates you earn. You can join at any stage if you already have the skills before it.
          </p>
        </header>

        {paths.length === 0 ? (
          <p className="mt-12 text-base text-muted-foreground">
            Career paths are being prepared. <Link href="/digitika#courses" className="font-semibold text-primary underline underline-offset-2">Browse all courses</Link>.
          </p>
        ) : (
          <ul className="mt-10 sm:mt-14">
            {paths.map((p) => {
              const listed = pathCourseIds(p.stages).flatMap((id) => courses.get(id) ?? []);
              const cover = pathCover(p, courses);
              const cheapest = [...listed].sort((a, b) => a.price - b.price)[0];
              return (
                <li key={p.id} className="border-t border-border last:border-b">
                  <Link href={`/digitika/paths/${p.slug}`} className="group grid gap-5 py-8 sm:grid-cols-[14rem_minmax(0,1fr)] sm:gap-8 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-10">
                    {cover && (
                      <span className="relative block aspect-[16/9] overflow-hidden rounded-lg bg-muted sm:aspect-[4/3]">
                        <Image src={cover} alt="" fill sizes="(min-width: 640px) 272px, 100vw" className="object-cover" />
                      </span>
                    )}
                    <div className="min-w-0 self-center">
                      <h2 className="text-2xl font-bold text-foreground group-hover:underline group-hover:underline-offset-4">{p.name}</h2>
                      <p className="mt-1 text-base text-muted-foreground">{p.tagline}</p>
                      {/* The route in miniature: one stop per stage, dashed where a stage is optional. */}
                      <ol className="mt-5 sm:flex">
                        {p.stages.map((s, i) => (
                          <li key={s.title} className="relative flex gap-3 pb-3 text-sm leading-snug text-foreground last:pb-0 sm:block sm:flex-1 sm:pb-0 sm:pr-4">
                            {i < p.stages.length - 1 && (
                              <span aria-hidden="true" className="absolute bottom-0 left-[0.4375rem] top-4 border-l-2 sm:bottom-auto sm:left-4 sm:right-0 sm:top-[0.4375rem] sm:border-l-0 sm:border-t-2" style={{ borderColor: p.color, borderStyle: s.need === 'optional' ? 'dashed' : 'solid' }} />
                            )}
                            <span aria-hidden="true" className="mt-0.5 block h-4 w-4 shrink-0 rounded-full border-2 sm:mt-0" style={{ borderColor: p.color, background: s.need === 'optional' ? 'transparent' : p.color }} />
                            <span className="sm:mt-2 sm:block">{s.title}</span>
                          </li>
                        ))}
                      </ol>
                      {cheapest && (
                        <p className="mt-5 text-sm text-muted-foreground">
                          {listed.length} courses, from <span className="font-semibold text-foreground">{formatCurrency(cheapest.price, cheapest.currency)}</span>
                        </p>
                      )}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}
