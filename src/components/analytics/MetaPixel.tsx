'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { META_PIXEL_ID } from '@/config/analytics';
import { hasAdConsent, loadMetaPixel, metaPixelReady } from '@/lib/meta-pixel';

/**
 * Loads the Meta pixel once the visitor accepts optional cookies (on this visit or an earlier
 * one), then counts a page view on every route change. Declining keeps it off.
 */
export function MetaPixel() {
  const pathname = usePathname();
  const last = useRef<string | null>(null);

  useEffect(() => {
    if (!META_PIXEL_ID) return;
    if (hasAdConsent()) loadMetaPixel(META_PIXEL_ID);
    function onConsent(e: Event) {
      if ((e as CustomEvent<string>).detail === 'accepted') {
        loadMetaPixel(META_PIXEL_ID);
        last.current = window.location.pathname;
      }
    }
    window.addEventListener('cv:cookie-consent', onConsent);
    return () => window.removeEventListener('cv:cookie-consent', onConsent);
  }, []);

  useEffect(() => {
    if (!metaPixelReady()) return;
    if (last.current === null) {
      // The first page view is sent by loadMetaPixel itself.
      last.current = pathname;
      return;
    }
    if (last.current !== pathname) {
      last.current = pathname;
      window.fbq?.('track', 'PageView');
    }
  }, [pathname]);

  return null;
}
