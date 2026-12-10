import { getClassroomStatus } from '@/lib/classroom';
import { getMoodleStatus } from '@/lib/moodle';
import type { SourceStatus } from '@/lib/task-import';

export interface SourceStatuses {
  moodleStatus: SourceStatus | null;
  classroomStatus: SourceStatus | null;
}

// Status sumber tugas tidak boleh membuat seluruh halaman gagal dimuat
export const orNull = <T extends SourceStatus>(status: Promise<T | null>) =>
  status.catch((error) => {
    console.error('Error loading task source status:', error);
    return null;
  });

export async function getSourceStatuses(userId: string): Promise<SourceStatuses> {
  const [moodleStatus, classroomStatus] = await Promise.all([
    orNull(getMoodleStatus(userId)),
    orNull(getClassroomStatus(userId)),
  ]);
  return { moodleStatus, classroomStatus };
}
