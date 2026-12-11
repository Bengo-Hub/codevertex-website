import { NextRequest, NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { requirePermission } from '@/lib/auth/rbac';
import { digitikaPerm } from '@/lib/digitika-rbac-catalog';
import { getSignatory, signatoryPatchSchema, SignatoryError, updateSignatory } from '@/lib/certificate-signatory';
import { renderCertificatePdf } from '@/lib/certificate-pdf';
import { siteUrl } from '@/lib/certificates';

// GET    /api/admin/certificates/signatory            current signatory and where each value comes from
// GET    /api/admin/certificates/signatory?preview=1  a sample certificate PDF with the current signatory
// PATCH  /api/admin/certificates/signatory            change name, title or signature (certificates.manage)

export async function GET(req: NextRequest) {
  const guard = await requirePermission(req, digitikaPerm('certificates', 'view'));
  if ('response' in guard) return guard.response;

  if (new URL(req.url).searchParams.get('preview')) {
    const pdf = await renderCertificatePdf({
      certificateNumber: 'CV-DGT-SAMPLE',
      studentName: 'Sample Learner',
      courseName: 'Sample Course',
      issuedAt: new Date(),
      verifyUrl: `${siteUrl()}/certificates/sample`,
    });
    return new NextResponse(Buffer.from(pdf), {
      headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="certificate-sample.pdf"', 'Cache-Control': 'no-store' },
    });
  }

  const s = await getSignatory();
  return NextResponse.json({
    name: s.name,
    title: s.title,
    signature: s.signaturePng ? `data:image/png;base64,${Buffer.from(s.signaturePng).toString('base64')}` : null,
    sources: s.sources,
  });
}

export async function PATCH(req: NextRequest) {
  const guard = await requirePermission(req, digitikaPerm('certificates', 'manage'));
  if ('response' in guard) return guard.response;
  try {
    const patch = signatoryPatchSchema.parse(await req.json());
    await updateSignatory(patch, guard.session.email);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ZodError) return NextResponse.json({ error: err.issues[0]?.message ?? 'Invalid input' }, { status: 400 });
    if (err instanceof SignatoryError) return NextResponse.json({ error: err.message }, { status: 400 });
    if (err instanceof SyntaxError) return NextResponse.json({ error: 'Body is not valid JSON' }, { status: 400 });
    throw err;
  }
}
