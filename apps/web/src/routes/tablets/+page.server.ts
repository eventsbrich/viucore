// Alte Adresse (u. a. aus QR-Codes bereits wartender Tablets) → Verwaltung, Code bleibt erhalten
import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => redirect(301, '/admin/tablets' + url.search);
