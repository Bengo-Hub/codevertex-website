import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { PageIntro } from '@/components/site/PageIntro';
import { AttachmentApplyForm } from '@/components/careers/AttachmentApplyForm';
import { SITE } from '@/lib/constants';
import { breadcrumbJsonLd, faqJsonLd, JsonLd } from '@/lib/json-ld';
import { pageMetadata } from '@/lib/seo';
import { careersIntake } from '@/lib/intake';
import {
  ATTACHMENT_BENEFITS,
  ATTACHMENT_FAQ,
  ATTACHMENT_STEPS,
  ATTACHMENT_TRACKS,
  TRACK_GROUPS,
} from '@/config/attachment';

export const metadata: Metadata = pageMetadata({
  title: 'Industrial Attachment & Internships',
  description:
    'Apply for an industrial attachment or internship at Codevertex Africa Limited: 17 tracks across engineering, design, data and business, with a named mentor and real project work.',
  path: '/careers/attachment',
});

// The form shows only while ERP has an open attachment or internship posting (src/lib/intake.ts).
export const revalidate = 300;

export default async function AttachmentPage() {
  const { attachment: open } = await careersIntake();
  return (
    <div>
      <JsonLd
        data={[
          breadcrumbJsonLd([
            { name: 'Home', path: '/' },
            { name: 'Careers', path: '/careers' },
            { name: 'Industrial attachment and internships', path: '/careers/attachment' },
          ]),
          faqJsonLd(ATTACHMENT_FAQ),
        ]}
      />
      <PageIntro
        title="Industrial attachment and internships"
        lead={`Spend your placement building real software, networks and products with our engineering team. Choose from ${ATTACHMENT_TRACKS.length} tracks and work with a mentor from day one.`}
        aside={
          <div className="relative aspect-4/3 overflow-hidden rounded-4xl shadow-lift">
            <Image src="/images/photos/hackathon-pairing.webp" alt="Students and a mentor working through code on a laptop" fill priority sizes="(min-width: 1024px) 40vw, 100vw" className="object-cover" />
          </div>
        }
      >
        <div className="flex flex-wrap gap-3">
          <Button size="lg" className="rounded-full" asChild><a href="#apply">{open ? 'Apply now' : 'When we take applications'}</a></Button>
          <Button size="lg" variant="outline" className="rounded-full bg-white/70" asChild><a href="#tracks">Browse tracks</a></Button>
        </div>
      </PageIntro>

      {/* How it works */}
      <section className="py-14 px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto">
          <h2 className="font-display text-3xl font-bold text-foreground mb-8 text-center">How it works</h2>
          <ol className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {ATTACHMENT_STEPS.map((s, i) => (
              <li key={s.title} className="p-5 rounded-lg bg-card border border-border">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-bold mb-3">
                  {i + 1}
                </span>
                <p className="font-bold text-foreground mb-1">{s.title}</p>
                <p className="text-sm text-muted-foreground leading-relaxed">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Tracks */}
      <section id="tracks" className="py-14 px-4 sm:px-6 lg:px-8 bg-secondary scroll-mt-24">
        <div className="max-w-6xl mx-auto">
          <h2 className="font-display text-3xl font-bold text-foreground mb-2 text-center">Choose your track</h2>
          <p className="text-sm text-muted-foreground text-center mb-10">
            Not sure which fits? Pick the closest one and tell us more in your note.
          </p>
          <div className="space-y-10">
            {TRACK_GROUPS.map((group) => (
              <div key={group}>
                <p className="text-base font-semibold text-primary mb-4">{group}</p>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {ATTACHMENT_TRACKS.filter((t) => t.group === group).map((t) => (
                    <article key={t.id} className="p-5 rounded-lg bg-card border border-border hover:border-primary/30 transition-colors">
                      <h3 className="font-bold text-foreground mb-1">{t.title}</h3>
                      <p className="text-xs text-primary font-semibold mb-3">Best for: {t.forStudents}</p>
                      <p className="text-sm text-muted-foreground leading-relaxed mb-3">{t.tasks}</p>
                      <p className="text-xs text-muted-foreground">
                        <span className="font-semibold text-foreground">You will leave with: </span>{t.deliverable}
                      </p>
                    </article>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* What you get */}
      <section className="py-14 px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto">
          <h2 className="font-display text-3xl font-bold text-foreground mb-6 text-center">What you get</h2>
          <ul className="grid gap-3">
            {ATTACHMENT_BENEFITS.map((b) => (
              <li key={b} className="flex items-start gap-3 p-4 rounded-md bg-card border border-border text-sm text-foreground">
                <span className="mt-1 h-2 w-2 rounded-full bg-primary shrink-0" aria-hidden="true" />
                {b}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Apply */}
      <section id="apply" className="py-14 px-4 sm:px-6 lg:px-8 bg-secondary scroll-mt-24">
        <div className="max-w-3xl mx-auto">
          {open ? (
            <>
              <h2 className="font-display text-3xl font-bold text-foreground mb-2 text-center">Apply for a placement</h2>
              <p className="text-sm text-muted-foreground text-center mb-8">
                It takes about five minutes. Applications are reviewed on a rolling basis.
              </p>
              <div className="p-6 sm:p-8 rounded-lg bg-card border border-border">
                <AttachmentApplyForm />
              </div>
            </>
          ) : (
            <div role="status" className="p-6 sm:p-8 rounded-lg bg-card border border-border text-center">
              <h2 className="font-display text-3xl font-bold text-foreground mb-3">Applications are closed for now</h2>
              <p className="text-muted-foreground leading-relaxed mb-6 max-w-xl mx-auto">
                We open attachment and internship applications when we have places for students, and we read every
                application we get. When the next intake opens, the form appears here and the intake is listed on our
                careers page.
              </p>
              <Button className="rounded-full" asChild><Link href="/careers">See the careers page</Link></Button>
            </div>
          )}
        </div>
      </section>

      {/* FAQ */}
      <section className="py-14 px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto">
          <h2 className="font-display text-3xl font-bold text-foreground mb-6 text-center">Questions</h2>
          <div className="space-y-3">
            {ATTACHMENT_FAQ.map((f) => (
              <details key={f.q} className="group rounded-md bg-card border border-border p-4">
                <summary className="cursor-pointer font-semibold text-foreground text-sm list-none flex items-center justify-between">
                  {f.q}
                  <span className="text-primary transition-transform group-open:rotate-45 text-lg leading-none" aria-hidden="true">+</span>
                </summary>
                <p className="mt-3 text-sm text-muted-foreground leading-relaxed">{f.a}</p>
              </details>
            ))}
          </div>
          <p className="text-sm text-muted-foreground text-center mt-8">
            Still have a question? Email{' '}
            <a href={`mailto:${SITE.emails.careers}`} className="text-primary font-semibold hover:underline">{SITE.emails.careers}</a>{' '}
            or message us on{' '}
            <a href={SITE.whatsapp} className="text-primary font-semibold hover:underline">WhatsApp</a>.
          </p>
          <p className="text-sm text-center mt-3">
            <Link href="/careers" className="text-primary font-semibold hover:underline">All careers</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
