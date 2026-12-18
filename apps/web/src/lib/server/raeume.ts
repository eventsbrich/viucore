// Seiten aus den Räumen (Bereichen) von Home Assistant erzeugen: je Raum eine Seite mit Licht, Rollos, Heizung, Medien, Raumklima
import { ha } from './ha';
import type { HaState, PageLayout, WidgetInstance } from '#lib/types.ts';

type Area = { area_id: string; name: string; floor_id?: string | null; icon?: string | null };
type Floor = { floor_id: string; name: string; level?: number | null };
type Ent = { entity_id: string; area_id?: string | null; device_id?: string | null; entity_category?: string | null; hidden_by?: string | null; disabled_by?: string | null };
type Dev = { id: string; area_id?: string | null };

export interface Room {
	id: string;
	name: string;
	floor: string;
	level: number;
	entities: HaState[];
	counts: { licht: number; rollo: number; heizung: number; medien: number; klima: boolean };
}

const TECHNISCH = /segment|fritz|internet|_led|kindersicherung|child_lock|firmware|update|restart|neustart|tablet|bildschirm|kiosk|wartung|bewegungserkennung|proxy|ble_|scanner|_identify|do_not_disturb|auto_off/i;
const nameOf = (s: HaState) => String(s.attributes.friendly_name ?? s.entity_id);
const dc = (s: HaState) => String(s.attributes.device_class ?? '');

/** Räume mit ihren nutzbaren Entitäten (aus Bereichs-, Etagen-, Geräte- und Entitäten-Registry) */
export async function listRooms(): Promise<Room[]> {
	const [areas, floors, ents, devs] = await Promise.all([
		ha.command<Area[]>({ type: 'config/area_registry/list' }),
		ha.command<Floor[]>({ type: 'config/floor_registry/list' }).catch(() => [] as Floor[]),
		ha.command<Ent[]>({ type: 'config/entity_registry/list' }),
		ha.command<Dev[]>({ type: 'config/device_registry/list' })
	]);
	const devArea = new Map(devs.map((d) => [d.id, d.area_id ?? null]));
	const byArea = new Map<string, HaState[]>();
	for (const e of ents) {
		if (e.entity_category || e.hidden_by || e.disabled_by) continue;
		const area = e.area_id ?? (e.device_id ? devArea.get(e.device_id) : null);
		const s = area ? ha.states.get(e.entity_id) : undefined;
		if (!area || !s || s.state === 'unavailable') continue;
		(byArea.get(area) ?? byArea.set(area, []).get(area)!).push(s);
	}
	const fl = new Map(floors.map((f) => [f.floor_id, f]));
	return areas
		.map((a) => {
			const list = byArea.get(a.area_id) ?? [];
			const has = (dom: string) => list.filter((s) => s.entity_id.startsWith(dom + '.'));
			const f = a.floor_id ? fl.get(a.floor_id) : undefined;
			return {
				id: a.area_id,
				name: a.name,
				floor: f?.name ?? '',
				level: f?.level ?? 99,
				entities: list,
				counts: {
					licht: [...has('light'), ...has('switch'), ...has('fan')].filter((s) => !TECHNISCH.test(s.entity_id) && !TECHNISCH.test(nameOf(s))).length,
					rollo: has('cover').length,
					heizung: has('climate').length,
					medien: has('media_player').length,
					klima: has('sensor').some((s) => dc(s) === 'temperature')
				}
			};
		})
		.sort((a, b) => a.level - b.level || a.floor.localeCompare(b.floor, 'de') || a.name.localeCompare(b.name, 'de'));
}

/** Seitenlayout für einen Raum (Bühne 1280×800, Widgets zeilenweise gepackt) */
export function roomLayout(room: Room): { layout: PageLayout; skipped: number } {
	const W = 1280, H = 800, M = 40, GAP = 24;
	const id = () => crypto.randomUUID().slice(0, 8);
	const short = (s: HaState) => nameOf(s).replace(new RegExp('^' + room.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*', 'i'), '').trim() || nameOf(s);
	const widgets: WidgetInstance[] = [{ id: id(), type: 'text', x: M, y: 32, w: 760, h: 80, props: { text: room.name, size: 'xl', weight: 'bold', align: 'left' } }];
	const sensors = room.entities.filter((s) => s.entity_id.startsWith('sensor.'));
	const temp = sensors.find((s) => dc(s) === 'temperature');
	let top = 140;
	if (temp) {
		const hum = sensors.find((s) => dc(s) === 'humidity');
		const co2 = sensors.find((s) => dc(s) === 'carbon_dioxide');
		widgets.push({ id: id(), type: 'room', x: W - M - 380, y: 24, w: 380, h: 190, props: { name: room.name, tempEntity: temp.entity_id, humidityEntity: hum?.entity_id ?? '', co2Entity: co2?.entity_id ?? '' } });
		top = 238;
	}
	const items: { type: string; w: number; h: number; s: HaState }[] = [];
	const of = (dom: string) => room.entities.filter((s) => s.entity_id.startsWith(dom + '.'));
	for (const s of of('climate')) items.push({ type: 'climate', w: 280, h: 210, s });
	for (const s of of('cover')) items.push({ type: 'cover', w: 320, h: 170, s });
	for (const s of of('media_player')) items.push({ type: 'media', w: 480, h: 150, s });
	for (const s of [...of('light'), ...of('fan'), ...of('switch')]) if (!TECHNISCH.test(s.entity_id) && !TECHNISCH.test(nameOf(s))) items.push({ type: 'toggle', w: 200, h: 170, s });
	// zeilenweise packen
	let x = M, y = top, rowH = 0, skipped = 0;
	for (const it of items) {
		if (x + it.w > W - M) {
			x = M;
			y += rowH + GAP;
			rowH = 0;
		}
		if (y + it.h > H - 24) {
			skipped++;
			continue;
		}
		widgets.push({ id: id(), type: it.type, x, y, w: it.w, h: it.h, props: { entity: it.s.entity_id, name: short(it.s) } });
		x += it.w + GAP;
		rowH = Math.max(rowH, it.h);
	}
	return { layout: { version: 1, canvas: { w: W, h: H }, background: { type: 'sky' }, widgets }, skipped };
}
