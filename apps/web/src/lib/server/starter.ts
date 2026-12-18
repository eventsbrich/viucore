// Erzeugt beim Einrichten eine erste Seite aus den gefundenen Geräten
import type { HaState, PageLayout, WidgetInstance } from '#lib/types.ts';

const TECHNISCH = /segment|fritz|internet|_led|kindersicherung|child_lock|firmware|update|restart|neustart|tablet|bildschirm|kiosk|wartung|bewegungserkennung|proxy|ble_|scanner|_identify/i;

const name = (s: HaState) => String(s.attributes.friendly_name ?? s.entity_id);

export function starterLayout(states: HaState[], greetingNames: string): PageLayout {
	const weather =
		states.find((s) => s.entity_id === 'weather.home') ?? states.find((s) => s.entity_id.startsWith('weather.'));
	const toggles = [
		...states.filter((s) => s.entity_id.startsWith('light.')),
		...states.filter((s) => s.entity_id.startsWith('switch.'))
	]
		.filter((s) => !TECHNISCH.test(s.entity_id) && !TECHNISCH.test(name(s)) && s.state !== 'unavailable')
		.slice(0, 5);

	const widgets: WidgetInstance[] = [
		{ id: crypto.randomUUID(), type: 'clock', x: 64, y: 44, w: 720, h: 300, props: { names: greetingNames } }
	];
	if (weather) {
		widgets.push({ id: crypto.randomUUID(), type: 'weather', x: 860, y: 50, w: 360, h: 170, props: { entity: weather.entity_id } });
	}
	toggles.forEach((s, i) => {
		widgets.push({
			id: crypto.randomUUID(),
			type: 'toggle',
			x: 64 + i * 232,
			y: 590,
			w: 200,
			h: 170,
			props: { entity: s.entity_id, name: name(s) }
		});
	});
	return {
		version: 1,
		canvas: { w: 1280, h: 800 },
		background: weather ? { type: 'sky', weather: weather.entity_id } : { type: 'sky' },
		widgets
	};
}

/** Seitenvorlage „Multimedia“: großes Medien-Widget, Räume-Übersicht und Alexa-Durchsagen aus den vorhandenen Mediaplayern */
export function multimediaLayout(states: HaState[], canvas: { w: number; h: number }): PageLayout {
	const SPOTIFY = (s: HaState) => /spotify/i.test(s.entity_id);
	const spotify = states.find((s) => s.entity_id.startsWith('media_player.') && SPOTIFY(s));
	const players = states
		.filter((s) => s.entity_id.startsWith('media_player.') && !SPOTIFY(s))
		// erreichbare zuerst, nicht erreichbare (oft Gruppen wie „Überall“) ans Ende
		.sort((a, b) => Number(a.state === 'unavailable') - Number(b.state === 'unavailable') || name(a).localeCompare(name(b), 'de'));
	const ids = players.map((s) => s.entity_id);
	const echo = players.find((s) => s.state !== 'unavailable' && /echo/i.test(s.entity_id + name(s))) ?? players[0];
	const sx = canvas.w / 1280;
	const sy = canvas.h / 800;
	const box = (x: number, y: number, w: number, h: number) => ({ x: Math.round(x * sx), y: Math.round(y * sy), w: Math.round(w * sx), h: Math.round(h * sy) });
	const props = (pre: string, n: number, first = pre + '1Entity') =>
		Object.fromEntries(ids.slice(0, n).map((id, i) => [i === 0 ? first : `${pre}${i + 1}Entity`, id]));
	const widgets: WidgetInstance[] = [
		{ id: crypto.randomUUID(), type: 'multimedia', ...box(40, 40, 740, 430), props: { name: 'Multimedia', favorites: 'Chillout, Weihnachtsmusik, Deutschrap, Mein Mix', source: 'Spotify', alexaLang: 'de', ...(spotify ? { spotifyEntity: spotify.entity_id } : {}), ...props('player', 6, 'entity') } },
		{ id: crypto.randomUUID(), type: 'medienraeume', ...box(810, 40, 430, 720), props: { title: '', hideOffline: 'nein', ...props('player', 8) } }
	];
	if (echo) widgets.push({ id: crypto.randomUUID(), type: 'alexa', ...box(40, 500, 740, 260), props: { entity: echo.entity_id, name: '', phrases: 'Essen ist fertig, Bitte runterkommen, Gute Nacht' } });
	return { version: 1, canvas: { w: canvas.w, h: canvas.h }, background: { type: 'sky' }, widgets };
}
