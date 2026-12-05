import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { CareersPostingDetailClient } from '@/components/careers/CareersClient';

/**
 * The posting itself loads in the browser, so the title comes from the slug (a slug such as
 * senior-backend-engineer reads as "Senior backend engineer"), unique per opening.
 */
export async function generateMetadata({ params }: { params: Promise<{ postingSlug: string }> }): Promise<Metadata> {
  const { postingSlug } = await params;
  const words = postingSlug.replace(/[-_]+/g, ' ').trim();
  const role = words ? words.charAt(0).toUpperCase() + words.slice(1) : 'Job opening';
  return pageMetadata({
    title: `${role}: job opening`,
    description: `${role}, an open position at Codevertex Africa Limited. Read the role and apply online.`,
    path: `/careers/${encodeURIComponent(postingSlug)}`,
  });
}

// Posting data is fetched in the browser from erp-api by CareersPostingDetailClient.
export const dynamic = 'force-dynamic';

export default async function CareersDetailPage({ params }: { params: Promise<{ postingSlug: string }> }) {
  const { postingSlug } = await params;

  return (
    <div className="pt-20">
      <CareersPostingDetailClient postingSlug={postingSlug} />
    </div>
  );
}
