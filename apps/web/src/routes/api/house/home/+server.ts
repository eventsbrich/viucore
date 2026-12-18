// Standort der Home-Zone aus Home Assistant (für den GPS-Anker im Haus-Editor)
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ha } from '#lib/server/ha.ts';

export const GET: RequestHandler = async () => {
	const z = ha.states.get('zone.home');
	return json(z ? { lat: Number(z.attributes.latitude), lon: Number(z.attributes.longitude) } : null);
};
