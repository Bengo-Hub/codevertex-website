// The notice a learner and their guardian get when an instructor marks a project.
// The event builder is pure, so the wording rules are tested without NATS or a database.

import { siteUrl } from '@/lib/certificates';
import { publishProjectMarked, type DigitikaProjectMarkedEvent } from '@/lib/events';
import { noticePeople, type StudentContacts } from '@/lib/notice-contacts';

export interface ProjectMarkInput {
  student: StudentContacts;
  course: { id: string; name: string };
  lesson: { id: string; title: string };
  mark: { score: number; maxScore: number; passed: boolean };
  remarks?: string | null;
  assessmentId: string;
  markedAt: Date;
}

/** The lesson page that opens on this project; the learn page reads ?lesson=. */
export function projectLessonLink(courseId: string, lessonId: string): string {
  return `${siteUrl()}/digitika/${encodeURIComponent(courseId)}/learn?lesson=${encodeURIComponent(lessonId)}`;
}

export function projectMarkedEvent(i: ProjectMarkInput): DigitikaProjectMarkedEvent {
  return {
    ...noticePeople(i.student),
    courseName: i.course.name,
    projectTitle: i.lesson.title.slice(0, 200),
    score: i.mark.score,
    maxScore: i.mark.maxScore,
    passed: i.mark.passed,
    remarks: (i.remarks ?? '').trim(),
    markedOn: i.markedAt.toISOString().slice(0, 10),
    lessonLink: projectLessonLink(i.course.id, i.lesson.id),
    assessmentId: i.assessmentId,
  };
}

/** Sends the notice without holding up the marking request; a lost notice never undoes a mark. */
export function notifyProjectMarked(i: ProjectMarkInput): void {
  publishProjectMarked(projectMarkedEvent(i)).catch(() => {});
}
