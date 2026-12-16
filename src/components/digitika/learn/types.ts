import type { LessonBody as ServerLesson } from '@/lib/lesson-view';

// Dates arrive as text over the API.
export type LessonBody = Omit<ServerLesson, 'completedAt'> & {
  completedAt: string | null;
  /** Only in the staff preview, in question order. */
  answerKey?: { correctIndex: number; why: string }[];
};

export type LessonType = 'VIDEO' | 'TEXT' | 'QUIZ' | 'RESOURCE' | 'LAB' | 'PRACTICE';

export interface OutlineLesson {
  id: string;
  title: string;
  type: LessonType;
  isPreview: boolean;
  durationSec: number | null;
  label: string | null;
  locked: boolean;
  completedAt: string | null;
  review: 'none' | 'to-submit' | 'waiting' | 'passed' | 'changes';
}

export interface OutlineModule {
  id: string;
  title: string;
  description: string | null;
  lessons: OutlineLesson[];
}

export interface CourseContent {
  viewer?: 'learner' | 'guardian' | 'staff';
  learner?: { id: string; name: string };
  hasAccess: boolean;
  /** Paid, but a series level waiting for the previous level's certificate. */
  levelLock?: { locked: boolean; previous?: { id: string; name: string } } | null;
  /** Certified on a provider's LMS (ICDL, Cisco): the certificate is collected there. */
  externalProvider?: { name: string; lmsUrl?: string } | null;
  certificate?: { url: string; external: boolean } | null;
  badges?: { name: string; emoji: string | null; kind: string; verifyToken: string }[];
  /** Career paths this finished course belongs to, with what to take next in each. */
  paths?: {
    slug: string;
    name: string;
    complete: boolean;
    certificateUrl: string | null;
    next: { id: string; name: string; description: string; price: number; currency: string }[];
  }[];
  modules: OutlineModule[];
  progressPct: number;
  completedLessons: number;
  totalLessons: number;
}

export interface QuizResult {
  scorePct: number;
  passed: boolean;
  passingScore: number;
  review?: { correct: boolean; correctIndex?: number; why: string }[];
}

export function formatDuration(sec: number | null): string | null {
  if (!sec) return null;
  const m = Math.round(sec / 60);
  return m < 1 ? '<1 min' : `${m} min`;
}

export function timeAgo(iso: string): string {
  const d = new Date(iso);
  const mins = Math.floor((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
