// Rezeptliste am Tablet: lesen, starten und beenden nur mit dem Widget „Glutwerk: Rezeptliste“
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deviceWidgets } from '#lib/server/devices.ts';
import { aktiviere, pruefeWarten, rezeptListe, starteRezept } from '#lib/server/glutwerk.ts';

const erlaubt = (locals: App.Locals, schreiben: boolean) => {
	const d = locals.device;
	if (!locals.user && !(d && !(schreiben && d.config.readOnly) && deviceWidgets(d, 'glutrezepte').length)) error(403, 'Für dieses Tablet nicht freigegeben');
};
export const GET: RequestHandler = async ({ locals }) => {
	erlaubt(locals, false);
	return json(rezeptListe());
};
export const POST: RequestHandler = async ({ locals, request }) => {
	erlaubt(locals, true);
	const b = (await request.json().catch(() => null)) as { id?: unknown; wann?: unknown; kammer?: unknown; stopp?: boolean; weiter?: boolean } | null;
	try {
		if (b?.stopp === true) aktiviere('');
		else if (b?.weiter === true) pruefeWarten(Date.now(), true);
		else starteRezept(b?.id, b?.wann, b?.kammer);
	} catch (e) {
		error(400, (e as Error).message);
	}
	return json(rezeptListe());
};
