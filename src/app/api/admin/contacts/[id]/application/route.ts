import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requirePermission } from '@/lib/auth/rbac';
import { digitikaPerm } from '@/lib/digitika-rbac-catalog';
import { prisma } from '@/lib/db';
import { isLeadId, marketflow, MarketFlowError, toAdminContact } from '@/lib/marketflow';

const schema = z.object({ kind: z.enum(['attachment', 'job', 'service_offer']) });

/**
 * Moves an enquiry that is not a sales lead to the applications: it is kept here, and MarketFlow
 * marks the lead lost with the reason. Sends nothing to the person. Safe to repeat.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requirePermission(req, digitikaPerm('contacts', 'manage'));
  if ('response' in guard) return guard.response;

  const { id } = await params;
  if (!isLeadId(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'Choose attachment, job or service offer' }, { status: 400 });
  const { kind } = parsed.data;
  try {
    const lead = await marketflow.getLead(id);
    const c = toAdminContact(lead);
    const legacyRef = `marketflow_lead:${id}`;
    await prisma.application.upsert({
      where: { legacyRef },
      update: { kind },
      create: {
        kind, legacyRef, name: c.name || c.email, email: c.email, phone: c.phone, service: c.service, message: c.message, form: c.source,
        createdAt: new Date(c.createdAt), noticeSentAt: c.noticeSentAt ? new Date(c.noticeSentAt) : null,
      },
    });
    await marketflow.patchLead(id, { status: 'lost', metadata: { not_a_lead: kind } });
    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof MarketFlowError && err.status === 404) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    console.error('[admin/contacts] move to applications', err);
    return NextResponse.json({ error: 'Could not move the enquiry. Try again shortly.' }, { status: 502 });
  }
}
