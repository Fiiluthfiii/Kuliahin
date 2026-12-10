import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from '@/lib/prisma';
import { formatDate, extractInitials, getCurrentSemester } from '@/lib/utils';
import SettingsClient from './SettingsClient';

export default async function SettingsPage() {
  // Get session from NextAuth
  const session = await getServerSession(authOptions);
  

  // Redirect to login if not authenticated
  if (!session || !session.user) {
    redirect('/login');
  }

  const userId = session.user.id;

  // Fetch user data with courses
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      accounts: { where: { provider: 'google' }, select: { id: true } },
      courses: {
        include: {
          schedules: true
        }
      }
    }
  });

  if (!user) {
    console.error("❌ User not found:", userId);
    redirect('/login');
  }


  const today = new Date();
  const formattedDate = formatDate(today);
  const semester = getCurrentSemester();
  const userInitials = extractInitials(user.name || 'User');
  const totalSKS = user.courses.reduce((sum, course) => sum + (course.sks || 0), 0);

  const userData = {
    name: user.name || '',
    email: user.email || '',
    image: user.image || null,
    nim: user.nim || '',
    major: user.major || '',
    ipk: user.ipk ? user.ipk.toString() : '',
    ips: user.ips ? user.ips.toString() : '',
    whatsapp: user.whatsapp || '',
    nickname: user.nickname || '',
    bio: user.bio || '',
    yearEnrolled: user.yearEnrolled || '',
    currentSemester: user.currentSemester || '',
    academicAdvisor: user.academicAdvisor || '',
    targetIps: user.targetIps ? user.targetIps.toString() : '',
    faculty: user.faculty || '',
    university: user.university || ''
  };

  return (
    <SettingsClient 
      userData={userData}
      formattedDate={formattedDate}
      semester={semester}
      userInitials={userInitials}
      totalSKS={totalSKS}
      googleLinked={user.accounts.length > 0}
    />
  );
}

