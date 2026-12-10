// How learners join a course, stored in Course.metadata.enrollmentMode:
//   cohort      learners pick an intake (Cohort row) with fixed dates and slots, and the
//               course has a set duration. The default, and what every older course is.
//   continuous  open all year: no cohort to pick and no fixed duration. Learners enrol
//               and start any time. Duration is optional and shown only when set.
// Safe for client and server code (no imports).

export const ENROLLMENT_MODES = ['cohort', 'continuous'] as const;
export type EnrollmentMode = (typeof ENROLLMENT_MODES)[number];

export const CONTINUOUS_DURATION_LABEL = 'Start anytime';

function metaOf(m: unknown): Record<string, unknown> {
  return m && typeof m === 'object' && !Array.isArray(m) ? (m as Record<string, unknown>) : {};
}

export function enrollmentMode(metadata: unknown): EnrollmentMode {
  return metaOf(metadata).enrollmentMode === 'continuous' ? 'continuous' : 'cohort';
}

export function isContinuous(metadata: unknown): boolean {
  return enrollmentMode(metadata) === 'continuous';
}

/** The duration to show: the course's own, or "Start anytime" for a continuous course without one. */
export function durationLabel(course: { duration: string; metadata?: unknown }): string {
  const d = course.duration?.trim();
  if (d) return d;
  return isContinuous(course.metadata) ? CONTINUOUS_DURATION_LABEL : '';
}

/** A cohort course needs a duration (it sets cohort end dates); a continuous one does not. */
export function durationProblem(duration: string | undefined, metadata: unknown): string | null {
  if (isContinuous(metadata)) return null;
  return duration && duration.trim() ? null : 'Duration is required unless the course is continuous (no cohorts)';
}

/** The alumni strip is on unless an admin turned it off. */
export function showsAlumni(metadata: unknown): boolean {
  return metaOf(metadata).showAlumni !== false;
}
