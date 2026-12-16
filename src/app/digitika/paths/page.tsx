import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { JsonLd, breadcrumbJsonLd } from '@/lib/json-ld';
import { DEFAULT_OG_IMAGE, pageMetadata } from '@/lib/seo';
import { getCareerPaths, getPathCourses } from '@/lib/path-progress';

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
    <main className="min-h-screen bg-background px-4 pb-20 pt-28 sm:px-6">
      <JsonLd data={breadcrumbJsonLd([{ name: 'Home', path: '/' }, { name: 'Digitika Academy', path: '/digitika' }, { name: 'Career paths', path: '/digitika/paths' }])} />
      <div className="mx-auto max-w-5xl">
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
          <ul className="mt-12 divide-y divide-border border-y border-border">
            {paths.map((p) => {
              const first = p.stages.find((s) => s.need !== 'optional')?.tracks[0]?.[0];
              const start = first ? courses.get(first) : undefined;
              return (
                <li key={p.id}>
                  <Link href={`/digitika/paths/${p.slug}`} className="group grid gap-x-8 gap-y-3 py-7 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_auto]">
                    <div>
                      <h2 className="text-xl font-bold text-foreground group-hover:underline group-hover:underline-offset-4">{p.name}</h2>
                      <p className="mt-1.5 text-base text-muted-foreground">{p.tagline}</p>
                    </div>
                    <div className="text-base text-muted-foreground">
                      {p.roles.length > 0 && <p>{p.roles.join(', ')}</p>}
                      {start && (
                        <p className="mt-1.5">
                          Starts with <span className="font-semibold text-foreground">{start.shortName ?? start.name}</span>
                        </p>
                      )}
                    </div>
                    <ArrowRight aria-hidden="true" className="hidden h-5 w-5 self-center text-primary sm:block" />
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
