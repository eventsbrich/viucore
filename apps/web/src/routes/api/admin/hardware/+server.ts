// Hardware-Werte des ViuCore-Rechners für die Systemseite (nur Admins, siehe RULES in hooks.server.ts)
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hardware } from '#lib/server/hardware.ts';

export const GET: RequestHandler = ({ url }) => json(hardware(url.searchParams.get('verlauf') !== '0'), { headers: { 'cache-control': 'no-store' } });
