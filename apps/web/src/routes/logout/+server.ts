// Abmelden (nur per POST, damit kein Link/Bild jemanden abmeldet)
import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deleteSession, SESSION_COOKIE } from '#lib/server/auth.ts';

export const POST: RequestHandler = ({ cookies }) => {
	const id = cookies.get(SESSION_COOKIE);
	if (id) deleteSession(id);
	cookies.delete(SESSION_COOKIE, { path: '/' });
	redirect(303, '/login');
};
