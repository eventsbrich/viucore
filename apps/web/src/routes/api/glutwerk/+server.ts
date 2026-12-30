// Glutwerk für die Widgets. Tablets nur, wenn auf ihren Seiten ein Glutwerk-Widget liegt;
// Sollwerte der Kammern (manueller Modus) und Kernfühler setzen nur mit dem Widget „Glutwerk: Manuell“.
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deviceWidgets } from '#lib/server/devices.ts';
import { setzeSpanne, setzeZiel } from '#lib/server/glutkammern.ts';
import { beendeManuell, glutAnzeige, setzeManuell } from '#lib/server/glutwerk.ts';

export const GET: RequestHandler = async ({ locals }) => {
	const d = locals.device;
	if (!locals.user && !(d && ['glutverlauf', 'glutkammer', 'glutablauf', 'glutrezept', 'glutmanuell', 'glutrezepte'].some((t) => deviceWidgets(d, t).length))) error(403, 'Für dieses Tablet nicht freigegeben');
	return json(glutAnzeige());
};
export const POST: RequestHandler = async ({ locals, request }) => {
	const d = locals.device;
	if (!locals.user && !(d && !d.config.readOnly && deviceWidgets(d, 'glutmanuell').length)) error(403, 'Für dieses Tablet nicht freigegeben');
	const b = (await request.json().catch(() => null)) as { ort?: unknown; soll?: unknown; ende?: boolean; spanne?: unknown; wo?: unknown; fuehler?: unknown; ziel?: unknown } | null;
	try {
		if (b?.ende === true) beendeManuell();
		else if (b && 'spanne' in b) setzeSpanne(b.wo, b.spanne);
		else if (b && 'fuehler' in b) setzeZiel(b.fuehler, b.ziel);
		else setzeManuell(b?.ort, b?.soll);
	} catch (e) {
		error(400, (e as Error).message);
	}
	return json(glutAnzeige());
};
