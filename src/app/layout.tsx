import type { Metadata, Viewport } from 'next';
import { Bricolage_Grotesque, Figtree } from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '@/components/providers/ThemeProvider';
import { Toaster } from '@/components/ui/sonner';
import { SiteShell } from '@/components/layout/SiteShell';
import { CookieConsentBanner } from '@/components/layout/CookieConsentBanner';
import { VeraWidget } from '@/components/layout/VeraWidget';
import { JsonLd, organizationJsonLd } from '@/lib/json-ld';
import { SITE } from '@/lib/constants';
import { DEFAULT_OG_IMAGE, OG_LOCALE } from '@/lib/seo';
import { GOOGLE_TAG_ID } from '@/config/analytics';
import { Suspense } from 'react';
import { AttributionCapture } from '@/components/layout/AttributionCapture';
import { MetaPixel } from '@/components/analytics/MetaPixel';

const display = Bricolage_Grotesque({
  variable: '--font-display',
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  display: 'swap',
});

const body = Figtree({
  variable: '--font-body',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
});

const DESCRIPTION =
  'Codevertex Africa Limited builds the Power Suite, business software for shops, restaurants, hotels, schools, clinics and transport operators in Kenya, and trains developers at Digitika Academy in Kisumu.';

export const metadata: Metadata = {
  title: {
    default: SITE.name,
    template: `%s | ${SITE.name}`,
  },
  description: DESCRIPTION,
  authors: [{ name: SITE.name, url: SITE.url }],
  metadataBase: new URL(SITE.url),
  // Each public page sets its own canonical (pageMetadata in src/lib/seo.ts); private areas are
  // noindex. No canonical here: one set at the root would point every other page at the home page.
  robots: { index: true, follow: true },
  openGraph: {
    type: 'website',
    locale: OG_LOCALE,
    url: '/',
    siteName: SITE.name,
    title: `${SITE.name}: ${SITE.tagline}`,
    description: DESCRIPTION,
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE.name,
    description: DESCRIPTION,
    images: [DEFAULT_OG_IMAGE.url],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#1E0F1B' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-KE" suppressHydrationWarning>
      <head>
        {/* Google tag first in <head>, as Google Ads asks (owner, 2026-11-24). */}
        {GOOGLE_TAG_ID && (
          <>
            <script async src={`https://www.googletagmanager.com/gtm.js?id=${GOOGLE_TAG_ID}`} />
            <script
              dangerouslySetInnerHTML={{
                __html: "window.dataLayer = window.dataLayer || [];\nfunction gtag(){dataLayer.push(arguments);}\ngtag('js', new Date());",
              }}
            />
          </>
        )}
        <JsonLd data={organizationJsonLd()} />
      </head>
      <body className={`${display.variable} ${body.variable} font-sans min-h-screen bg-background antialiased`}>
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} disableTransitionOnChange>
          <SiteShell>{children}</SiteShell>
          <Toaster richColors position="top-right" />
          <CookieConsentBanner />
        </ThemeProvider>
        <VeraWidget />
        <Suspense fallback={null}>
          <AttributionCapture />
          <MetaPixel />
        </Suspense>
      </body>
    </html>
  );
}
