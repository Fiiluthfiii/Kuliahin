import type { NextRequest } from 'next/server';
import { connectClassroom } from '@/lib/classroom';
import { CLASSROOM } from '@/lib/google-classroom';
import { finishConsent } from '@/lib/google-oauth';

export const GET = (request: NextRequest) => finishConsent(request, CLASSROOM, connectClassroom);
