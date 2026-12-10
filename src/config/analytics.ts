/**
 * Google tag (Google Tag Manager container) for Google Ads conversions and site analytics.
 * NEXT_PUBLIC_GOOGLE_TAG_ID overrides it; an empty value turns the tag off.
 */
export const GOOGLE_TAG_ID: string = (process.env.NEXT_PUBLIC_GOOGLE_TAG_ID ?? 'GTM-NSN3HJ98').trim();

/**
 * Meta pixel (dataset "codevertex-fm-ads-app") for Meta ads: page views and enquiries, loaded only
 * after the visitor accepts optional cookies. NEXT_PUBLIC_META_PIXEL_ID overrides it; an empty
 * value turns it off. A pixel id is public, it ships in every page that loads it.
 */
export const META_PIXEL_ID: string = (process.env.NEXT_PUBLIC_META_PIXEL_ID ?? '1447362473394565').trim();
