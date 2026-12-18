import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { checkPassword, endSessions, setPassword, useResetToken } from '#lib/server/auth.ts';

export const load: PageServerLoad = async ({ params }) => ({ valid: !!useResetToken(params.token, false) });

export const actions: Actions = {
	default: async ({ params, request }) => {
		const f = await request.formData();
		const pw = String(f.get('pw') ?? '');
		if (pw !== String(f.get('pw2') ?? '')) return fail(400, { error: 'Die Passwörter stimmen nicht überein.' });
		const err = checkPassword(pw);
		if (err) return fail(400, { error: err });
		const userId = useResetToken(params.token, true);
		if (!userId) return fail(400, { error: 'Der Link ist abgelaufen oder wurde schon benutzt.' });
		setPassword(userId, pw);
		endSessions(userId); // überall abmelden – neu anmelden mit dem neuen Passwort
		redirect(303, '/login?reset=ok');
	}
};
