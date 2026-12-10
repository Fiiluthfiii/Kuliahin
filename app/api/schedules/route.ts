import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { queueCalendarSync } from '@/lib/calendar';
import { prisma } from '@/lib/prisma';
import { parseScheduleRange } from '@/lib/utils';

// GET - Get all schedules for user
export async function GET(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const schedules = await prisma.schedule.findMany({
      where: {
        course: {
          userId: session.user.id
        }
      },
      include: {
        course: true
      },
      orderBy: {
        startTime: 'asc'
      }
    });

    return NextResponse.json({ schedules });
  } catch (error) {
    console.error('Error fetching schedules:', error);
    return NextResponse.json({ error: 'Failed to fetch schedules' }, { status: 500 });
  }
}

// POST - Create new schedule
export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const {
      courseName,
      courseCode,
      sks,
      lecturer,
      dayOfWeek,
      startTime,
      endTime,
      room,
      color,
      totalSessions,
      maxAbsences
    } = body;

    // Validate required fields
    if (!courseName || !dayOfWeek || !startTime || !endTime) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    const range = parseScheduleRange(dayOfWeek, startTime, endTime);
    if (!range) {
      return NextResponse.json(
        { error: 'Jadwal tidak valid: jam selesai harus setelah jam mulai' },
        { status: 400 }
      );
    }

    // Check if course already exists
    let course = await prisma.course.findFirst({
      where: {
        userId: session.user.id,
        name: courseName,
      }
    });

    // Create course if doesn't exist
    if (!course) {
      course = await prisma.course.create({
        data: {
          userId: session.user.id,
          name: courseName,
          code: courseCode || null,
          sks: sks ? parseInt(sks) : null,
          lecturer: lecturer || null,
          color: color || 'blue',
          totalSessions: totalSessions ? parseInt(totalSessions) : null,
          maxAbsences: maxAbsences ? parseInt(maxAbsences) : null,
        }
      });
    }

    // Create schedule
    const schedule = await prisma.schedule.create({
      data: {
        courseId: course.id,
        dayOfWeek,
        startTime: range.start,
        endTime: range.end,
        room: room || null,
      },
      include: {
        course: true
      }
    });

    queueCalendarSync(session.user.id);
    return NextResponse.json({ 
      success: true,
      schedule,
      message: 'Jadwal berhasil ditambahkan'
    });

  } catch (error) {
    console.error('Error creating schedule:', error);
    return NextResponse.json(
      { error: 'Failed to create schedule' },
      { status: 500 }
    );
  }
}

// DELETE - Delete schedule
export async function DELETE(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const scheduleId = searchParams.get('id');

    if (!scheduleId) {
      return NextResponse.json({ error: 'Schedule ID required' }, { status: 400 });
    }

    // Verify ownership
    const schedule = await prisma.schedule.findFirst({
      where: {
        id: scheduleId,
        course: {
          userId: session.user.id
        }
      }
    });

    if (!schedule) {
      return NextResponse.json({ error: 'Schedule not found' }, { status: 404 });
    }

    await prisma.schedule.delete({
      where: { id: scheduleId }
    });

    queueCalendarSync(session.user.id);
    return NextResponse.json({ 
      success: true,
      message: 'Jadwal berhasil dihapus'
    });

  } catch (error) {
    console.error('Error deleting schedule:', error);
    return NextResponse.json({ error: 'Failed to delete schedule' }, { status: 500 });
  }
}

// PUT - Update schedule
export async function PUT(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { scheduleId, dayOfWeek, startTime, endTime, room } = body;

    if (!scheduleId) {
      return NextResponse.json({ error: 'Schedule ID required' }, { status: 400 });
    }

    // Verify ownership
    const schedule = await prisma.schedule.findFirst({
      where: {
        id: scheduleId,
        course: {
          userId: session.user.id
        }
      }
    });

    if (!schedule) {
      return NextResponse.json({ error: 'Schedule not found' }, { status: 404 });
    }

    // Update schedule
    const updated = await prisma.schedule.update({
      where: { id: scheduleId },
      data: {
        ...(dayOfWeek && { dayOfWeek }),
        ...(startTime && { startTime: new Date(startTime) }),
        ...(endTime && { endTime: new Date(endTime) }),
        ...(room !== undefined && { room }),
      },
      include: {
        course: true
      }
    });

    queueCalendarSync(session.user.id);
    return NextResponse.json({ 
      success: true,
      schedule: updated,
      message: 'Jadwal berhasil diperbarui'
    });

  } catch (error) {
    console.error('Error updating schedule:', error);
    return NextResponse.json({ error: 'Failed to update schedule' }, { status: 500 });
  }
}
