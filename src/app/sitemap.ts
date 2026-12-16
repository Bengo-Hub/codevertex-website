import type { MetadataRoute } from 'next';
import { prisma } from '@/lib/db';
import { SITE } from '@/lib/constants';

// Rendered per-request: the build stage has no live DATABASE_URL, so a statically
// generated sitemap here fails `next build` outright trying to reach a database
// that isn't there yet at image-build time (same fix as /blog's list page).
export const dynamic = 'force-dynamic';

type ChangeFrequency = MetadataRoute.Sitemap[number]['changeFrequency'];

/** `latest` names the content list whose newest change dates the page; other pages carry no date. */
const STATIC_ROUTES: Array<{ path: string; priority: number; changeFrequency: ChangeFrequency; latest?: 'courses' | 'posts' | 'projects' | 'paths' }> = [
  { path: '', priority: 1.0, changeFrequency: 'weekly' },
  { path: '/services', priority: 0.8, changeFrequency: 'monthly' },
  { path: '/digitika', priority: 0.9, changeFrequency: 'weekly', latest: 'courses' },
  { path: '/digitika/paths', priority: 0.8, changeFrequency: 'weekly', latest: 'paths' },
  { path: '/pricing', priority: 0.7, changeFrequency: 'weekly' },
  { path: '/integrations', priority: 0.6, changeFrequency: 'monthly' },
  { path: '/about', priority: 0.5, changeFrequency: 'monthly' },
  { path: '/blog', priority: 0.7, changeFrequency: 'daily', latest: 'posts' },
  { path: '/projects', priority: 0.6, changeFrequency: 'weekly', latest: 'projects' },
  { path: '/careers', priority: 0.6, changeFrequency: 'daily' },
  { path: '/careers/attachment', priority: 0.6, changeFrequency: 'monthly' },
  { path: '/contact', priority: 0.5, changeFrequency: 'yearly' },
  { path: '/security', priority: 0.3, changeFrequency: 'yearly' },
  { path: '/privacy-policy', priority: 0.3, changeFrequency: 'yearly' },
  { path: '/terms-of-service', priority: 0.3, changeFrequency: 'yearly' },
];

const newest = (rows: { updatedAt: Date }[]) =>
  rows.length ? new Date(Math.max(...rows.map((r) => r.updatedAt.getTime()))) : undefined;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [courses, posts, projects, paths] = await Promise.all([
    prisma.course.findMany({
      where: { isActive: true },
      select: { id: true, updatedAt: true },
    }),
    prisma.blogPost.findMany({
      where: { published: true },
      select: { slug: true, updatedAt: true },
    }),
    prisma.projectEvent.findMany({
      where: { published: true },
      select: { slug: true, updatedAt: true },
    }),
    prisma.careerPath.findMany({
      where: { isActive: true },
      select: { slug: true, updatedAt: true },
    }),
  ]);
  const latest = { courses: newest(courses), posts: newest(posts), projects: newest(projects), paths: newest(paths) };

  const staticEntries: MetadataRoute.Sitemap = STATIC_ROUTES.map((r) => ({
    url: `${SITE.url}${r.path}`,
    ...(r.latest && latest[r.latest] ? { lastModified: latest[r.latest] } : {}),
    changeFrequency: r.changeFrequency,
    priority: r.priority,
  }));

  const courseEntries: MetadataRoute.Sitemap = courses.map((c) => ({
    url: `${SITE.url}/digitika/${c.id}`,
    lastModified: c.updatedAt,
    changeFrequency: 'weekly',
    priority: 0.8,
  }));

  const blogEntries: MetadataRoute.Sitemap = posts.map((p) => ({
    url: `${SITE.url}/blog/${p.slug}`,
    lastModified: p.updatedAt,
    changeFrequency: 'monthly',
    priority: 0.6,
  }));

  const projectEntries: MetadataRoute.Sitemap = projects.map((p) => ({
    url: `${SITE.url}/projects/${p.slug}`,
    lastModified: p.updatedAt,
    changeFrequency: 'monthly',
    priority: 0.5,
  }));

  const pathEntries: MetadataRoute.Sitemap = paths.map((p) => ({
    url: `${SITE.url}/digitika/paths/${p.slug}`,
    lastModified: p.updatedAt,
    changeFrequency: 'weekly',
    priority: 0.8,
  }));

  return [...staticEntries, ...pathEntries, ...courseEntries, ...blogEntries, ...projectEntries];
}
