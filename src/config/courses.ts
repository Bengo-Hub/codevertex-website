// Digitika Academy: category display metadata and shared course helpers.
//
// Course content (name, price, outcomes, curriculum, testimonials, brochure, ...) lives
// ONLY in the database (Course row + Course.metadata) and is edited from the admin panel.
// prisma/seed/courses.ts seeds the initial catalog; it never overwrites admin edits
// (see the seed-version notes there). Do not add per-course data to this file.
import { addDays, addWeeks } from 'date-fns';
import type { InstallmentPlan, Testimonial } from '../types/course';

export type { InstallmentPlan, WeeklyModule, Testimonial, CourseMetadata } from '../types/course';

// Cover images mapped by course ID, under public/images/courses/: our own photos and renders
// plus CC0 photos. Sources are listed in docs/image-credits.md.
// Licence credits for covers that need one, keyed by image path; shown behind PhotoCredit.
const DEV_PHOTO_CREDIT = 'Photo: JMcRae-WMF, CC BY-SA 4.0, via Wikimedia Commons, edited with the Codevertex screen added. This image is shared under CC BY-SA 4.0.';
const HACKATHON_PHOTO_CREDIT = 'Photo: Yacoub Doungous, Wikimania 2025 Hackathon, Nairobi, CC BY 4.0, via Wikimedia Commons, cropped.';
export const COURSE_COVER_CREDITS: Record<string, string> = {
  '/images/courses/fullstack.jpg': DEV_PHOTO_CREDIT,
  '/images/courses/full-stack-web-development.jpg': DEV_PHOTO_CREDIT,
  '/images/courses/mobile-dev.jpg': DEV_PHOTO_CREDIT,
  '/images/courses/python-django.jpg': HACKATHON_PHOTO_CREDIT,
  '/images/courses/data-analyst.jpg': HACKATHON_PHOTO_CREDIT,
};

export const COURSE_COVER_IMAGES: Record<string, string> = {
  // Software Engineering
  'code-starter':   '/images/courses/code-starter.jpg',
  'fullstack':      '/images/courses/fullstack.jpg',
  'mobile-dev':     '/images/courses/mobile-dev.jpg',
  'devops':         '/images/courses/devops.jpg',
  'cybersec':       '/images/courses/cybersec.jpg',
  'kids-scratch':   '/images/courses/kids-scratch.jpg',
  'teens-web':      '/images/courses/teens-web.jpg',
  'kids-games':     '/images/courses/kids-games.jpg',
  'kids-robotics-ai': '/images/courses/kids-robotics-ai.jpg',
  // ICDL (Levels 1–5)
  'icdl-l1':       '/images/courses/icdl-l1.jpg',
  'icdl-l2':       '/images/courses/icdl-l2.jpg',
  'icdl-l3':       '/images/courses/icdl-l3.jpg',
  'icdl-l4':       '/images/courses/icdl-l4.jpg',
  'icdl-l5':       '/images/courses/icdl-l5.jpg',
  // CCNA
  'ccna-1':        '/images/courses/ccna-1.jpg',
  'ccna-2':        '/images/courses/ccna-2.jpg',
  'ccna-3':        '/images/courses/ccna-3.jpg',
  'ccna-cert':     '/images/courses/ccna-cert.jpg',
  // AI
  'ai-fundamentals': '/images/courses/ai-fundamentals.jpg',
  'ml-python':       '/images/courses/ml-python.jpg',
  'genai-llm':       '/images/courses/genai-llm.jpg',
  'ai-business':     '/images/courses/ai-business.jpg',
  // Data Analytics
  'data-python':          '/images/courses/data-python.jpg',
  'power-bi':             '/images/courses/power-bi.jpg',
  'sql-db':               '/images/courses/sql-db.jpg',
  'advanced-analytics':   '/images/courses/advanced-analytics.jpg',
  'data-analyst':         '/images/courses/data-analyst.jpg',
  // Courses created in admin (Dec 2026)
  'digital-skills-launchpad': '/images/courses/digital-skills-launchpad.jpg',
  'it-support-engineer':      '/images/courses/it-support-engineer.jpg',
  'python-django':            '/images/courses/python-django.jpg',
};

// Categories are DB rows now (course_categories, edited in /admin/courses). Server code
// reads them with getCourseCategories() in src/lib/course-categories.ts.
export type { CourseCategory } from './course-categories';

/**
 * The cover to show for a course: its own image, then the built-in cover for its id,
 * then its category's fallback cover. Null only when none of the three exist.
 */
export function courseCover(
  course: { id: string; coverImage: string | null },
  category?: { coverImage?: string | null } | null,
): string | null {
  return course.coverImage || COURSE_COVER_IMAGES[course.id] || category?.coverImage || null;
}

// --- Shared alumni data ---
export const ALUMNI_COMPANIES = [
  { name: 'Google', logo: '/images/logos/google.svg' },
  { name: 'Codevertex Africa Limited', logo: '/images/brand/logo-full.png' },
  { name: 'Safaricom PLC', logo: '/images/safaricom-plc.png' },
  { name: 'Boxcraft', logo: '/images/boxcraft.png' },
  { name: 'Danka Africa', logo: '/images/danka-africa.jpeg' },
  { name: 'Maseno University', logo: '/images/maseno-university.png' },
  { name: 'Great Lakes University of Kisumu', logo: '/images/gluk.png' },
];

export const GRADUATE_TESTIMONIALS: Testimonial[] = [
  {
    name: 'Ryan Mwakala',
    role: 'ICT Manager',
    company: 'Danka Africa',
    quote: "The Code-Starter programme gave me the practical skills I needed to transition into tech. Within 6 months of graduating I landed my first ICT management role.",
  },
  {
    name: 'Brandon Odhiambo',
    role: 'Software Developer',
    company: 'Boxcraft',
    quote: "I came in knowing nothing about coding. The curriculum is intense but the instructors make it digestible. I'm now writing production code every day.",
  },
  {
    name: 'Christine Kerubo',
    role: 'CS Tutor & Graduate',
    company: 'Maseno University',
    quote: "As a CS student I thought I knew enough. This programme showed me what real-world software engineering looks like. The Git and Linux modules alone were worth it.",
  },
  {
    name: 'Tricia Adhiambo',
    role: 'Emerging Tech Talent',
    company: 'Maseno University',
    quote: "The hybrid format was perfect for me. I could attend Zoom sessions when I couldn't make it in person. The community of learners keeps you accountable.",
  },
];

// --- Helper: payment-plan key, e.g. "2 Installments" -> "2-installments". Shared by the
// public checkout modal (which sends it) and the admin enrollment route (which resolves it). ---
export function planKey(label: string): string {
  return label.toLowerCase().replace(/\s+/g, '-');
}

/** Finds a course's installment plan by its planKey(); plans come from Course.installmentPlans. */
export function findInstallmentPlan(plans: unknown, key: string): InstallmentPlan | undefined {
  return Array.isArray(plans) ? (plans as InstallmentPlan[]).find((p) => planKey(p.label) === key) : undefined;
}

// --- Helper: derive due dates for a plan's payments — shared by the public
// checkout modal and the admin manual-enrollment route, so both generate
// identical schedules from the same InstallmentPlan data. ---
export function computeDueDates(plan: InstallmentPlan): Date[] {
  const today = new Date();
  return plan.payments.map((_, i) => {
    if (i === 0) return today;
    const label = plan.payments[i].label;
    const weekMatch = label.match(/week\s+(\d+)/i);
    if (weekMatch) {
      return addWeeks(today, parseInt(weekMatch[1], 10) - 1);
    }
    return addDays(today, 28 * i);
  });
}

export { TREASURY_PAY_URL } from '../lib/constants';
