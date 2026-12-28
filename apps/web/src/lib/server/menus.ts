// Menüs speichern (Einstellung „menus“) und prüfen
import { getSetting, setSetting, getPage } from './db';
import { ACCENTS, ICONS } from '#lib/widgets/util.ts';
import { istGalerieSymbol } from '#lib/icons/galerie.ts';
import { LOOKS as ALL_LOOKS, type Menu, type MenuItem, type MenuLook } from '#lib/menu.ts';
import type { PageLayout } from '#lib/types.ts';

export const listMenus = (): Menu[] => getSetting<Menu[]>('menus', []);
export const menusById = (): Record<string, Menu> => Object.fromEntries(listMenus().map((m) => [m.id, m]));
export const getMenu = (id: string) => listMenus().find((m) => m.id === id) ?? null;

const LOOKS: MenuLook[] = ALL_LOOKS.map((l) => l.value);
const str = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);
const id = (v: unknown) => (/^[a-z0-9-]{1,40}$/.test(String(v)) ? String(v) : crypto.randomUUID().slice(0, 8));

/** Eingaben aus dem Designer säubern; wirft bei echten Fehlern */
export function cleanMenus(raw: unknown): Menu[] {
	if (!Array.isArray(raw)) throw new Error('Ungültige Daten.');
	if (raw.length > 30) throw new Error('Höchstens 30 Menüs.');
	return raw.map((m: Record<string, unknown>) => {
		const name = str(m.name, 40);
		if (!name) throw new Error('Jedes Menü braucht einen Namen.');
		const items = (Array.isArray(m.items) ? m.items : []).slice(0, 12).map(
			(i: Record<string, unknown>): MenuItem => ({
				id: id(i.id),
				page: str(i.page, 80),
				label: str(i.label, 30),
				icon: typeof i.icon === 'string' && (i.icon in ICONS || istGalerieSymbol(i.icon)) ? i.icon : ''
			})
		);
		for (const i of items) if (!getPage(i.page)) throw new Error(`„${name}“: Eintrag „${i.label || i.page}“ zeigt auf keine vorhandene Seite.`);
		return {
			id: id(m.id),
			name,
			items,
			look: LOOKS.includes(m.look as MenuLook) ? (m.look as MenuLook) : 'pillen',
			color: typeof m.color === 'string' && m.color in ACCENTS ? m.color : 'bernstein',
			labels: m.labels !== false
		};
	});
}
export const saveMenus = (m: Menu[]) => setSetting('menus', m);

/** Seiten, die ein Menü anbietet */
export const menuPages = (menuId: string) => getMenu(menuId)?.items.map((i) => i.page) ?? [];

/** Menüs, die per Widget auf einer Seite liegen */
export const layoutMenus = (l: PageLayout) =>
	l.widgets.filter((w) => w.type === 'menu' && typeof w.props.menu === 'string' && w.props.menu).map((w) => String(w.props.menu));
