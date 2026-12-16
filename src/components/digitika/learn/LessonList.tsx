'use client';

import { CheckCircle2, ChevronDown, Download, FileText, FlaskConical, ListChecks, Lock, PlayCircle, Wrench } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatDuration, type LessonType, type OutlineModule } from './types';

const ICON: Record<LessonType, typeof PlayCircle> = {
  VIDEO: PlayCircle,
  TEXT: FileText,
  RESOURCE: Download,
  QUIZ: ListChecks,
  LAB: FlaskConical,
  PRACTICE: Wrench,
};
const KIND: Record<LessonType, string> = { VIDEO: 'Video', TEXT: 'Lesson', RESOURCE: 'Download', QUIZ: 'Quiz', LAB: 'Lab', PRACTICE: 'Practice' };
const REVIEW: Record<string, string> = { waiting: 'Being marked', changes: 'Changes asked' };

interface Props {
  modules: OutlineModule[];
  activeId: string | null;
  onOpen: (id: string) => void;
}

/** The course outline. Only the module being worked on starts open, so long courses stay short. */
export function LessonList({ modules, activeId, onOpen }: Props) {
  return (
    <nav aria-label="Lessons" className="space-y-1.5">
      {modules.map((m) => {
        const done = m.lessons.filter((l) => l.completedAt).length;
        const active = m.lessons.some((l) => l.id === activeId);
        return (
          <details key={`${m.id}-${active}`} open={active || modules.length === 1} className="group rounded-lg border border-border bg-card">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-sm font-semibold text-foreground [&::-webkit-details-marker]:hidden">
              <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 -rotate-90 text-muted-foreground transition-transform group-open:rotate-0" />
              <span className="min-w-0 flex-1">{m.title}</span>
              <span className="shrink-0 text-xs font-normal tabular-nums text-muted-foreground">{done}/{m.lessons.length}</span>
            </summary>
            <ul className="space-y-0.5 px-1.5 pb-2">
              {m.lessons.map((l) => {
                const Icon = l.locked ? Lock : l.completedAt ? CheckCircle2 : ICON[l.type];
                const note = REVIEW[l.review] ?? formatDuration(l.durationSec);
                return (
                  <li key={l.id}>
                    <button
                      onClick={() => onOpen(l.id)}
                      disabled={l.locked}
                      aria-current={l.id === activeId ? 'true' : undefined}
                      className={cn(
                        'flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors',
                        l.id === activeId ? 'bg-primary/10 font-semibold text-primary' : 'text-foreground hover:bg-muted/60',
                        l.locked && 'cursor-not-allowed text-muted-foreground'
                      )}
                    >
                      <Icon aria-hidden="true" className={cn('mt-0.5 h-4 w-4 shrink-0', l.completedAt ? 'text-emerald-600' : 'text-muted-foreground')} />
                      <span className="sr-only">{l.locked ? 'Locked ' : l.completedAt ? 'Done ' : ''}{KIND[l.type]}: </span>
                      <span className="min-w-0 flex-1">{l.title}</span>
                      {note && <span className="shrink-0 text-xs font-normal text-muted-foreground">{note}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}
    </nav>
  );
}
