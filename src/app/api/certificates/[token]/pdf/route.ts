import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { renderCertificatePdf } from '@/lib/certificate-pdf';
import { siteUrl } from '@/lib/certificates';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  const cert = await prisma.certificate.findUnique({ where: { verifyToken: token } });
  if (!cert || cert.revoked) {
    return NextResponse.json({ error: 'Certificate not found' }, { status: 404 });
  }
  // Earned on a provider's LMS (ICDL, Cisco): every download link opens the provider's certificate.
  if (cert.externalUrl) return NextResponse.redirect(cert.externalUrl, 302);

  // Behind the proxy req.url is the pod's own address (0.0.0.0:3000), so the public site URL is used.
  const verifyUrl = `${siteUrl()}/certificates/${cert.verifyToken}`;
  const pdfBytes = await renderCertificatePdf({
    certificateNumber: cert.certificateNumber,
    studentName: cert.studentName,
    courseName: cert.courseName,
    issuedAt: cert.issuedAt,
    verifyUrl,
  });

  return new NextResponse(Buffer.from(pdfBytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${cert.certificateNumber}.pdf"`,
      'Cache-Control': 'private, max-age=300',
    },
  });
}
