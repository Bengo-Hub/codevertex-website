// Digitika Academy: the default course categories.
//
// Categories live in the course_categories table and are edited from /admin/courses
// (Categories tab). This list is only:
//   1. the seed for that table (prisma/seed.ts creates missing rows, never overwrites), and
//   2. the fallback the public pages render when the database cannot be read.
// It must stay free of imports: the seed loads it at container start-up.

export interface CourseCategory {
  id: string;
  name: string;
  tagline: string;
  description: string;
  color: string;
  /** Cover shown for a course in this category that has no cover image of its own. */
  coverImage?: string | null;
}

export const FALLBACK_CATEGORY_COLOR = '#9100B0';

// List order is the display order (seeded as sortOrder 10, 20, 30, ...).
export const DEFAULT_COURSE_CATEGORIES: CourseCategory[] = [
  {
    id: 'kids',
    name: 'Digitika Kids & Teens',
    tagline: 'Ages 6-16 | CBC-aligned',
    description: 'Hands-on, project-based tech programmes for young learners: digital creativity, coding, game design, robotics and safe, age-appropriate AI. Builds the CBC core competencies of digital literacy, critical thinking and creativity, and leads into Junior School Computer Science.',
    color: '#EC4899',
    coverImage: '/images/courses/kids-scratch.jpg',
  },
  {
    id: 'software',
    name: 'Software Engineering',
    tagline: 'Adults & Teens Programs',
    description: 'Industry-aligned coding programmes for working professionals, beginners, and teens aged 13-17.',
    color: '#10B981',
    coverImage: '/images/courses/code-starter.jpg',
  },
  {
    id: 'icdl',
    name: 'ICDL Certification',
    tagline: 'International Computer Driving Licence',
    description: 'Globally recognised ICT competency certification, structured into the Levels 1-5 progression used by Kenyan colleges and universities, from foundational digital literacy to specialist emerging technologies.',
    color: '#9100B0',
    coverImage: '/images/courses/icdl-l3.webp',
  },
  {
    id: 'ccna',
    name: 'Cisco CCNA v7',
    tagline: 'Networking & Industry Certification',
    description: 'Industry-standard Cisco networking curriculum. Prepares students for the CCNA 200-301 exam.',
    color: '#0EA5E9',
    coverImage: '/images/courses/ccna-1.jpg',
  },
  {
    id: 'ai',
    name: 'Artificial Intelligence',
    tagline: 'From Fundamentals to LLM Engineering',
    description: 'The most in-demand AI skills since 2025. Learn to build, deploy and monetise AI solutions.',
    color: '#8B5CF6',
    coverImage: '/images/courses/ai-fundamentals.jpg',
  },
  {
    id: 'data',
    name: 'Data Analytics',
    tagline: 'Turn Data into Strategic Intelligence',
    description: 'From SQL to advanced BI dashboards: build the data skills companies pay top salaries for.',
    color: '#F59E0B',
    coverImage: '/images/courses/power-bi.jpg',
  },
];

/** Display data for a category id that has no row (or no fallback entry): a neutral card. */
export function placeholderCategory(id: string): CourseCategory {
  return {
    id,
    name: id.charAt(0).toUpperCase() + id.slice(1).replace(/-/g, ' '),
    tagline: '',
    description: '',
    color: FALLBACK_CATEGORY_COLOR,
    coverImage: null,
  };
}
