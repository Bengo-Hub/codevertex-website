import type { Metadata } from 'next';
import { SITE } from '@/lib/constants';

/** Open Graph locale for every page; the html lang attribute is en-KE. */
export const OG_LOCALE = 'en_KE';

/** The site's default social image, used by any page that has none of its own. */
export const DEFAULT_OG_IMAGE = { url: '/images/og-image.jpg', width: 1200, height: 630, alt: 'The Codevertex Africa Limited team' };

type OgImage = { url: string; width?: number; height?: number; alt?: string };

type PageMeta = {
  title: string;
  description?: string;
  /** Site path such as /pricing. Becomes the canonical and og:url. */
  path: string;
  image?: OgImage;
  type?: 'website' | 'article';
};

/**
 * Title, description, canonical and social cards for one public page. Next replaces the layout's
 * openGraph and twitter objects as a whole when a page sets its own, so the site name, locale and
 * image are repeated here.
 */
export function pageMetadata({ title, description, path, image = DEFAULT_OG_IMAGE, type = 'website' }: PageMeta): Metadata {
  return {
    title,
    ...(description ? { description } : {}),
    alternates: { canonical: path },
    openGraph: {
      title,
      ...(description ? { description } : {}),
      url: path,
      siteName: SITE.name,
      locale: OG_LOCALE,
      type,
      images: [image],
    },
    twitter: { card: 'summary_large_image', title, ...(description ? { description } : {}), images: [image.url] },
  };
}

/** Absolute URL of a site path or an already absolute URL. */
export function absoluteUrl(path: string): string {
  return new URL(path, `${SITE.url}/`).toString();
}
