/**
 * The Meta pixel in the browser. It runs only with the visitor's consent to optional cookies
 * (Kenya Data Protection Act; the cookie banner sets cv_cookie_consent). Every call is a no-op
 * until the pixel has loaded, so code can call it freely.
 */

type Fbq = ((...args: unknown[]) => void) & { callMethod?: (...a: unknown[]) => void; queue?: unknown[]; loaded?: boolean; version?: string; push?: unknown };

declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

const CONSENT_COOKIE = 'cv_cookie_consent';

/** True when the visitor accepted optional cookies. */
export function hasAdConsent(): boolean {
  if (typeof document === 'undefined') return false;
  const m = document.cookie.match(new RegExp(`(?:^|; )${CONSENT_COOKIE}=([^;]*)`));
  return (m ? decodeURIComponent(m[1]) : '') === 'accepted';
}

let loadedId = '';

/** True once the pixel script is set up on this page. */
export function metaPixelReady(): boolean {
  return loadedId !== '' && typeof window !== 'undefined' && typeof window.fbq === 'function';
}

/** Adds Meta's pixel script and sends the first page view. Calling it again does nothing. */
export function loadMetaPixel(pixelId: string): void {
  if (typeof window === 'undefined' || !pixelId || loadedId) return;
  if (!window.fbq) {
    const q: unknown[] = [];
    const f = function (...args: unknown[]) {
      if (f.callMethod) f.callMethod(...args);
      else q.push(args);
    } as Fbq;
    f.queue = q;
    f.loaded = true;
    f.version = '2.0';
    f.push = f;
    window.fbq = f;
    window._fbq = f;
    const s = document.createElement('script');
    s.async = true;
    s.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(s);
  }
  loadedId = pixelId;
  window.fbq('init', pixelId);
  window.fbq('track', 'PageView');
}

/**
 * Counts an enquiry as a Lead. eventId is the id MarketFlow's Conversions API uses for the same
 * lead, so Meta counts it once when both the browser and the server report it.
 */
export function trackMetaLead(details: { form: string; service?: string; eventId?: string }): void {
  if (!metaPixelReady()) return;
  const params = { content_name: details.form, content_category: details.service || undefined };
  if (details.eventId) window.fbq?.('track', 'Lead', params, { eventID: details.eventId });
  else window.fbq?.('track', 'Lead', params);
}
