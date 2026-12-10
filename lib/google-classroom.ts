// Klien tipis untuk Google Classroom API
import { googleFetch, reconnectMessage, type GoogleService } from '@/lib/google-oauth';
import { SourceError } from '@/lib/task-import';

const API_URL = 'https://classroom.googleapis.com/v1';

export const CLASSROOM: GoogleService = {
  key: 'classroom',
  label: 'Google Classroom',
  page: '/tasks',
  scopes: [
    ['https://www.googleapis.com/auth/classroom.courses.readonly'],
    [
      'https://www.googleapis.com/auth/classroom.coursework.me.readonly',
      'https://www.googleapis.com/auth/classroom.student-submissions.me.readonly',
    ],
  ],
};

export interface ClassroomCourse {
  id: string;
  name: string;
  section?: string;
}

export interface CourseWork {
  id: string;
  title?: string;
  description?: string;
  alternateLink?: string;
  updateTime?: string;
  dueDate?: { year?: number; month?: number; day?: number };
  dueTime?: { hours?: number; minutes?: number };
}

export interface StudentSubmission {
  courseWorkId: string;
  state?: string;
}

// Kelas ini saja yang tidak bisa dibaca; kelas lain tetap bisa disinkronkan
export class CourseAccessError extends SourceError {}

function toApiError(status: number, data: any): SourceError {
  const detail = JSON.stringify(data?.error?.details ?? '') + (data?.error?.message ?? '');
  console.error('Classroom API error:', status, data?.error?.status, data?.error?.message);

  if (status === 401) return new SourceError(reconnectMessage(CLASSROOM));
  if (status === 429) return new SourceError('Terlalu banyak permintaan ke Google. Coba lagi beberapa menit lagi.');
  if (/SERVICE_DISABLED|has not been used in project/.test(detail)) {
    return new SourceError('Google Classroom API belum diaktifkan di project Google Cloud.');
  }
  if (status === 403 || status === 404) {
    return new CourseAccessError('Akun ini tidak diizinkan membaca Google Classroom. Admin kampus mungkin membatasinya.');
  }
  return new SourceError('Google Classroom sedang bermasalah. Coba lagi nanti.');
}

async function listAll<T>(accessToken: string, path: string, key: string): Promise<T[]> {
  const items: T[] = [];
  let pageToken = '';

  do {
    const url = new URL(API_URL + path);
    url.searchParams.set('pageSize', '100');
    if (pageToken) url.searchParams.set('pageToken', pageToken);

    const { ok, status, data } = await googleFetch(url.toString(), { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!ok) throw toApiError(status, data);

    items.push(...(data[key] ?? []));
    pageToken = data.nextPageToken ?? '';
  } while (pageToken);

  return items;
}

export const listCourses = (accessToken: string) =>
  listAll<ClassroomCourse>(accessToken, '/courses?studentId=me&courseStates=ACTIVE', 'courses');

export const listCourseWork = (accessToken: string, courseId: string) =>
  listAll<CourseWork>(accessToken, `/courses/${encodeURIComponent(courseId)}/courseWork`, 'courseWork');

export const listSubmissions = (accessToken: string, courseId: string) =>
  listAll<StudentSubmission>(
    accessToken,
    `/courses/${encodeURIComponent(courseId)}/courseWork/-/studentSubmissions?userId=me`,
    'studentSubmissions'
  );
