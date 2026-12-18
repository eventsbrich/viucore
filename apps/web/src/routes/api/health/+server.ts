import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ha } from '#lib/server/ha.ts';

// „app: viucore“ erkennt die Tablet-App bei der Suche im Netz
export const GET: RequestHandler = () => json({ ok: true, app: 'viucore', ha: ha.status });
