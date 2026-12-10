import { CALENDAR } from '@/lib/google-calendar';
import { startConsent } from '@/lib/google-oauth';

export const GET = () => startConsent(CALENDAR);
