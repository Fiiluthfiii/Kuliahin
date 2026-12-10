import { CLASSROOM } from '@/lib/google-classroom';
import { startConsent } from '@/lib/google-oauth';

export const GET = () => startConsent(CLASSROOM);
