import type { NextConfig } from 'next';

// Old course slugs (pre-rename, and courses removed in the ICDL Levels 1–5 revamp)
// → their current course page. The /digitika/[courseId] route resolves by course
// id, but several courses have a different historical slug and some old courses no
// longer exist, so previously shared / search-indexed links would 404 without these.
const COURSE_SLUG_REDIRECTS: Record<string, string> = {
  // Renamed courses (old slug → current id)
  'devops-cloud': 'devops',
  'cybersecurity': 'cybersec',
  'scratch-python': 'kids-scratch',
  'web-design-teens': 'teens-web',
  'game-dev': 'kids-games',
  // Kids & Teens relaunch: course slugs used in marketing material
  'tech-explorers': 'kids-scratch',
  'young-innovators-games-python': 'kids-games',
  'young-innovators-robotics-ai': 'kids-robotics-ai',
  'ccna-exam-prep': 'ccna-cert',
  'ai-for-business': 'ai-business',
  'data-powerbi': 'power-bi',
  'data-sql': 'sql-db',
  'data-advanced': 'advanced-analytics',
  // ICDL revamp: combined "Levels 4 & 5" split, Digital Citizen folded into Level 1
  'icdl-l45': 'icdl-l4',
  'icdl-citizen': 'icdl-l1',
  'icdl-digital-citizen': 'icdl-l1',
  'icdl-core': 'icdl-l2',
  'icdl-advanced': 'icdl-l4',
  'icdl-professional': 'icdl-l5',
  // Overlapping courses merged in December 2026
  'data-python': 'data-analyst',
  'ml-python': 'data-science',
  'ai-essentials': 'ai-fundamentals',
  'cyber-workplace': 'cybersec',
};

const nextConfig: NextConfig = {
  output: 'standalone',

  reactCompiler: false,

  experimental: {},

  images: {
    // 90 is used for product scenes, where small on-screen text must stay legible.
    qualities: [75, 90],
    remotePatterns: [
      { protocol: 'https', hostname: '**.codevertexafrica.com' },
    ],
  },

  serverExternalPackages: ['pg', 'pg-pool', '@prisma/adapter-pg', '@prisma/client'],

  async headers() {
    return [
      {
        // Staff area and sign-in: never index, even if a link to them leaks.
        source: '/admin/:path*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
      {
        source: '/auth/:path*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
      {
        // Lab runtime: the lesson frame has no origin, so its libraries need open CORS.
        source: '/lms-runtime/:path*',
        headers: [
          { key: 'Access-Control-Allow-Origin', value: '*' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        // The frame runs the code it is sent. This keeps it without an origin even when someone
        // opens or embeds it directly, so it can never act as our site.
        source: '/lms-runtime/frame.html',
        headers: [{ key: 'Content-Security-Policy', value: "sandbox allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads; frame-ancestors 'self'" }],
      },
      {
        source: '/lms-runtime/lib/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=2592000' }],
      },
      {
        source: '/:path*',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },

  async redirects() {
    return [
      ...Object.entries(COURSE_SLUG_REDIRECTS).map(([from, to]) => ({
        source: `/digitika/${from}`,
        destination: `/digitika/${to}`,
        permanent: true,
      })),
         // Safety net: a stray nested course path (e.g. /digitika/icdl-l3/l5) is not a
      // real route and would 404, so collapse it to the base course page instead.
      // Excludes career paths (/digitika/paths/[slug]) and /learn, since that's a real route
      // (/digitika/[courseId]/learn, the lesson viewer) and this catch-all was
      // previously swallowing it before it ever reached that page.
      {
        source: '/digitika/:courseId((?!paths/)[^/]+)/:rest((?!learn$).+)',
        destination: '/digitika/:courseId',
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
