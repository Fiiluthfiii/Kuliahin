import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { queueCalendarSync } from '@/lib/calendar';
import { prisma } from '@/lib/prisma';
import { parseScheduleRange } from '@/lib/utils';
import { normalizeClassName } from '@/lib/course-class';

// undefined = tidak diubah, kosong/tidak valid = null
function toIntOrKeep(value: unknown, current: number | null): number | null {
  if (value === undefined) return current;
  const parsed = parseInt(String(value));
  return Number.isNaN(parsed) ? null : parsed;
}

// GET all courses for the logged-in user
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session || !session.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userId = session.user.id;

    const courses = await prisma.course.findMany({
      where: { userId },
      include: {
        schedules: {
          orderBy: { startTime: 'asc' }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    return NextResponse.json({ courses }, { status: 200 });
  } catch (error) {
    console.error('Error fetching courses:', error);
    return NextResponse.json({ error: 'Failed to fetch courses' }, { status: 500 });
  }
}

  // POST create a new course
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session || !session.user) {
      console.error('Unauthorized: No session found');
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userId = session.user.id;
    const body = await request.json();


    const {
      name,
      code,
      sks,
      lecturer,
      color,
      semester,
      totalSessions,
      maxAbsences,
      schedules // Array of { dayOfWeek, startTime: "HH:MM", endTime: "HH:MM", room } (WIB)
    } = body;

    // Validate required fields
    if (!name) {
      console.error('Validation failed: Course name is required');
      return NextResponse.json({ error: 'Course name is required' }, { status: 400 });
    }

    const className = normalizeClassName(body.className);
    if (className === undefined) {
      return NextResponse.json({ error: 'Kelas hanya boleh berisi huruf, angka, dan tanda hubung, maksimal 12 karakter' }, { status: 400 });
    }

    // Create course with schedules
    const courseData: any = {
      userId,
      name,
      code: code || null,
      className,
      sks: sks ? parseInt(sks) : null,
      lecturer: lecturer || null,
      color: color || 'blue',
      semester: semester || null,
    };

    if (totalSessions !== undefined && totalSessions !== null) {
      courseData.totalSessions = parseInt(totalSessions);
    }
    if (maxAbsences !== undefined && maxAbsences !== null) {
      courseData.maxAbsences = parseInt(maxAbsences);
    }

    if (schedules && schedules.length > 0) {
      const scheduleRows = [];
      for (const schedule of schedules) {
        const range = parseScheduleRange(schedule.dayOfWeek, schedule.startTime, schedule.endTime);
        if (!range) {
          return NextResponse.json(
            { error: 'Jadwal tidak valid: jam selesai harus setelah jam mulai' },
            { status: 400 }
          );
        }
        scheduleRows.push({
          dayOfWeek: schedule.dayOfWeek,
          startTime: range.start,
          endTime: range.end,
          room: schedule.room || null
        });
      }
      courseData.schedules = { create: scheduleRows };
    }

    const course = await prisma.course.create({
      data: courseData,
      include: {
        schedules: true
      }
    });

    queueCalendarSync(userId);
    return NextResponse.json({ course, success: true }, { status: 201 });
  } catch (error: any) {
    console.error('Error creating course:', error);
    return NextResponse.json({ 
      error: 'Failed to create course', 
      details: error.message 
    }, { status: 500 });
  }
}

// PUT update an existing course
export async function PUT(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session || !session.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userId = session.user.id;
    const body = await request.json();

    const {
      id,
      name,
      code,
      sks,
      lecturer,
      color,
      semester,
      totalSessions,
      maxAbsences
    } = body;

    if (!id) {
      return NextResponse.json({ error: 'Course ID is required' }, { status: 400 });
    }

    // Verify course belongs to user
    const existingCourse = await prisma.course.findUnique({
      where: { id }
    });

    if (!existingCourse || existingCourse.userId !== userId) {
      return NextResponse.json({ error: 'Course not found' }, { status: 404 });
    }

    const className = normalizeClassName(body.className);
    if (className === undefined) {
      return NextResponse.json({ error: 'Kelas hanya boleh berisi huruf, angka, dan tanda hubung, maksimal 12 karakter' }, { status: 400 });
    }

    // Update course
    const course = await prisma.course.update({
      where: { id },
      data: {
        name: name || existingCourse.name,
        code: code !== undefined ? code : existingCourse.code,
        className: body.className !== undefined ? className : existingCourse.className,
        sks: toIntOrKeep(sks, existingCourse.sks),
        lecturer: lecturer !== undefined ? lecturer : existingCourse.lecturer,
        color: color || existingCourse.color,
        semester: semester !== undefined ? semester : existingCourse.semester,
        totalSessions: toIntOrKeep(totalSessions, existingCourse.totalSessions),
        maxAbsences: toIntOrKeep(maxAbsences, existingCourse.maxAbsences)
      },
      include: {
        schedules: true
      }
    });

    queueCalendarSync(userId);
    return NextResponse.json({ course }, { status: 200 });
  } catch (error) {
    console.error('Error updating course:', error);
    return NextResponse.json({ error: 'Failed to update course' }, { status: 500 });
  }
}

// DELETE a course
export async function DELETE(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session || !session.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userId = session.user.id;
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Course ID is required' }, { status: 400 });
    }

    // Verify course belongs to user
    const existingCourse = await prisma.course.findUnique({
      where: { id }
    });

    if (!existingCourse || existingCourse.userId !== userId) {
      return NextResponse.json({ error: 'Course not found' }, { status: 404 });
    }

    // Delete course (cascades to schedules)
    await prisma.course.delete({
      where: { id }
    });

    queueCalendarSync(userId);
    return NextResponse.json({ message: 'Course deleted successfully' }, { status: 200 });
  } catch (error) {
    console.error('Error deleting course:', error);
    return NextResponse.json({ error: 'Failed to delete course' }, { status: 500 });
  }
}
