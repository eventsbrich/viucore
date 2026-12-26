import { t as tr } from '#lib/i18n.svelte.ts';

/** Restzeit für die Glutwerk-Widgets: „25 Min“, „2 Std 10 Min“, „3 Tagen“ */
export function dauer(ms: number): string {
	const m = Math.max(1, Math.ceil(ms / 60_000));
	if (m < 60) return tr('{m} Min', { m });
	if (m < 48 * 60) return tr('{h} Std {m} Min', { h: Math.floor(m / 60), m: m % 60 });
	return tr('{n} Tagen', { n: Math.floor(m / 1440) });
}
