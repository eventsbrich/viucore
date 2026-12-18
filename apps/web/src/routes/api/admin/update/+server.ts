// Fortschritt eines laufenden Updates (die Seite fragt regelmäßig nach – auch während des Neustarts)
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { helperStatus } from '#lib/server/updates.ts';
import { viucoreVersion } from '#lib/server/version.ts';

export const GET: RequestHandler = () => json({ version: viucoreVersion(), ...helperStatus() }, { headers: { 'cache-control': 'no-store' } });
