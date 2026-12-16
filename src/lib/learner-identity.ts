// Who is asking for a learner's lessons, quizzes and progress. Pure rules, so the tests cover
// them directly; src/lib/digitika-access.ts loads the records and the sessions.
//
// - learner:  the SSO account linked to the student record. Before one is linked, the account
//             with the same email.
// - guardian: the linked guardian account, or the account with the guardian's email, or an open
//             parent session (one-time code) for this very child. A guardian may do everything
//             the learner may: young learners have no account of their own.
// - staff:    anyone who may view this course in Classroom. Read only, so a member of staff
//             never completes a lesson or sits a quiz in a learner's name.

export type LearnerViewer = 'learner' | 'guardian' | 'staff';

export interface LearnerRecord {
  id: string;
  email: string;
  ssoUserId: string | null;
  guardianEmail: string | null;
  guardianSsoUserId: string | null;
}

export interface LearnerCaller {
  /** Signed-in account, if any. */
  userId?: string | null;
  email?: string | null;
  /** Student ID of an open parent or lesson session cookie, if any. */
  cookieStudentId?: string | null;
  /** Staff with Classroom access to the course in question. */
  staff?: boolean;
}

const same = (a?: string | null, b?: string | null) =>
  Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());

function owns(linkedId: string | null, recordEmail: string | null, caller: LearnerCaller): boolean {
  // Once an account is linked only that account counts: an email alone can be re-registered.
  if (linkedId) return linkedId === caller.userId;
  return Boolean(caller.userId) && same(recordEmail, caller.email);
}

/** The caller's relation to the learner, or null when they have none. */
export function viewerOf(student: LearnerRecord, caller: LearnerCaller): LearnerViewer | null {
  if (owns(student.ssoUserId, student.email, caller)) return 'learner';
  if (owns(student.guardianSsoUserId, student.guardianEmail, caller)) return 'guardian';
  if (caller.cookieStudentId && caller.cookieStudentId === student.id) return 'guardian';
  if (caller.staff) return 'staff';
  return null;
}

export function mayWrite(viewer: LearnerViewer): boolean {
  return viewer !== 'staff';
}
