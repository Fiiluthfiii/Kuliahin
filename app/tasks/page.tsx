import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from '@/lib/prisma';
import { taskSelect } from '@/lib/tasks';
import { getCurrentSemester } from '@/lib/utils';
import { getSourceStatuses } from '@/lib/source-status';
import Sidebar from '@/app/components/Sidebar';
import Topbar from '@/app/components/Topbar';
import TasksClient from './TasksClient';

export default async function TasksPage() {
  const session = await getServerSession(authOptions);
  
  if (!session || !session.user) {
    redirect('/login');
  }

  const userId = session.user.id;

  const [user, courses, tasks, sourceStatuses] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, image: true, major: true, faculty: true }
    }),
    prisma.course.findMany({
      where: { userId },
      select: { id: true, name: true },
      orderBy: { name: 'asc' }
    }),
    prisma.task.findMany({
      where: { userId },
      select: taskSelect
    }),
    getSourceStatuses(userId)
  ]);

  if (!user) {
    redirect('/login');
  }

  return (
    <div className="dashboard-shell tasks-shell">
      <Sidebar activeItem="Tugas Kuliah" />
      <div className="dashboard-main">
        <Topbar user={user} />
        <TasksClient
          initialTasks={tasks.map((task) => ({
            ...task,
            deadline: task.deadline?.toISOString() ?? null,
            createdAt: task.createdAt.toISOString()
          }))}
          courses={courses}
          semester={getCurrentSemester()}
          faculty={user.faculty}
          {...sourceStatuses}
        />
      </div>
    </div>
  );
}
