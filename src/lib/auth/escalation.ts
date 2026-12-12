import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import type { DigitikaSession } from '@/lib/auth/rbac';

/**
 * Privilege-escalation guard for user and role administration.
 *
 * A Digitika admin manages staff and roles, but can only hand out what they hold
 * themselves: they cannot grant a role, or put a permission on a role, that carries a
 * permission missing from their own set, and they cannot change or remove someone whose
 * role is wider than theirs. The platform bypass (super admin) is never limited.
 */
export function missingPermissions(session: DigitikaSession, codes: string[]): string[] {
  if (session.isBypass || session.permissions.includes('*')) return [];
  const held = new Set(session.permissions);
  return [...new Set(codes)].filter((c) => !held.has(c));
}

export async function rolePermissionCodes(roleCode: string): Promise<string[]> {
  const rows = await prisma.digitikaRolePermission.findMany({
    where: { role: { code: roleCode } },
    select: { permission: { select: { code: true } } },
  });
  return rows.map((r) => r.permission.code);
}

function forbidden(reason: string, missing: string[]): NextResponse {
  return NextResponse.json({ error: 'Forbidden', reason, missing: missing.slice(0, 20) }, { status: 403 });
}

/** Refuses a write that would hand out permissions the caller does not hold. */
export function guardPermissionGrant(session: DigitikaSession, codes: string[]): NextResponse | null {
  const missing = missingPermissions(session, codes);
  return missing.length ? forbidden('You can only grant permissions you hold yourself', missing) : null;
}

/** Refuses assigning (or acting on someone holding) a role wider than the caller's own. */
export async function guardRole(
  session: DigitikaSession,
  roleCode: string | null | undefined,
  action: 'assign' | 'change'
): Promise<NextResponse | null> {
  if (!roleCode || session.isBypass) return null;
  const missing = missingPermissions(session, await rolePermissionCodes(roleCode));
  if (!missing.length) return null;
  return forbidden(
    action === 'assign'
      ? 'You can only assign a role whose permissions you hold yourself'
      : 'This person holds permissions you do not have, so only a platform admin can change them',
    missing
  );
}
