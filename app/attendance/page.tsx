import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from '@/lib/prisma';
import { attendanceInclude, toAttendanceData } from '@/lib/attendance-server';
import { isR2Configured } from '@/lib/r2';
import { getDayNameWIB, getMinutesOfDayWIB, toDateTimeInputWIB } from '@/lib/utils';
import Sidebar from '@/app/components/Sidebar';
import Topbar from '@/app/components/Topbar';
import AttendanceClient from './AttendanceClient';

export default async function AttendancePage() {
  const session = await getServerSession(authOptions);

  if (!session || !session.user) {
    redirect('/login');
  }

  const userId = session.user.id;

  const [user, courses, attendances] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, image: true, major: true }
    }),
    prisma.course.findMany({
      where: { userId },
      include: { schedules: true },
      orderBy: { name: 'asc' }
    }),
    prisma.attendance.findMany({
      where: { userId },
      include: attendanceInclude,
      orderBy: [{ sessionDate: 'desc' }, { createdAt: 'desc' }]
    })
  ]);

  if (!user) {
    redirect('/login');
  }

  return (
    <div className="dashboard-shell attendance-shell">
      <Sidebar activeItem="Absensi & Bukti Foto" />
      <div className="dashboard-main">
        <Topbar user={user} />
        <AttendanceClient
          initialRecords={attendances.map(toAttendanceData)}
          courses={courses.map((course) => ({
            id: course.id,
            name: course.name,
            totalSessions: course.totalSessions,
            maxAbsences: course.maxAbsences,
            schedules: course.schedules
              .sort((a, b) => getMinutesOfDayWIB(a.startTime) - getMinutesOfDayWIB(b.startTime))
              .map((schedule) => ({
                id: schedule.id,
                dayOfWeek: schedule.dayOfWeek,
                startTime: schedule.startTime.toISOString(),
                endTime: schedule.endTime.toISOString(),
                room: schedule.room
              }))
          }))}
          today={toDateTimeInputWIB().slice(0, 10)}
          todayName={getDayNameWIB()}
          photoStorageReady={isR2Configured()}
        />
      </div>
    </div>
  );
}
