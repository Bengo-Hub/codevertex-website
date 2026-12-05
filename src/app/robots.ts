import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/constants';

/**
 * Public pages are open to crawlers. Admin, sign-in, the API, the student and parent portals,
 * course content, certificate links and the enrolment confirmation pages stay out.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/admin',
          '/api/',
          '/auth',
          '/student',
          '/certificates/',
          '/digitika/my-enrollment',
          '/digitika/success',
          '/digitika/parent',
          '/digitika/*/learn',
        ],
      },
    ],
    sitemap: `${SITE.url}/sitemap.xml`,
    host: SITE.url,
  };
}
