// Alte Adresse der Seitenliste → Verwaltung
import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => redirect(301, '/admin/seiten');
