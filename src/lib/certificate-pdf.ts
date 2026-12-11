import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { degrees, PDFDocument, PDFFont, PDFPage, StandardFonts, rgb, type RGB } from 'pdf-lib';
import { getSignatory } from '@/lib/certificate-signatory';

// The Digitika certificate, laid out like the certificates learners already know from Udacity and
// similar schools: a framed page, the academy logo at the top, a "verified" seal, the course as the
// title, "Certificate of completion", the learner's name over a rule, the signatory at the bottom
// left and the month, year and certificate number at the bottom right. The verify link is printed so
// anyone can check it.

interface CertificateData {
  certificateNumber: string;
  studentName: string;
  courseName: string;
  issuedAt: Date;
  verifyUrl: string;
}

// Site palette (src/app/globals.css): plum #9B2C6B, gold #C8963E, ink #1F1A24.
const PLUM = rgb(0.608, 0.173, 0.42);
const GOLD = rgb(0.784, 0.588, 0.243);
const INK = rgb(0.122, 0.102, 0.141);
const MUTED = rgb(0.42, 0.4, 0.45);

let logoCache: { full: Uint8Array; mark: Uint8Array } | null = null;
async function logos() {
  if (!logoCache) {
    const dir = path.join(process.cwd(), 'public', 'images', 'brand');
    const [full, mark] = await Promise.all([readFile(path.join(dir, 'logo-full.png')), readFile(path.join(dir, 'logo-mark.png'))]);
    logoCache = { full, mark };
  }
  return logoCache;
}

function spaced(text: string): string {
  return text.toUpperCase().split('').join(' ');
}

function fitSize(font: PDFFont, text: string, size: number, maxWidth: number): number {
  let s = size;
  while (s > 10 && font.widthOfTextAtSize(text, s) > maxWidth) s -= 1;
  return s;
}

function centered(page: PDFPage, text: string, y: number, font: PDFFont, size: number, color: RGB, cx: number) {
  page.drawText(text, { x: cx - font.widthOfTextAtSize(text, size) / 2, y, size, font, color });
}

/** Text on a circle, centred at the top (angle 90) or bottom (angle 270). */
function arcText(page: PDFPage, text: string, cx: number, cy: number, r: number, font: PDFFont, size: number, color: RGB, top: boolean) {
  const chars = text.split('');
  const widths = chars.map((c) => font.widthOfTextAtSize(c, size));
  const total = widths.reduce((a, b) => a + b, 0);
  const span = total / r; // radians
  let a = top ? Math.PI / 2 + span / 2 : (3 * Math.PI) / 2 - span / 2;
  chars.forEach((c, i) => {
    const step = widths[i] / r;
    const mid = top ? a - step / 2 : a + step / 2;
    const x = cx + r * Math.cos(mid);
    const y = cy + r * Math.sin(mid);
    const rot = top ? mid - Math.PI / 2 : mid + Math.PI / 2;
    // Shift back by half the glyph along its baseline so it sits centred on the arc.
    const ox = (widths[i] / 2) * Math.cos(rot);
    const oy = (widths[i] / 2) * Math.sin(rot);
    page.drawText(c, { x: x - ox, y: y - oy, size, font, color, rotate: degrees((rot * 180) / Math.PI) });
    a = top ? a - step : a + step;
  });
}

function star(page: PDFPage, cx: number, cy: number, r: number, color: RGB) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const ang = Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    pts.push(`${i === 0 ? 'M' : 'L'} ${rr * Math.cos(ang)} ${-rr * Math.sin(ang)}`);
  }
  page.drawSvgPath(`${pts.join(' ')} Z`, { x: cx, y: cy, color });
}

export async function renderCertificatePdf(data: CertificateData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${data.courseName}: certificate ${data.certificateNumber}`);
  doc.setAuthor('Digitika Academy by Codevertex Africa Limited');
  const page = doc.addPage([842, 595]); // A4 landscape
  const { width, height } = page.getSize();
  const cx = width / 2;

  const [serif, serifBold, sans, sansBold, italic] = await Promise.all([
    doc.embedFont(StandardFonts.TimesRoman),
    doc.embedFont(StandardFonts.TimesRomanBold),
    doc.embedFont(StandardFonts.Helvetica),
    doc.embedFont(StandardFonts.HelveticaBold),
    doc.embedFont(StandardFonts.TimesRomanItalic),
  ]);
  const { full, mark } = await logos();
  const [logoFull, logoMark] = await Promise.all([doc.embedPng(full), doc.embedPng(mark)]);

  // Frame: a band of thin plum rules between two gold lines, like a guilloche border.
  page.drawRectangle({ x: 0, y: 0, width, height, color: rgb(1, 1, 1) });
  for (let i = 0; i < 7; i++) {
    const inset = 22 + i * 2;
    page.drawRectangle({
      x: inset, y: inset, width: width - inset * 2, height: height - inset * 2,
      borderColor: i === 0 || i === 6 ? GOLD : PLUM, borderWidth: i === 0 || i === 6 ? 1.2 : 0.4, borderOpacity: i === 0 || i === 6 ? 1 : 0.55,
    });
  }

  // Watermark: the academy mark, large and faint, behind the text.
  const wm = 300;
  page.drawImage(logoMark, { x: cx - wm / 2, y: height / 2 - wm / 2 - 20, width: wm, height: wm, opacity: 0.05 });

  // Logo at the top centre.
  const logoH = 62;
  const logoW = (logoFull.width / logoFull.height) * logoH;
  page.drawImage(logoFull, { x: cx - logoW / 2, y: height - 60 - logoH, width: logoW, height: logoH });

  // Seal at the top right.
  const sx = width - 125, sy = height - 115, sr = 52;
  page.drawCircle({ x: sx, y: sy, size: sr, borderColor: PLUM, borderWidth: 3 });
  page.drawCircle({ x: sx, y: sy, size: sr - 6, borderColor: PLUM, borderWidth: 0.8 });
  arcText(page, 'DIGITIKA ACADEMY', sx, sy, sr - 15, sansBold, 7, PLUM, true);
  arcText(page, 'CODEVERTEX AFRICA', sx, sy, sr - 15, sansBold, 7, PLUM, false);
  centered(page, 'VERIFIED', sy + 6, sansBold, 8, PLUM, sx);
  centered(page, 'CERTIFICATE OF', sy - 4, sansBold, 6.5, PLUM, sx);
  centered(page, 'COMPLETION', sy - 13, sansBold, 6.5, PLUM, sx);
  for (const dx of [-14, 0, 14]) star(page, sx + dx, sy + 20, 3.2, GOLD);

  // Course title, the certificate line, the learner.
  const titleSize = fitSize(serif, data.courseName, 30, width - 220);
  centered(page, data.courseName, height - 250, serif, titleSize, PLUM, cx);
  centered(page, spaced('Certificate of completion'), height - 285, sans, 11, INK, cx);
  centered(page, 'Awarded to', height - 312, italic, 13, MUTED, cx);
  const nameSize = fitSize(serifBold, data.studentName, 32, width - 260);
  centered(page, data.studentName, height - 355, serifBold, nameSize, INK, cx);
  page.drawLine({ start: { x: cx - 230, y: height - 370 }, end: { x: cx + 230, y: height - 370 }, thickness: 0.7, color: MUTED, opacity: 0.6 });

  // Signatory at the bottom left: the signature image (if configured) sitting on a line, then the
  // name and the title.
  const sig = await getSignatory();
  const leftX = 170;
  const sigPng = sig.signaturePng;
  if (sigPng) {
    try {
      const img = await doc.embedPng(sigPng);
      const h = 46;
      const w = Math.min((img.width / img.height) * h, 200);
      page.drawImage(img, { x: leftX - w / 2, y: 130, width: w, height: (img.height / img.width) * w });
    } catch (err) {
      console.warn('[certificate-pdf] signature image unreadable:', err instanceof Error ? err.message : err);
    }
  }
  page.drawLine({ start: { x: leftX - 110, y: 128 }, end: { x: leftX + 110, y: 128 }, thickness: 0.7, color: MUTED });
  if (sig.name) centered(page, spaced(sig.name), 110, sansBold, 10, PLUM, leftX);
  centered(page, sig.title, sig.name ? 94 : 110, sans, 10, INK, leftX);

  // Date and number at the bottom right.
  const rightX = width - 200;
  const month = data.issuedAt.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  centered(page, month, 136, serif, 15, INK, rightX);
  page.drawLine({ start: { x: rightX - 100, y: 128 }, end: { x: rightX + 100, y: 128 }, thickness: 0.7, color: MUTED });
  centered(page, data.certificateNumber, 110, sans, 10, PLUM, rightX);

  centered(page, `Verify at ${data.verifyUrl}`, 54, sans, 8, MUTED, cx);
  return doc.save();
}
