<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Messkonzept 8 (Kaskade): Z1 am Netzanschluss (Wärmepumpentarif), Z2 dahinter für den Haushaltszweig mit PV.
	// Aus den vier Zählerständen: Wärmepumpe = Z1 − Z2, aufgeteilt in Netzstrom (WP-Tarif) und PV-Strom, dazu
	// Haushalt aus dem Netz und Einspeisung. Zeitraum über die Langzeitstatistik von Home Assistant (/api/verlauf).
	import { onMount } from 'svelte';

	let {
		title = '',
		zeitraum = 'heute',
		z1ImportEntity = '',
		z1ExportEntity = '',
		z2ImportEntity = '',
		z2ExportEntity = '',
		pvEntity = '',
		preisWp = '',
		preisHaus = '',
		verguetung = '',
		h = 400
	}: {
		title?: string;
		zeitraum?: string;
		z1ImportEntity?: string;
		z1ExportEntity?: string;
		z2ImportEntity?: string;
		z2ExportEntity?: string;
		pvEntity?: string;
		preisWp?: string;
		preisHaus?: string;
		verguetung?: string;
		h?: number;
	} = $props();
	// Kleine Kachel (z. B. 388 × 340): knappere Texte, ohne Zusatzzeile
	let k = $derived(h < 380);

	type Punkt = { t: number; v: number };
	type Geladen = { art: 'linie' | 'band' | 'summe'; punkte: Punkt[] };
	const BEREICH: Record<string, string> = { heute: '7d', gestern: '7d', '7d': '7d', '30d': '30d', jahr: '1y' };

	let werte = $state<Record<string, number | null>>({});
	let fehler = $state('');

	function fenster(z: string): [number, number] {
		const jetzt = Date.now();
		const mitternacht = new Date();
		mitternacht.setHours(0, 0, 0, 0);
		const m = mitternacht.getTime();
		if (z === 'heute') return [m, jetzt + 1];
		if (z === 'gestern') return [m - 86400_000, m];
		if (z === '7d') return [jetzt - 7 * 86400_000, jetzt + 1];
		if (z === '30d') return [jetzt - 30 * 86400_000, jetzt + 1];
		return [jetzt - 365 * 86400_000, jetzt + 1];
	}
	/** Verbrauch eines Zählers im Fenster: Summe der Statistik-Änderungen, sonst Differenz der Rohwerte */
	function menge(g: Geladen, [a, b]: [number, number]): number | null {
		const p = g.punkte;
		if (!p.length) return null;
		if (g.art === 'summe') return p.filter((x) => x.t >= a && x.t < b).reduce((s, x) => s + x.v, 0);
		const vorher = p.filter((x) => x.t <= a);
		const drin = p.filter((x) => x.t < b);
		const start = vorher.length ? vorher[vorher.length - 1] : p[0];
		const ende = drin.length ? drin[drin.length - 1] : null;
		return ende ? Math.max(0, ende.v - start.v) : null;
	}
	async function laden() {
		const z = zeitraum;
		const ids = { z1i: z1ImportEntity, z1e: z1ExportEntity, z2i: z2ImportEntity, z2e: z2ExportEntity, pv: pvEntity };
		const f = fenster(z);
		try {
			const erg = await Promise.all(
				Object.entries(ids).map(async ([k, id]) => {
					if (!id) return [k, null] as const;
					const r = await fetch(`/api/verlauf?entity=${encodeURIComponent(id)}&bereich=${BEREICH[z] ?? '7d'}`);
					return [k, r.ok ? menge((await r.json()) as Geladen, f) : null] as const;
				})
			);
			if (z === zeitraum) werte = Object.fromEntries(erg);
			fehler = '';
		} catch {
			fehler = tr('Werte nicht verfügbar');
		}
	}
	$effect(() => {
		void [zeitraum, z1ImportEntity, z1ExportEntity, z2ImportEntity, z2ExportEntity, pvEntity];
		laden();
	});
	onMount(() => {
		const iv = setInterval(laden, 10 * 60_000);
		return () => clearInterval(iv);
	});

	const zahl = (v: number | null | undefined, d = 1) => (v == null ? '–' : v.toLocaleString(gebiet(), { minimumFractionDigits: d, maximumFractionDigits: d }));
	const preis = (s: string) => {
		const n = Number(String(s).replace(',', '.'));
		return s !== '' && Number.isFinite(n) ? n : null;
	};
	const euro = (kwh: number | null, ct: number | null) => (kwh == null || ct == null ? '' : (kwh * ct / 100).toLocaleString(gebiet(), { style: 'currency', currency: 'EUR' }));

	let fertig = $derived(!!(z1ImportEntity && z1ExportEntity && z2ImportEntity && z2ExportEntity));
	// Kaskade: WP-Netzstrom = Z1-Bezug − Z2-Bezug, PV direkt in die WP = Z2-Einspeisung − Z1-Einspeisung
	let wpNetz = $derived(werte.z1i != null && werte.z2i != null ? Math.max(0, werte.z1i - werte.z2i) : null);
	let wpPv = $derived(werte.z2e != null && werte.z1e != null ? Math.max(0, werte.z2e - werte.z1e) : null);
	let wp = $derived(wpNetz != null && wpPv != null ? wpNetz + wpPv : null);
	let hausNetz = $derived(werte.z2i ?? null);
	let einspeisung = $derived(werte.z1e ?? null);
	let pvGesamt = $derived(werte.pv ?? null);
	let pvHaus = $derived(pvGesamt != null && werte.z2e != null ? Math.max(0, pvGesamt - werte.z2e) : null);
	let anteilPv = $derived(wp && wpPv != null ? Math.round((wpPv / wp) * 100) : null);

	let pWp = $derived(preis(preisWp));
	let pHaus = $derived(preis(preisHaus));
	let pVerg = $derived(preis(verguetung));
	let summe = $derived(pWp != null || pHaus != null ? (wpNetz ?? 0) * (pWp ?? 0) / 100 + (hausNetz ?? 0) * (pHaus ?? 0) / 100 - (pVerg != null ? (einspeisung ?? 0) * pVerg / 100 : 0) : null);

	const NAMEN: Record<string, string> = { heute: 'Heute', gestern: 'Gestern', '7d': '7 Tage', '30d': '30 Tage', jahr: 'Jahr' };
	let zeilen = $derived(
		[
			{ k: 'wpNetz', n: k ? tr('WP aus dem Netz') : tr('Wärmepumpe aus dem Netz'), s: k ? '' : tr('WP-Tarif'), v: wpNetz, c: '#FF9F7A', e: euro(wpNetz, pWp) },
			{ k: 'wpPv', n: k ? tr('WP aus PV') : tr('Wärmepumpe aus PV'), s: '', v: wpPv, c: '#FFC978', e: '' },
			{ k: 'haus', n: k ? tr('Haushalt aus Netz') : tr('Haushalt aus dem Netz'), s: k ? '' : tr('Haushaltstarif'), v: hausNetz, c: '#7EE8F0', e: euro(hausNetz, pHaus) },
			{ k: 'ein', n: tr('Einspeisung'), s: '', v: einspeisung, c: '#A9B8FF', e: pVerg != null && einspeisung ? '−' + euro(einspeisung, pVerg) : '' },
			...(pvEntity && !k ? [{ k: 'pvHaus', n: tr('PV direkt im Haus'), s: tr('mit Akku'), v: pvHaus, c: '#8FF0C4', e: '' }] : [])
		]
	);
</script>

<div class="wd-card flex h-full w-full flex-col overflow-hidden {k ? 'gap-2 p-3.5' : 'gap-3 p-4'}">
	<div class="flex items-baseline justify-between gap-3">
		<div class="wd-eyebrow">{title || tr('Messkonzept 8')}</div>
		<div class="wd-sub text-[13px]">{tr(NAMEN[zeitraum] ?? 'Heute')}</div>
	</div>
	{#if !fertig}
		<div class="wd-sub m-auto text-center text-sm">{tr('Zählerstände von Z1 und Z2 wählen')}</div>
	{:else}
		<div class="wd-well flex items-center gap-4 rounded-2xl px-4 {k ? 'py-2' : 'py-3'}">
			<div class="min-w-0 flex-1">
				<div class="wd-label text-[14px]">{tr('Wärmepumpe')}</div>
				<div class="font-mono {k ? 'text-[25px]' : 'text-[30px]'} leading-tight font-medium tabular-nums">{zahl(wp)}<span class="wd-sub ml-1 text-[14px]">kWh</span></div>
				<div class="bar mt-2 flex h-2 overflow-hidden rounded-full" aria-hidden="true">
					{#if wp}
						<i style="width:{((wpNetz ?? 0) / wp) * 100}%;background:#FF9F7A"></i>
						<i style="width:{((wpPv ?? 0) / wp) * 100}%;background:#FFC978"></i>
					{/if}
				</div>
			</div>
			{#if anteilPv != null}
				<div class="shrink-0 text-right">
					<div class="font-mono text-[24px] font-medium tabular-nums" style="color:#FFC978">{anteilPv} %</div>
					<div class="wd-sub text-[12px]">{tr('aus PV')}</div>
				</div>
			{/if}
		</div>
		<ul class="flex min-h-0 flex-1 flex-col justify-around gap-1">
			{#each zeilen as z (z.k)}
				<li class="flex items-center gap-3 px-1">
					<span class="h-2.5 w-2.5 shrink-0 rounded-full" style="background:{z.c}"></span>
					<span class="wd-label min-w-0 flex-1 truncate {k ? 'text-[14px]' : 'text-[15px]'}">{z.n}{#if z.s}<span class="wd-sub ml-1.5 text-[12px]">{z.s}</span>{/if}</span>
					{#if z.e}<span class="wd-sub shrink-0 text-[13px] tabular-nums">{z.e}</span>{/if}
					<span class="w-[92px] shrink-0 text-right font-mono text-[17px] tabular-nums">{zahl(z.v)}<span class="wd-sub ml-1 text-[11px]">kWh</span></span>
				</li>
			{/each}
		</ul>
		{#if summe != null}
			<div class="wd-well flex shrink-0 items-center justify-between rounded-xl px-3 {k ? 'py-1.5 text-[13px]' : 'py-2 text-[14px]'}">
				<span class="wd-label">{pVerg != null ? (k ? tr('Kosten − Vergütung') : tr('Kosten abzüglich Vergütung')) : tr('Stromkosten')}</span>
				<span class="font-mono font-medium tabular-nums">{summe.toLocaleString(gebiet(), { style: 'currency', currency: 'EUR' })}</span>
			</div>
		{/if}
		{#if fehler}<div class="wd-sub text-[12px]">{fehler}</div>{/if}
	{/if}
</div>

<style>
	.bar {
		background: rgba(var(--wd-rgb), 0.08);
	}
	.bar i {
		display: block;
		height: 100%;
	}
</style>
