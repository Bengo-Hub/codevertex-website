import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { SITE } from '@/lib/constants';

export const metadata: Metadata = pageMetadata({
  title: 'Privacy Policy',
  description: 'How Codevertex Africa Limited collects, uses, and protects your personal data.',
  path: '/privacy-policy',
});

const LAST_UPDATED = '10 December 2026';

export default function PrivacyPolicyPage() {
  return (
    <div>
      <section className="border-b border-border pt-28 lg:pt-36 pb-10 px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto">
          <h1 className="font-display text-4xl sm:text-5xl font-bold text-foreground tracking-tight">Privacy policy</h1>
          <p className="text-muted-foreground mt-3 text-sm">Last updated {LAST_UPDATED}</p>
        </div>
      </section>

      <section className="py-14 px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto prose prose-neutral dark:prose-invert prose-headings:font-display prose-headings:font-bold prose-headings:tracking-tight prose-a:text-primary">
          <p>
            Codevertex Africa Limited (&ldquo;Codevertex&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;) respects your privacy and is
            committed to protecting the personal data you share with us through this website, our Digitika
            Academy programmes, and our software products. This policy explains what we collect, why, and the
            choices you have.
          </p>

          <h2>Information we collect</h2>
          <ul>
            <li><strong>Information you provide:</strong> your name, email, phone number, date of birth, and
              related details when you contact us, enrol in a course, or request a service.</li>
            <li><strong>Payment information:</strong> enrolment and billing details are processed by our
              payment partners (e.g. Paystack and M-Pesa). We do not store full card details on our servers.</li>
            <li><strong>Usage information:</strong> basic technical data such as pages visited and device type,
              collected to keep the site secure and improve it.</li>
          </ul>

          <h2>How we use your information</h2>
          <ul>
            <li>To process course enrolments, payments, and certifications.</li>
            <li>To respond to enquiries and provide customer support.</li>
            <li>To send you information about your enrolment and, where you have opted in, relevant updates.</li>
            <li>To meet our legal, accounting, and regulatory obligations.</li>
          </ul>

          <h2>Sharing your information</h2>
          <p>
            We do not sell your personal data. We share it only with service providers who help us operate
            (such as payment processors and communication providers), and where required by law. These parties
            are permitted to use your data only to perform services on our behalf.
          </p>
          <p>
            <strong>Advertising on Meta (Facebook and Instagram):</strong> when you send us an enquiry or sign up
            through one of our Meta ads, we tell Meta that a lead came in so it can measure our ads and show them
            to people likely to be interested. We send your email address and phone number only as a one-way
            code (a SHA-256 hash) that cannot be turned back into the original, together with the ad click
            reference where there is one. If you accept optional cookies, the Meta pixel on this site also
            records page visits and enquiries. Meta processes this under its own{' '}
            <a href="https://www.facebook.com/privacy/policy" target="_blank" rel="noopener noreferrer">
              privacy policy
            </a>
            . You can decline optional cookies at any time, and you can ask us to stop sharing your details for
            advertising.
          </p>

          <h2>Data retention &amp; security</h2>
          <p>
            We keep personal data only for as long as necessary for the purposes described above or as required
            by law, and we apply appropriate technical and organisational measures to protect it.
          </p>

          <h2>Your rights</h2>
          <p>
            You may request access to, correction of, or deletion of your personal data, and you may withdraw
            consent to marketing communications at any time. To exercise these rights, contact us using the
            details below.
          </p>

          <h2>Kenya Data Protection Act, 2019</h2>
          <p>
            As a data controller and processor operating in Kenya, Codevertex Africa Limited processes personal
            data in accordance with the Kenya Data Protection Act, 2019 and the regulations issued under it. In
            addition to the rights described above, this means you may:
          </p>
          <ul>
            <li>request confirmation of whether we hold personal data about you, and obtain a copy of it;</li>
            <li>object to processing that is not based on your consent or another lawful basis;</li>
            <li>lodge a complaint with the Office of the Data Protection Commissioner (ODPC) if you believe
              your data has been mishandled.</li>
          </ul>
          <p>
            We rely on consent, contractual necessity (e.g. enrolling you in a course or delivering a service
            you requested), and legal obligation as our lawful bases for processing, depending on the activity.
          </p>

          <h2>Cookies</h2>
          <p>
            We use a small number of cookies: strictly necessary cookies that keep the site and admin panel
            working (e.g. session state), and optional analytics and advertising cookies (Google and the Meta
            pixel) that help us understand how the site is used and measure our ads. On your first visit, a cookie banner lets you accept or decline the optional cookies.
            Strictly necessary cookies cannot be disabled, as the site cannot function without them. You can
            change your choice at any time via the &ldquo;Cookie settings&rdquo; link in the site footer.
          </p>

          <h2>Contact us</h2>
          <p>
            For any privacy questions or requests, email{' '}
            <a href={`mailto:${SITE.emails.legal}`}>{SITE.emails.legal}</a> or reach us via
            our <a href="/contact">contact page</a>.
          </p>
        </div>
      </section>
    </div>
  );
}
