import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { learnerPaths } from '@/lib/path-progress';
import { resolveDigitikaSession } from '@/lib/auth/rbac';
import { findStudentByEmail } from '@/lib/enrollment-helpers';

type EnrollmentRow = Prisma.EnrollmentGetPayload<{ include: { installments: true; cohort: true } }>;

function shapeEnrollment(e: EnrollmentRow) {
  return {
    id: e.id.toString(),
    courseId: e.courseId,
    courseName: e.courseName,
    category: e.category,
    paymentStatus: e.paymentStatus,
    paymentPlan: e.paymentPlan,
    amount: e.amount,
    totalAmount: e.totalAmount,
    currency: e.currency,
    cohort: e.cohort
      ? {
          id: e.cohort.id.toString(),
          name: e.cohort.name,
          startDate: e.cohort.startDate,
          endDate: e.cohort.endDate,
        }
      : null,
    installments: e.installments.map((item) => ({
      id: item.id.toString(),
      installmentNo: item.installmentNo,
      amount: item.amount,
      currency: item.currency,
      status: item.status,
      dueDate: item.dueDate,
      paidAt: item.paidAt,
    })),
  };
}

export async function GET(req: NextRequest) {
  try {
    const session = await resolveDigitikaSession(req);

    if (!session) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Find the local student using the signed-in account's email (any letter case).
    const match = await findStudentByEmail(session.email);
    const student = !match ? null : await prisma.studentUser.findUnique({
      where: {
        id: match.id,
      },
      include: {
        enrollments: {
          orderBy: {
            createdAt: 'desc',
          },
          include: {
            installments: {
              orderBy: {
                installmentNo: 'asc',
              },
            },
            cohort: true,
          },
        },
        // Only the columns the dashboard renders (attempt answers JSON is never sent).
        progress: { select: { lessonId: true, completedAt: true, lastPositionSec: true } },
        quizAttempts: {
          orderBy: {
            createdAt: 'desc',
          },
          select: { id: true, quizId: true, scorePct: true, passed: true, createdAt: true },
        },
        certificates: {
          where: {
            revoked: false,
          },
          orderBy: {
            issuedAt: 'desc',
          },
        },
      },
    });

    if (!student) {
      return NextResponse.json(
        {
          error: 'Student account not found',
          email: session.email,
        },
        { status: 404 }
      );
    }

    // A course bought twice (a retried checkout) is listed once, the paid row first.
    const paid = (status: string) => status === 'succeeded' || status === 'paid';
    const byCourse = new Map<string, (typeof student.enrollments)[number]>();
    for (const e of student.enrollments) {
      const kept = byCourse.get(e.courseId);
      if (!kept || (!paid(kept.paymentStatus) && paid(e.paymentStatus))) byCourse.set(e.courseId, e);
    }
    const enrollments = [...byCourse.values()].map(shapeEnrollment);
    // Career paths are extra: the dashboard still opens without them.
    const paths = await learnerPaths(student.id).catch((err) => {
      console.error('[students/me] career paths failed', err);
      return [];
    });

    return NextResponse.json({
      student: {
        id: student.id,
        email: student.email,
        fullName: student.fullName,
        phone: student.phone,
        createdAt: student.createdAt,
      },

      // Newest first; the dashboard opens on the first one.
      enrollments,
      paths,

      progress: student.progress.map((item) => ({
        lessonId: item.lessonId,
        completedAt: item.completedAt,
        lastPositionSec: item.lastPositionSec,
      })),

      quizAttempts: student.quizAttempts.map((item) => ({
        id: item.id,
        quizId: item.quizId,
        scorePct: item.scorePct,
        passed: item.passed,
        createdAt: item.createdAt,
      })),

      certificates: student.certificates.map((certificate) => ({
        id: certificate.id,
        certificateNumber: certificate.certificateNumber,
        verifyToken: certificate.verifyToken,
        courseId: certificate.courseId,
        courseName: certificate.courseName,
        issuedAt: certificate.issuedAt,
      })),
    });
  } catch (error) {
    console.error('Student dashboard error:', error);

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
