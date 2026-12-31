<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Glutwerk-Verlauf: je Kammer Sollwerte (Band/gestrichelt) und Istwerte (Linie) auf gemeinsamer Zeitachse
	import { onMount, untrack } from 'svelte';
	import AkkuBild from './AkkuBild.svelte';
	import { useLive } from '#lib/live.svelte.ts';
	import { glut } from '#lib/glutwerk.svelte.ts';
	import { abschnitte, mitZeit, sollBei, sollText } from '#lib/glutwerk.ts';
	import { akkuText, gradZahl, kernFarben } from './glut';
	import type { LueckenPunkt as Punkt } from '#lib/verlauf.ts';
	import { num, CARD, ACCENTS } from './util';

	let { kammerAEntity = '', kammerBEntity = '', farbeA = 'orange', farbeB = 'tuerkis', fuehler = '', kernFarbe = 'lila', zeitraum = '0', zeitwahl = '', w = 900, h = 440 }: { kammerAEntity?: string; kammerBEntity?: string; farbeA?: string; farbeB?: string; fuehler?: string; kernFarbe?: string; zeitraum?: string; zeitwahl?: string; w?: number; h?: number } = $props();
	const live = useLive();

	let liste = $derived(mitZeit(glut.plan));
	let t0 = $derived(liste[0]?.t ?? 0);
	let t1 = $derived(liste.at(-1)?.t ?? 0);

	// ---------- Ausschnitt der Zeitachse: ganzer Plan oder die letzten Stunden, mit ‹ › verschiebbar ----------
	const STD = 3600_000;
	const SPANNEN = [1, 3, 6, 12, 0]; // Stunden, 0 = ganzer Plan
	const MERKER = 'viucore-glutverlauf-stunden';
	let gewaehlt = $state<number | null>(null); // am Tablet gewählt, gilt bis zur nächsten Wahl
	let versatz = $state(0); // in halben Ausschnitten, negativ = früher
	let bedienbar = $derived(zeitwahl !== 'nein' && h >= 260);
	let spanne = $derived((bedienbar ? gewaehlt : null) ?? (Number(zeitraum) || 0));
	// Ende ohne Verschieben: kurz nach jetzt; im Zeitplan etwas weiter, damit die nächsten Schritte zu sehen sind
	let ende = $derived.by(() => {
		const s = spanne * STD;
		if (glut.jetzt < t0) return t0 + s;
		return glut.jetzt > t1 ? t1 : glut.jetzt + s * (glut.plan.manuell ? 0.08 : 0.25);
	});
	let v1 = $derived(spanne ? ende + (versatz * spanne * STD) / 2 : t1);
	let v0 = $derived(spanne ? v1 - spanne * STD : t0);
	let zurueck = $derived(spanne > 0 && v0 > Math.min(t0, glut.jetzt - 24 * STD));
	let vor = $derived(spanne > 0 && (versatz < 0 || (!glut.plan.manuell && v1 < t1))); // im manuellen Modus gibt es keine Zukunft
	let ruhe: ReturnType<typeof setTimeout> | undefined;
	function waehle(n: number) {
		gewaehlt = n;
		versatz = 0;
		wahl = null;
		try {
			localStorage.setItem(MERKER, String(n));
		} catch {}
	}
	function schiebe(n: number) {
		versatz += n;
		wahl = null;
		clearTimeout(ruhe);
		ruhe = setTimeout(() => (versatz = 0), 3 * 60_000); // danach wieder die aktuellen Werte zeigen
	}
	/** Punkte im Ausschnitt samt je einem Nachbarn, damit die Linie bis an den Rand läuft */
	function ausschnitt(p: Punkt[]) {
		const a = p.findIndex((q) => q.t >= v0);
		if (a < 0) return p.slice(-1);
		const b = p.findIndex((q) => q.t > v1);
		return p.slice(Math.max(0, a - 1), b < 0 ? undefined : b + 1);
	}

	let verlauf = $state<Record<string, Punkt[]>>({});
	let kurven = $state.raw<Record<string, Punkt[]>>({}); // Kernfühler: Kern und Garraum je Sensor
	let sensoren = $derived((glut.plan.fuehler ?? []).map((f) => `${f.entity} ${f.garraum ?? ''}`).join());

	async function lade() {
		if (!t0 || Date.now() < v0 || glut.test) return;
		const stunden = Math.ceil((Date.now() - v0) / 3600_000);
		if (stunden > 168) return;
		for (const id of [kammerAEntity, kammerBEntity]) {
			if (!id) continue;
			try {
				const r = await fetch(`/api/history?entity=${encodeURIComponent(id)}&hours=${Math.max(1, stunden)}&luecken=1`);
				if (r.ok) verlauf[id] = await r.json();
			} catch {}
		}
		if (fuehler === 'nein' || !glut.plan.fuehler?.length) return;
		try {
			const r = await fetch(`/api/glutwerk/verlauf?stunden=${Math.max(1, stunden)}`);
			if (r.ok) kurven = await r.json();
		} catch {}
	}
	onMount(() => {
		try {
			const n = localStorage.getItem(MERKER);
			if (n != null && SPANNEN.includes(Number(n))) gewaehlt = Number(n);
		} catch {}
		const stop = glut.start();
		const t = setInterval(lade, 2 * 60_000);
		return () => (stop(), clearInterval(t), clearTimeout(ruhe));
	});
	$effect(() => {
		void [t0, kammerAEntity, kammerBEntity, sensoren, fuehler, spanne, versatz, glut.test];
		untrack(() => void lade());
	});

	// nur Kammern, denen der Plan einen Sollwert gibt; ohne jeden Sollwert beide
	let orte = $derived.by(() => {
		const mit = (['a', 'b'] as const).filter((o) => abschnitte(liste, o).length);
		return mit.length ? mit : glut.plan.anzahl === 1 ? (['a'] as const) : (['a', 'b'] as const);
	});
	// Maße: gleich hohe Felder, darunter eine gemeinsame Zeitachse
	// Akku der kabellosen Fühler: eigene Zeile unter dem Titel, nur solange einer misst
	let akkus = $derived((['a', 'b'] as const).flatMap((ort) => glut.kern(ort).filter((f) => f.akkuIst != null).map((f) => ({ ...f, kammer: ort === 'a' ? glut.plan.kammerA : glut.plan.kammerB }))));
	const L = 46, R = 20;
	let ACHSE = $derived(bedienbar ? 74 : 26); // Zeitachse, darunter die Auswahl des Ausschnitts
	const ZEILE = 22; // Legende der Kernfühler unter dem Namen der Kammer
	let kopflos = $derived(!!glut.plan.manuell && !glut.test); // ohne Zeitplan gibt es keinen Namen, der etwas sagt
	let KOPF = $derived((kopflos ? 10 : 46) + (akkus.length ? 22 : 0));
	/** Kurven der Fühler einer Kammer; ein Fühler ohne einen einzigen Wert im Zeitraum fehlt */
	const reihenVon = (ort: 'a' | 'b') => {
		if (fuehler === 'nein') return [];
		const farben = kernFarben(kernFarbe, ort === 'a' ? farbeA : farbeB);
		return glut.kern(ort).flatMap((f, nr) => {
			const farbe = farben[nr % farben.length];
			const reihe = (name: string, probe: Punkt[] | null, id: string, jetztWert: number | null, gar: boolean) => {
				const alle = [...(probe ?? kurven[id] ?? [])];
				if (jetztWert != null) alle.push({ t: glut.jetzt, v: jetztWert });
				const punkte = ausschnitt(alle);
				return { name, farbe, gar, punkte, jetztWert };
			};
			return [
				reihe(f.name, glut.testKernkurve(ort, f.ziel), f.entity, f.ist, false),
				...(f.garraum ? [reihe(`${f.name} ${tr('Garraum')}`, glut.testVerlauf(ort), f.garraum, f.garIst, true)] : [])
			].filter((r) => r.jetztWert != null || r.punkte.some((p) => p.v != null && p.t >= v0 && p.t <= v1));
		});
	};
	let reihen = $derived({ a: reihenVon('a'), b: reihenVon('b') });
	const titelH = (ort: 'a' | 'b') => 34 + (reihen[ort].length ? ZEILE : 0);
	let feldH = $derived(Math.max(50, (h - KOPF - ACHSE - orte.reduce((s, o) => s + titelH(o), 0)) / orte.length));
	let breite = $derived(w - L - R);
	const x = (t: number) => L + ((t - v0) / Math.max(1, v1 - v0)) * breite;

	let felder = $derived(
		orte.map((ort, i) => {
			const id = ort === 'a' ? kammerAEntity : kammerBEntity;
			const probe = glut.testVerlauf(ort);
			const jetztWert = probe ? (probe.at(-1)?.v ?? null) : num(live.get(id));
			const alle = [...(probe ?? verlauf[id] ?? [])];
			if (jetztWert != null) alle.push({ t: glut.jetzt, v: jetztWert });
			const punkte = ausschnitt(alle);
			return { ort, id, name: ort === 'a' ? glut.plan.kammerA : glut.plan.kammerB, reihen: reihen[ort], farbe: ACCENTS[ort === 'a' ? farbeA : farbeB] ?? ACCENTS.orange, soll: abschnitte(liste, ort).filter((a) => a.bis > v0 && a.von < v1), punkte, jetztWert, kopf: KOPF + orte.slice(0, i).reduce((s, o) => s + titelH(o) + feldH, 0), oben: KOPF + orte.slice(0, i + 1).reduce((s, o) => s + titelH(o), 0) + i * feldH };
		})
	);
	// gleiche Skala für beide Kammern, sonst lassen sie sich nicht vergleichen
	let max = $derived(Math.max(150, Math.ceil((Math.max(0, ...felder.flatMap((f) => [...f.soll.map((s) => s.hi), ...[f.punkte, ...f.reihen.map((r) => r.punkte)].flatMap((l) => l.map((p) => p.v ?? 0))])) + 15) / 50) * 50));
	const y = (v: number, oben: number) => oben + feldH - (Math.max(0, Math.min(max, v)) / max) * feldH;
	// Ausfälle (v = null) unterbrechen die Linie
	const linie = (p: Punkt[], oben: number) => p.map((q, i) => (q.v == null ? '' : `${i && p[i - 1].v != null ? 'L' : 'M'}${x(q.t).toFixed(1)} ${y(q.v, oben).toFixed(1)}`)).join(' ');

	let marken = $derived.by(() => {
		if (!t1) return [];
		const min = (v1 - v0) / 60_000;
		const schritt = [5, 10, 15, 30, 60, 120, 180, 240, 360, 720, 1440].find((s) => min / s <= breite / 70) ?? 1440;
		const d = new Date(v0);
		d.setHours(0, 0, 0, 0);
		const out: number[] = [];
		for (; d.getTime() <= v1 && out.length < 60; d.setMinutes(d.getMinutes() + schritt)) if (d.getTime() >= v0) out.push(d.getTime());
		return out;
	});
	const uhr = (t: number) => new Date(t).toLocaleTimeString(gebiet(), { hour: '2-digit', minute: '2-digit' });

	// Antippen oder Überfahren: Werte zu diesem Zeitpunkt
	let wahl = $state<number | null>(null);
	let weg: ReturnType<typeof setTimeout> | undefined;
	function zeige(e: PointerEvent) {
		const r = (e.currentTarget as SVGElement).getBoundingClientRect();
		wahl = Math.max(v0, Math.min(v1, v0 + (((e.clientX - r.left) / r.width) * w - L) / breite * (v1 - v0)));
		clearTimeout(weg);
		weg = setTimeout(() => (wahl = null), 8000);
	}
	const istBei = (p: Punkt[], t: number) => {
		let b: Punkt | null = null;
		for (const q of p) if (!b || Math.abs(q.t - t) < Math.abs(b.t - t)) b = q;
		return b && Math.abs(b.t - t) < 15 * 60_000 ? b.v : null;
	};
	let imPlan = $derived(glut.jetzt >= v0 && glut.jetzt <= v1); // die Uhrzeit liegt im Ausschnitt
	let zeitpunkt = $derived(wahl ?? glut.jetzt);
	const uid = Math.random().toString(36).slice(2, 8);
	let schritt = $derived(wahl == null ? null : liste.findLast((s) => s.t <= wahl!));
</script>

<div class="relative h-full w-full overflow-hidden {CARD}">
	{#if liste.length > 1}
		{#if !kopflos}<div class="absolute top-3 right-5 left-5 flex items-center">
			<span class="wd-label truncate text-[16px]">{#if glut.test}<span class="mr-2 rounded-full px-2 py-0.5 text-[12px] font-semibold" style="background:#ffb878;color:#1d1a33">{tr('Testlauf')}</span>{/if}{schritt ? `${uhr(wahl!)} · ${schritt.text || glut.name}` : glut.name}</span>
		</div>{/if}
		{#if akkus.length}
			<div style="top:{kopflos ? 6 : 38}px" class="wd-sub absolute right-5 left-5 flex h-6 items-center gap-5 overflow-hidden text-[14px] whitespace-nowrap tabular-nums" aria-label={tr('Akku der kabellosen Fühler')} role="group">
				{#each akkus as f, i (i)}<span class="flex min-w-0 items-center gap-1.5"><AkkuBild prozent={f.akkuIst!} /><span class="truncate">{f.kammer} · {f.name}</span><b class="font-semibold" style="color:var(--wd-fg)">{akkuText(f)}</b></span>{/each}
			</div>
		{/if}
		<svg role="img" aria-label={tr('Soll- und Isttemperatur im Zeitplan')} width={w} height={h} viewBox="0 0 {w} {h}" class="absolute inset-0 h-full w-full" onpointerdown={zeige} onpointermove={(e) => e.pointerType === 'mouse' && zeige(e)} onpointerleave={(e) => e.pointerType === 'mouse' && (wahl = null)}>
			<defs><clipPath id="gv{uid}"><rect x={L} y="0" width={breite} height={h} /></clipPath></defs>
			{#each felder as f (f.ort)}
				{@const s = sollBei(f.soll, zeitpunkt)}
				{@const ist = wahl == null ? f.jetztWert : istBei(f.punkte, wahl)}
				<circle cx={L + 5} cy={f.kopf + 18} r="5" fill={f.farbe} />
				<text x={L + 17} y={f.kopf + 23} fill="var(--wd-fg)" font-size="15" font-weight="600">{f.name}</text>
				<text x={w - R} y={f.kopf + 23} text-anchor="end" fill="rgba(var(--wd-rgb), .7)" font-size="14">{tr('Ist')} <tspan fill="var(--wd-fg)" font-size="17" font-weight="600">{ist == null ? '–' : gradZahl(ist, glut.plan.komma) + ' °C'}</tspan><tspan dx="16">{tr('Soll')}</tspan> <tspan fill="var(--wd-fg)" font-size="17" font-weight="600">{s ? sollText(s) : '–'}</tspan></text>
				{#if f.reihen.length}
					<foreignObject x={L} y={f.kopf + 30} width={breite} height={ZEILE}>
						<div class="flex h-full items-center gap-4 overflow-hidden text-[13px] whitespace-nowrap tabular-nums">
							{#each f.reihen as r, i (i)}
								{@const wert = wahl == null ? r.jetztWert : istBei(r.punkte, wahl)}
								<span class="flex min-w-0 items-center gap-1.5"><svg class="shrink-0" width="16" height="6" aria-hidden="true"><path d="M0 3h16" stroke={r.farbe} stroke-width={r.gar ? 1.5 : 2.5} stroke-dasharray={r.gar ? '2 3' : undefined} /></svg><span class="wd-sub truncate">{r.name}</span><b class="shrink-0 font-semibold" style="color:var(--wd-fg)">{wert == null ? '–' : gradZahl(wert, glut.plan.komma) + '°'}</b></span>
							{/each}
						</div>
					</foreignObject>
				{/if}
				{#each [0, max / 2, max] as v (v)}
					<path d="M{L} {y(v, f.oben)}H{w - R}" stroke="rgba(var(--wd-rgb), .12)" />
					<text x={L - 8} y={y(v, f.oben) + 4} text-anchor="end" fill="rgba(var(--wd-rgb), .6)" font-size="12">{v}°</text>
				{/each}
				{#each liste.filter((q) => q.ort === f.ort && q.t >= v0 && q.t <= v1) as q, i (i)}
					<path d="M{x(q.t)} {f.oben + feldH}v-6" stroke="rgba(var(--wd-rgb), .5)" stroke-width="2" />
				{/each}
				<g clip-path="url(#gv{uid})">
				{#each f.soll as a, i (a.von)}
					{@const davor = f.soll[i - 1]}
					{@const xa = Math.max(L, x(a.von))}
					{@const xb = Math.min(w - R, x(a.bis))}
					{#if a.hi > a.lo}<rect x={x(a.von)} y={y(a.hi, f.oben)} width={x(a.bis) - x(a.von)} height={y(a.lo, f.oben) - y(a.hi, f.oben)} fill={f.farbe} opacity=".22" />{/if}
					<path d="M{x(a.von)} {davor && davor.bis === a.von ? y(davor.hi, f.oben) + 'V' : ''}{y(a.hi, f.oben)}H{x(a.bis)}" fill="none" stroke="rgba(var(--wd-rgb), .8)" stroke-width="2" stroke-dasharray="5 4" />
					{#if a.hi > a.lo}<path d="M{x(a.von)} {y(a.lo, f.oben)}H{x(a.bis)}" fill="none" stroke="rgba(var(--wd-rgb), .8)" stroke-width="2" stroke-dasharray="5 4" />{/if}
					{#if xb - xa > 70}<text x={(xa + xb) / 2} y={y(a.lo, f.oben) + 20} text-anchor="middle" fill="rgba(var(--wd-rgb), .8)" font-size="12.5">{sollText(a)}</text>{/if}
				{/each}
				{#each f.reihen as r, i (i)}
					<path d={linie(r.punkte, f.oben)} fill="none" stroke={r.farbe} stroke-width={r.gar ? 1.5 : 2} stroke-dasharray={r.gar ? '2 3' : undefined} opacity={r.gar ? 0.8 : 1} stroke-linejoin="round" />
					{#if imPlan && !r.gar && r.jetztWert != null}<circle cx={x(glut.jetzt)} cy={y(r.jetztWert, f.oben)} r="4" fill={r.farbe} stroke="var(--wd-fg)" stroke-width="1.5" />{/if}
				{/each}
				{#if f.punkte.length > 1}<path d={linie(f.punkte, f.oben)} fill="none" stroke={f.farbe} stroke-width="2.5" stroke-linejoin="round" />{/if}
				</g>
				{#if imPlan && f.jetztWert != null}<circle cx={x(glut.jetzt)} cy={y(f.jetztWert, f.oben)} r="5" fill={f.farbe} stroke="var(--wd-fg)" stroke-width="2" />{/if}
			{/each}
			{#each marken as m (m)}<text x={x(m)} y={h - ACHSE + 17} text-anchor="middle" fill="rgba(var(--wd-rgb), .6)" font-size="12">{uhr(m)}</text>{/each}
			{#if imPlan}<path d="M{x(glut.jetzt)} {felder[0].oben}V{h - ACHSE}" stroke="var(--wd-fg)" stroke-width="1.5" opacity=".7" />{/if}
			{#if wahl != null}<path d="M{x(wahl)} {felder[0].oben}V{h - ACHSE}" stroke="var(--wd-fg)" stroke-width="1" stroke-dasharray="2 3" />
				{#if kopflos}
					{@const mx = Math.max(L + 24, Math.min(w - R - 24, x(wahl)))}
					<rect x={mx - 24} y={felder[0].oben + 2} width="48" height="20" rx="6" fill="#4a4470" />
					<text x={mx} y={felder[0].oben + 16.5} text-anchor="middle" font-size="13" font-weight="600" fill="#fff">{uhr(wahl)}</text>
				{/if}
			{/if}
		</svg>
		{#if bedienbar}
			<div class="absolute right-5 bottom-2.5 left-5 flex items-center justify-center gap-1.5" role="group" aria-label={tr('Zeitraum')}>
				<button type="button" class="wd-btn grid h-10 w-10 shrink-0 place-items-center text-[20px] leading-none disabled:opacity-35" disabled={!zurueck} aria-label={tr('Früher')} onclick={() => schiebe(-1)}>‹</button>
				<div class="wd-well flex h-10 min-w-0 flex-1 gap-0.5 rounded-xl p-1" style="max-width:380px">
					{#each SPANNEN as n (n)}
						<button type="button" class="wahl min-w-0 flex-1 rounded-lg text-[13px] whitespace-nowrap" aria-pressed={spanne === n} onclick={() => waehle(n)}>{n ? tr('{n} Std', { n }) : tr('Alles')}</button>
					{/each}
				</div>
				<button type="button" class="wd-btn grid h-10 w-10 shrink-0 place-items-center text-[20px] leading-none disabled:opacity-35" disabled={!vor} aria-label={tr('Später')} onclick={() => schiebe(1)}>›</button>
			</div>
		{/if}
	{:else}
		<div class="wd-sub absolute inset-0 grid place-items-center p-6 text-center text-sm">{glut.geladen ? tr('Noch kein Plan aktiv – in der Verwaltung unter „Glutwerk“ anlegen.') : glut.fehler ? tr('Glutwerk nicht erreichbar') : tr('Lade …')}</div>
	{/if}
</div>

<style>
	.wahl {
		color: rgba(var(--wd-rgb), 0.7);
	}
	.wahl[aria-pressed='true'] {
		background: rgba(var(--wd-rgb), 0.16);
		color: var(--wd-fg);
		font-weight: 600;
	}
</style>
