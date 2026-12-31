<script lang="ts">
	// Detailansicht eines Messwert-Widgets: wächst aus dem Widget heraus (FLIP-Animation), zeigt den Verlauf mit
	// wählbarem Zeitraum, Reihen zum Ein-/Ausblenden, Min/Max/Ø und eine Tabelle. Schließen: ×, Tippen daneben, Esc.
	import { onMount } from 'svelte';
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	import { useLive } from '#lib/live.svelte.ts';
	import { ACCENTS, nameOf, num } from './util';
	import { REIHEN_DUNKEL, REIHEN_HELL, type Detail, type DiagrammReihe, type Punkt } from './detail';
	import VerlaufDiagramm from './VerlaufDiagramm.svelte';
	import type { HardwareNow, Sample } from '#lib/server/hardware.ts';

	let { detail, quelle, light, onclose }: { detail: Detail; quelle: DOMRect; light: boolean; onclose: () => void } = $props();
	const live = useLive();
	const hw = 'hardware' in detail ? detail.hardware : null;
	const eintraege = 'reihen' in detail ? detail.reihen : [];
	const palette = light ? REIHEN_HELL : REIHEN_DUNKEL;

	// ---------- Zeiträume ----------
	const BEREICHE: [string, string, number][] = hw
		? [['10m', '10 Min', 1 / 6], ['1h', '1 Std', 1], ['24h', '24 Std', 24]]
		: [['1h', '1 Std', 1], ['6h', '6 Std', 6], ['24h', '24 Std', 24], ['7d', '7 Tage', 168], ['30d', '30 Tage', 720], ['1y', '1 Jahr', 8760]];
	let bereich = $state(hw ? '1h' : '24h');
	let stunden = $derived(BEREICHE.find((b) => b[0] === bereich)?.[2] ?? 24);
	let jetzt = $state(Date.now());
	let t1 = $derived(jetzt);
	let t0 = $derived(jetzt - stunden * 3600_000);

	// ---------- Reihen ----------
	type Reihe = DiagrammReihe & { einheit: string; aktuell: number | null };
	type Geladen = { art: 'linie' | 'band' | 'summe'; punkte: Punkt[]; quelle?: string; schritt?: number };
	let geladen = $state.raw<Record<string, Geladen>>({});
	let hwDaten = $state.raw<HardwareNow | null>(null);
	let laedt = $state(true);
	let fehler = $state('');

	const HW_WERTE: { key: string; name: string; einheit: string; wert: (s: Sample) => number | null; zeigen: string[] }[] = [
		{ key: 'cpu', name: 'Prozessor', einheit: '%', wert: (s) => s.cpu, zeigen: ['alles', 'cpu'] },
		{ key: 'mem', name: 'Arbeitsspeicher', einheit: '%', wert: (s) => s.mem, zeigen: ['alles', 'ram'] },
		{ key: 'util', name: 'Festplatte ausgelastet', einheit: '%', wert: (s) => s.util, zeigen: ['platte'] },
		{ key: 'queue', name: 'Platten-Warteschlange', einheit: '', wert: (s) => s.queue, zeigen: ['queue'] },
		{ key: 'temp', name: 'Temperatur', einheit: '°C', wert: (s) => s.temp, zeigen: ['alles', 'temp'] },
		{ key: 'rx', name: 'Netz empfangen', einheit: 'Mbit/s', wert: (s) => (s.rx == null ? null : (s.rx * 8) / 1e6), zeigen: ['netz'] },
		{ key: 'tx', name: 'Netz gesendet', einheit: 'Mbit/s', wert: (s) => (s.tx == null ? null : (s.tx * 8) / 1e6), zeigen: ['netz'] }
	];

	let alle = $derived.by<Reihe[]>(() => {
		if (hw) {
			const d = hwDaten;
			if (!d) return [];
			const samples = bereich === '24h' ? d.day : bereich === '10m' ? d.hour.slice(-120) : d.hour;
			return HW_WERTE.map((m, i) => {
				const punkte = samples.flatMap((s) => {
					const v = m.wert(s);
					return v == null || !Number.isFinite(v) ? [] : [{ t: s.t, v }];
				});
				const a = d.last ? m.wert(d.last) : null;
				return { key: m.key, name: tr(m.name), einheit: m.einheit, farbe: palette[i % palette.length], art: 'linie' as const, punkte, aktuell: a != null && Number.isFinite(a) ? a : null, schritt: bereich === '24h' ? 60_000 : 5_000 };
			}).filter((r) => r.punkte.length || r.aktuell != null);
		}
		const einzeln = eintraege.length === 1;
		return eintraege.map((r, i) => {
			const st = live.get(r.entity);
			const g = geladen[r.entity];
			const aktuell = num(st);
			let punkte = g?.punkte ?? [];
			// Rohwerte: bis jetzt weiterführen (letzter Stand gilt bis heute)
			if (g?.art === 'linie' && aktuell != null && punkte.length) punkte = [...punkte, { t: Date.now(), v: aktuell }];
			const akzent = einzeln && !light && 'farbe' in detail && detail.farbe ? ACCENTS[detail.farbe] : '';
			return {
				key: r.entity,
				name: r.name ? tr(r.name) : nameOf(st, r.entity.split('.')[1]),
				einheit: String(st?.attributes.unit_of_measurement ?? ''),
				farbe: akzent || palette[i % palette.length],
				art: g?.art ?? 'linie',
				punkte,
				aktuell,
				schritt: g?.schritt,
				stufen: 'stufen' in detail && !!detail.stufen && (g?.art ?? 'linie') === 'linie'
			};
		});
	});
	let aus = $state<string[]>(hw ? HW_WERTE.filter((m) => !m.zeigen.includes(hw.anzeige)).map((m) => m.key) : []);
	let sichtbar = $derived(alle.filter((r) => !aus.includes(r.key)));
	// eine Achse je Einheit: Reihen mit verschiedener Einheit bekommen eigene Diagramme untereinander
	let gruppen = $derived.by(() => {
		const m = new Map<string, Reihe[]>();
		for (const r of sichtbar) m.set(r.einheit, [...(m.get(r.einheit) ?? []), r]);
		return [...m.entries()].map(([einheit, reihen]) => ({ einheit, reihen }));
	});
	const umschalten = (key: string) => {
		if (aus.includes(key)) aus = aus.filter((k) => k !== key);
		else if (sichtbar.length > 1) aus = [...aus, key];
	};

	let titel = $derived(detail.titel || (hw ? tr('Server') : alle[0]?.name) || tr('Verlauf'));

	// ---------- Laden ----------
	async function laden() {
		jetzt = Date.now();
		try {
			if (hw) {
				const q = `/api/hardware?n=720${bereich === '24h' ? '&tag=1' : ''}${hw.system ? '&system=' + encodeURIComponent(hw.system) : ''}`;
				const r = await fetch(q);
				if (!r.ok) throw new Error(tr('Werte nicht verfügbar'));
				hwDaten = await r.json();
			} else {
				const b = bereich;
				const erg = await Promise.all(
					eintraege.map(async (r) => {
						const res = await fetch(`/api/verlauf?entity=${encodeURIComponent(r.entity)}&bereich=${b}`);
						return [r.entity, res.ok ? ((await res.json()) as Geladen) : ({ art: 'linie', punkte: [] } as Geladen)] as const;
					})
				);
				if (b === bereich) geladen = Object.fromEntries(erg);
			}
			fehler = '';
		} catch (e) {
			fehler = (e as Error).message || tr('Verlauf nicht verfügbar');
		} finally {
			laedt = false;
		}
	}
	$effect(() => {
		void bereich;
		laedt = true;
		laden();
		const ms = hw && bereich !== '24h' ? 5000 : stunden <= 24 ? 60_000 : 300_000;
		const id = setInterval(laden, ms);
		return () => clearInterval(id);
	});

	// ---------- Zahlen und Zeiten ----------
	const dez = (v: number) => (Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2);
	const fmt = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '–' : v.toLocaleString(gebiet(), { maximumFractionDigits: dez(v) }));
	function zeitLang(t: number, schritt?: number) {
		const d = new Date(t);
		if (schritt && schritt >= 86400_000) return d.toLocaleDateString(gebiet(), { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
		const tag = d.toLocaleDateString(gebiet(), { weekday: 'short', day: '2-digit', month: '2-digit' });
		const hm = (x: Date) => x.toLocaleTimeString(gebiet(), { hour: '2-digit', minute: '2-digit', second: schritt && schritt < 60_000 ? '2-digit' : undefined });
		// Stundenwerte als Zeitspanne „14:00–15:00“
		return schritt && schritt >= 3600_000 ? `${tag}, ${hm(d)}–${hm(new Date(t + schritt))}` : `${tag}, ${hm(d)}`;
	}
	function kennzahlen(r: Reihe) {
		const pp = r.punkte.filter((p) => p.t >= t0);
		if (!pp.length) return null;
		if (r.art === 'summe') return { summe: pp.reduce((a, p) => a + p.v, 0) };
		const lo = Math.min(...pp.map((p) => p.lo ?? p.v));
		const hi = Math.max(...pp.map((p) => p.hi ?? p.v));
		// zeitgewichtetes Mittel (Rohwerte gelten bis zum nächsten Wert)
		let summe = 0;
		let dauer = 0;
		for (let i = 0; i < pp.length - 1; i++) {
			const d = pp[i + 1].t - pp[i].t;
			summe += pp[i].v * d;
			dauer += d;
		}
		const mittel = dauer ? summe / dauer : pp[0].v;
		const tmin = pp.find((p) => (p.lo ?? p.v) === lo)?.t;
		const tmax = pp.find((p) => (p.hi ?? p.v) === hi)?.t;
		return { lo, hi, mittel, tmin, tmax };
	}
	const kurzZeit = (t?: number) => (t == null ? '' : stunden <= 24 ? new Date(t).toLocaleTimeString(gebiet(), { hour: '2-digit', minute: '2-digit' }) : new Date(t).toLocaleDateString(gebiet(), { day: '2-digit', month: '2-digit' }));
	let tabelle = $state(false);

	// ---------- Animation: aus dem Widget heraus und wieder hinein ----------
	let panel: HTMLDivElement | undefined = $state();
	let zuKnopf: HTMLButtonElement | undefined = $state();
	let offen = $state(false);
	let inhalt = $state(false);
	const bewegung = typeof matchMedia === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches;
	function vonQuelle(el: HTMLElement) {
		const z = el.getBoundingClientRect();
		return `translate(${quelle.left - z.left}px, ${quelle.top - z.top}px) scale(${quelle.width / z.width}, ${quelle.height / z.height})`;
	}
	onMount(() => {
		if (!panel) return;
		if (bewegung) {
			panel.style.transform = vonQuelle(panel);
			panel.getBoundingClientRect();
			panel.style.transition = 'transform .5s cubic-bezier(.2,.85,.25,1), border-radius .5s';
			panel.style.transform = '';
		}
		offen = true;
		zuKnopf?.focus({ preventScroll: true });
		const t = setTimeout(() => (inhalt = true), bewegung ? 180 : 0);
		const taste = (e: KeyboardEvent) => e.key === 'Escape' && schliessen();
		window.addEventListener('keydown', taste);
		return () => {
			clearTimeout(t);
			window.removeEventListener('keydown', taste);
		};
	});
	let zu = false;
	function schliessen() {
		if (zu) return;
		zu = true;
		inhalt = false;
		offen = false;
		if (!bewegung || !panel) return onclose();
		panel.style.transition = 'transform .38s cubic-bezier(.4,0,.6,1)';
		panel.style.transform = vonQuelle(panel);
		setTimeout(onclose, 380);
	}
	// Berührungen nicht an die Seite (Wischen, Widgets darunter) weitergeben
	const halten = (e: Event) => e.stopPropagation();
</script>

<div class="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label={titel} onpointerdown={halten} onpointerup={halten} onclick={halten} onkeydown={(e) => { e.stopPropagation(); if (e.key === 'Escape') schliessen(); }} tabindex="-1">
	<button type="button" aria-label={tr('Schließen')} class="schleier absolute inset-0 h-full w-full cursor-default" class:offen onclick={schliessen}></button>
	<div bind:this={panel} class="wd-card flaeche absolute flex flex-col overflow-hidden" style="--detail-flaeche:{light ? '#fbfbfd' : '#161a24'}">
		<header class="flex items-start gap-4 px-7 pt-6 pb-3">
			<div class="min-w-0 flex-1">
				<div class="wd-eyebrow">{tr('Verlauf')}</div>
				<h2 class="truncate text-[28px] leading-tight font-semibold">{titel}</h2>
			</div>
			{#if alle.length === 1 && alle[0].aktuell != null}
				<div class="shrink-0 text-right">
					<div class="font-mono text-[40px] leading-none font-medium tabular-nums">{fmt(alle[0].aktuell)}<span class="wd-sub ml-1 text-[18px]">{alle[0].einheit}</span></div>
					<div class="wd-sub mt-1 text-[13px]">{tr('jetzt')}</div>
				</div>
			{/if}
			<button bind:this={zuKnopf} type="button" class="wd-btn h-14 w-14 shrink-0 text-[28px]" aria-label={tr('Schließen')} onclick={schliessen}>×</button>
		</header>

		<div class="inhalt flex min-h-0 flex-1 flex-col gap-4 px-7 pb-6" class:sichtbar={inhalt}>
			<!-- Filter in einer Zeile: Zeitraum, dann Reihen -->
			<div class="flex flex-wrap items-center gap-2">
				<div class="seg wd-well" role="group" aria-label={tr('Zeitraum')}>
					{#each BEREICHE as [k, text] (k)}
						<button type="button" aria-pressed={bereich === k} onclick={() => (bereich = k)}>{tr(text)}</button>
					{/each}
				</div>
				{#if alle.length > 1}
					{#each alle as r (r.key)}
						<button type="button" class="reihe" aria-pressed={!aus.includes(r.key)} onclick={() => umschalten(r.key)}>
							<i style="background:{r.farbe}"></i>{r.name}<b>{fmt(r.aktuell)}{r.einheit ? ' ' + r.einheit : ''}</b>
						</button>
					{/each}
				{/if}
				<button type="button" class="reihe ml-auto" aria-pressed={tabelle} onclick={() => (tabelle = !tabelle)}>{tr('Tabelle')}</button>
			</div>

			<div class="flex min-h-0 flex-1 flex-col gap-3 transition-opacity" class:opacity-50={laedt}>
				{#if fehler}
					<p class="wd-sub m-auto text-[17px]">{fehler}</p>
				{:else if !gruppen.some((g) => g.reihen.some((r) => r.punkte.length))}
					<p class="wd-sub m-auto text-center text-[17px]">{laedt ? tr('Lade Verlauf …') : tr('Für diesen Zeitraum gibt es keine Werte. Home Assistant speichert Rohwerte meist 10 Tage – längere Zeiträume gibt es nur für Sensoren mit Langzeitstatistik.')}</p>
				{:else if tabelle}
					<div class="min-h-0 flex-1 overflow-auto">
						{#each gruppen as g (g.einheit)}
							{@const basis = g.reihen[0].punkte.filter((p) => p.t >= t0).toReversed().slice(0, 300)}
							<table class="w-full text-[15px] tabular-nums">
								<thead><tr><th class="text-left">{tr('Zeit')}</th>{#each g.reihen as r (r.key)}<th class="text-right">{r.name}{g.einheit ? ` (${g.einheit})` : ''}</th>{/each}</tr></thead>
								<tbody>
									{#each basis as p (p.t)}
										<tr><td>{zeitLang(p.t, g.reihen[0].schritt)}</td>{#each g.reihen as r (r.key)}<td class="text-right">{fmt(r === g.reihen[0] ? p.v : r.punkte.find((q) => Math.abs(q.t - p.t) < (r.schritt ?? 60_000))?.v)}</td>{/each}</tr>
									{/each}
								</tbody>
							</table>
						{/each}
					</div>
				{:else}
					{#each gruppen as g (g.einheit)}
						<div class="flex min-h-[170px] flex-1 flex-col">
							{#if gruppen.length > 1}<div class="wd-sub mb-1 text-[13px]">{g.reihen.map((r) => r.name).join(' · ')}{g.einheit ? ` (${g.einheit})` : ''}</div>{/if}
							<div class="min-h-0 flex-1">
								<VerlaufDiagramm reihen={g.reihen} {t0} {t1} {fmt} {zeitLang} einheit={g.einheit} />
							</div>
						</div>
					{/each}
				{/if}
			</div>

			<!-- Kennzahlen im Zeitraum -->
			{#if sichtbar.length}
				<div class="grid gap-2" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr))">
					{#each sichtbar as r (r.key)}
						{@const k = kennzahlen(r)}
						{#if k}
							<div class="wd-well rounded-2xl px-4 py-3">
								{#if sichtbar.length > 1}<div class="mb-1 flex items-center gap-2 text-[14px]"><i class="inline-block h-[3px] w-4 rounded" style="background:{r.farbe}"></i><span class="truncate">{r.name}</span></div>{/if}
								{#if 'summe' in k}
									<div class="wd-sub text-[13px]">{tr('Summe im Zeitraum')}</div>
									<div class="font-mono text-[24px] tabular-nums">{fmt(k.summe)} <span class="wd-sub text-[14px]">{r.einheit}</span></div>
								{:else}
									<div class="flex justify-between gap-3 text-[13px]">
										<div><div class="wd-sub">{tr('Min')}</div><div class="font-mono text-[20px] tabular-nums">{fmt(k.lo)}</div><div class="wd-sub">{kurzZeit(k.tmin)}</div></div>
										<div><div class="wd-sub">{tr('Ø')}</div><div class="font-mono text-[20px] tabular-nums">{fmt(k.mittel)}</div></div>
										<div class="text-right"><div class="wd-sub">{tr('Max')}</div><div class="font-mono text-[20px] tabular-nums">{fmt(k.hi)}</div><div class="wd-sub">{kurzZeit(k.tmax)}</div></div>
									</div>
								{/if}
							</div>
						{/if}
					{/each}
				</div>
			{/if}
		</div>
	</div>
</div>

<style>
	.schleier {
		background: rgba(6, 8, 14, 0.55);
		opacity: 0;
		transition: opacity 0.4s ease-out;
	}
	.schleier.offen {
		opacity: 1;
	}
	.flaeche {
		inset: 3.5vh max(3vw, calc((100vw - 1240px) / 2));
		transform-origin: 0 0;
		background: var(--detail-flaeche);
		will-change: transform;
	}
	.inhalt {
		opacity: 0;
		transition: opacity 0.25s ease-out;
	}
	.inhalt.sichtbar {
		opacity: 1;
	}
	.seg {
		display: inline-flex;
		gap: 2px;
		padding: 4px;
		border-radius: 16px;
	}
	.seg button {
		min-height: 44px;
		padding: 0 14px;
		border-radius: 12px;
		font-size: 15px;
		color: rgba(var(--wd-rgb), 0.7);
	}
	.seg button[aria-pressed='true'] {
		background: rgba(var(--wd-rgb), 0.16);
		color: var(--wd-fg);
		font-weight: 600;
	}
	.reihe {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		padding: 0 14px;
		border-radius: 14px;
		font-size: 15px;
		border: 1px solid rgba(var(--wd-rgb), 0.14);
		color: rgba(var(--wd-rgb), 0.55);
	}
	.reihe[aria-pressed='true'] {
		color: var(--wd-fg);
		background: rgba(var(--wd-rgb), 0.08);
	}
	.reihe i {
		width: 16px;
		height: 3px;
		border-radius: 2px;
	}
	.reihe[aria-pressed='false'] i {
		opacity: 0.35;
	}
	.reihe b {
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		padding: 6px 10px;
		border-bottom: 1px solid rgba(var(--wd-rgb), 0.1);
	}
	th {
		color: rgba(var(--wd-rgb), 0.62);
		font-weight: 500;
		position: sticky;
		top: 0;
		background: var(--detail-flaeche);
	}
</style>
