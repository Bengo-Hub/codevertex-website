import { SITE } from '@/lib/constants';
import { absoluteUrl } from '@/lib/seo';

export function organizationJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE.name,
    url: SITE.url,
    logo: `${SITE.url}/images/logo.png`,
    description: SITE.tagline,
    email: SITE.email,
    telephone: SITE.phone1,
    address: {
      '@type': 'PostalAddress',
      streetAddress: SITE.address,
      addressCountry: 'KE',
    },
    sameAs: [SITE.socials.linkedin, SITE.socials.twitter],
  };
}

interface CourseJsonLdInput {
  id: string;
  name: string;
  description: string;
  price: number;
  duration?: string | null;
}

export function courseJsonLd(course: CourseJsonLdInput) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: course.name,
    description: course.description,
    provider: {
      '@type': 'Organization',
      name: SITE.name,
      sameAs: SITE.url,
    },
    url: `${SITE.url}/digitika/${course.id}`,
    offers: {
      '@type': 'Offer',
      category: 'Paid',
      price: course.price,
      priceCurrency: 'KES',
      availability: 'https://schema.org/InStock',
    },
    ...(course.duration
      ? {
          hasCourseInstance: {
            '@type': 'CourseInstance',
            courseMode: 'Blended',
            courseWorkload: course.duration,
          },
        }
      : {}),
  };
}

/** A career path as the ordered list of its courses. */
export function careerPathJsonLd(path: { slug: string; name: string; description: string }, courses: readonly { id: string; name: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: `${path.name} career path`,
    description: path.description,
    url: `${SITE.url}/digitika/paths/${path.slug}`,
    numberOfItems: courses.length,
    itemListElement: courses.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, url: `${SITE.url}/digitika/${c.id}` })),
  };
}

interface ArticleJsonLdInput {
  title: string;
  excerpt?: string | null;
  slug: string;
  author: string;
  coverImage?: string | null;
  publishedAt: Date | null;
  updatedAt?: Date | null;
}

export function articleJsonLd(post: ArticleJsonLdInput) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.excerpt ?? undefined,
    url: `${SITE.url}/blog/${post.slug}`,
    image: post.coverImage ? absoluteUrl(post.coverImage) : undefined,
    mainEntityOfPage: `${SITE.url}/blog/${post.slug}`,
    datePublished: post.publishedAt?.toISOString(),
    dateModified: (post.updatedAt ?? post.publishedAt)?.toISOString(),
    author: {
      '@type': 'Organization',
      name: post.author,
    },
    publisher: {
      '@type': 'Organization',
      name: SITE.name,
      logo: {
        '@type': 'ImageObject',
        url: `${SITE.url}/images/logo.png`,
      },
    },
  };
}

export function websiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE.name,
    url: SITE.url,
    inLanguage: 'en-KE',
    publisher: { '@type': 'Organization', name: SITE.name, url: SITE.url },
  };
}

/** BreadcrumbList from the home page down to the current page. */
export function breadcrumbJsonLd(items: readonly { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({ '@type': 'ListItem', position: i + 1, name: item.name, item: absoluteUrl(item.path) })),
  };
}

export function faqJsonLd(entries: readonly { q: string; a: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: entries.map((e) => ({ '@type': 'Question', name: e.q, acceptedAnswer: { '@type': 'Answer', text: e.a } })),
  };
}

const provider = { '@type': 'Organization', name: SITE.name, url: SITE.url } as const;

/** One Service per line of work on /services, offered across Kenya. */
export function serviceJsonLd(services: readonly { id: string; name: string; description: string }[]) {
  return services.map((s) => ({
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: s.name,
    description: s.description,
    url: `${SITE.url}/services#${s.id}`,
    provider,
    areaServed: { '@type': 'Country', name: 'Kenya' },
  }));
}

/** One Product per priced plan on /pricing, offered from its cheapest monthly price. */
export function productOffersJsonLd(plans: readonly { name: string; description: string; fromPrice: number; currency: string }[]) {
  return plans.map((p) => ({
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    description: p.description,
    brand: { '@type': 'Brand', name: SITE.name },
    offers: {
      '@type': 'Offer',
      url: `${SITE.url}/pricing`,
      price: p.fromPrice,
      priceCurrency: p.currency,
      availability: 'https://schema.org/InStock',
      priceSpecification: { '@type': 'UnitPriceSpecification', price: p.fromPrice, priceCurrency: p.currency, unitText: 'MONTH' },
      seller: provider,
    },
  }));
}

/**
 * Renders a JSON-LD <script> tag. Use inside a Server Component. A "<" in any value is escaped, so
 * text from the database can never close the script element.
 */
export function JsonLd({ data }: { data: object | readonly object[] }) {
  return (
    <script
      type="application/ld+json"
      // eslint-disable-next-line react/no-danger -- JSON-LD requires raw script injection; the JSON is server-built and escaped.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  );
}
