import type { NextRequest } from 'next/server';
import { connectCalendar } from '@/lib/calendar';
import { CALENDAR } from '@/lib/google-calendar';
import { finishConsent } from '@/lib/google-oauth';

export const GET = (request: NextRequest) => finishConsent(request, CALENDAR, connectCalendar);
