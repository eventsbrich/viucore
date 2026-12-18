// Aktuelle Version der Tablet-App auf diesem Server
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { appInfo } from '#lib/server/appdist.ts';

export const GET: RequestHandler = () => {
	const a = appInfo();
	return json(a ? { available: true, ...a } : { available: false });
};
