// The badge medallion, drawn as SVG so every badge has an image without a designer: a ring with the
// academy name round the top and the course round the bottom, the badge's emoji in the middle and a
// ribbon with its name across, in the style of Credly badges. Colours follow the badge kind. A badge
// with its own designed image (imageUrl) uses that instead. Pure, so it renders on the server, in
// routes and in tests alike.

const KIND_COLORS: Record<string, { ring: string; ribbon: string; text: string }> = {
  session: { ring: '#9B2C6B', ribbon: '#9B2C6B', text: '#FFFFFF' },
  level: { ring: '#C8963E', ribbon: '#C8963E', text: '#1F1A24' },
  project: { ring: '#1F7A6D', ribbon: '#1F7A6D', text: '#FFFFFF' },
  recognition: { ring: '#3B4FA3', ribbon: '#3B4FA3', text: '#FFFFFF' },
};

const KIND_LABEL: Record<string, string> = {
  session: 'SESSION BADGE',
  level: 'LEVEL BADGE',
  project: 'PROJECT BADGE',
  recognition: 'RECOGNITION',
};

export function escapeXml(s: string): string {
  return s.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]!);
}

function clip(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}.` : s;
}

export interface BadgeArtInput {
  id: string; // unique per document, for the SVG path ids
  name: string;
  kind: string;
  emoji?: string | null;
  courseLabel: string;
  /** Leave the emoji out (for PNG renderers without colour emoji fonts). */
  noEmoji?: boolean;
}

export function badgeSvg({ id, name, kind, emoji, courseLabel, noEmoji }: BadgeArtInput): string {
  const c = KIND_COLORS[kind] ?? KIND_COLORS.session;
  const pid = id.replace(/[^a-zA-Z0-9_-]/g, '');
  const title = clip(name.toUpperCase(), 22);
  const titleSize = title.length > 18 ? 20 : title.length > 13 ? 24 : 30;
  const bottom = clip(courseLabel.toUpperCase(), 30);
  const centre = noEmoji || !emoji
    ? `<g transform="translate(200 150)" fill="${c.ring}">${[-36, 0, 36].map((x) => `<path transform="translate(${x} 0) scale(1.6)" d="M0,-10 L2.9,-3.1 L9.5,-3.1 L4.2,1.2 L6.2,8 L0,4 L-6.2,8 L-4.2,1.2 L-9.5,-3.1 L-2.9,-3.1 Z"/>`).join('')}</g>`
    : `<text x="200" y="168" text-anchor="middle" font-size="64">${escapeXml(emoji)}</text>`;
  // Straight lines, not text on a path: server-side renderers (sharp) drop textPath.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" role="img" aria-label="${escapeXml(name)} badge" data-id="${pid}">
  <circle cx="200" cy="200" r="190" fill="#FFFFFF"/>
  <circle cx="200" cy="200" r="184" fill="none" stroke="${c.ring}" stroke-width="12"/>
  <circle cx="200" cy="200" r="168" fill="none" stroke="${c.ring}" stroke-width="2" stroke-opacity="0.5"/>
  <text x="200" y="88" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="17" letter-spacing="3" fill="${c.ring}">DIGITIKA ACADEMY</text>
  <line x1="150" y1="100" x2="250" y2="100" stroke="${c.ring}" stroke-width="1.5" stroke-opacity="0.5"/>
  ${centre}
  <path d="M 18 196 L 382 196 L 368 226 L 382 256 L 18 256 L 32 226 Z" fill="${c.ribbon}"/>
  <text x="200" y="${226 + titleSize / 3}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-weight="800" font-size="${titleSize}" letter-spacing="1.5" fill="${c.text}">${escapeXml(title)}</text>
  <text x="200" y="292" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="13" letter-spacing="2.5" fill="${c.ring}">${KIND_LABEL[kind] ?? 'BADGE'}</text>
  <text x="200" y="322" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="${bottom.length > 22 ? 11 : 13}" letter-spacing="1.2" fill="#6B6672">${escapeXml(bottom)}</text>
</svg>`;
}

/** LinkedIn "Add licence or certification" link, prefilled (LinkedIn's documented add-to-profile URL). */
export function linkedInAddUrl(p: { name: string; issuedAt: Date; url: string; certId: string; organizationName?: string }): string {
  const q = new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: p.name,
    organizationName: p.organizationName ?? 'Digitika Academy by Codevertex',
    issueYear: String(p.issuedAt.getUTCFullYear()),
    issueMonth: String(p.issuedAt.getUTCMonth() + 1),
    certUrl: p.url,
    certId: p.certId,
  });
  return `https://www.linkedin.com/profile/add?${q.toString()}`;
}

export function linkedInShareUrl(url: string): string {
  return `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`;
}
