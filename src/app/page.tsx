import type { Metadata } from 'next';
import { HeroSection } from '@/components/home/HeroSection';
import { SITE } from '@/lib/constants';
import { JsonLd, websiteJsonLd } from '@/lib/json-ld';
import { pageMetadata } from '@/lib/seo';
import { ClientLogosBar } from '@/components/home/ClientLogosBar';
import { PowerSuiteSection } from '@/components/home/PowerSuiteSection';
import { FieldWorkSection } from '@/components/home/FieldWorkSection';
import { ServicesSection } from '@/components/home/ServicesSection';
import { DigitikaTeaser } from '@/components/home/DigitikaTeaser';
import { TrustSection } from '@/components/home/TrustSection';
import { CTASection } from '@/components/home/CTASection';
import { fetchShowcaseTenants } from '@/lib/tenants';
import { fetchPublicPricing } from '@/lib/subscriptions';
import { listPublishedProjects } from '@/lib/projects-server';

const HOME_TITLE = `${SITE.name}: ${SITE.tagline}`;

export const metadata: Metadata = {
  ...pageMetadata({
    title: HOME_TITLE,
    description:
      'Business software for shops, restaurants, hotels, schools, clinics and transport operators in Kenya: POS, books, ERP, inventory and more, from one team in Kisumu.',
    path: '/',
  }),
  // The site name is already in it, so the title template is skipped here.
  title: { absolute: HOME_TITLE },
};

// Live customers, prices and projects: refreshed hourly rather than baked in at build time.
export const revalidate = 3600;

export default async function HomePage() {
  const [showcase, pricing, projects] = await Promise.all([
    fetchShowcaseTenants(),
    fetchPublicPricing(),
    listPublishedProjects(3),
  ]);

  return (
    <>
      {/* Organization is in the root layout on every page. */}
      <JsonLd data={websiteJsonLd()} />
      <HeroSection liveBusinesses={showcase.total} tenants={showcase.tenants} />
      <ClientLogosBar tenants={showcase.tenants} />
      <PowerSuiteSection pricing={pricing} />
      <FieldWorkSection projects={projects} />
      <ServicesSection />
      <DigitikaTeaser />
      <TrustSection />
      <CTASection />
    </>
  );
}
