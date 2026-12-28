<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Glutwerk-Rezeptliste: Rezept antippen, „Jetzt“ oder Essenszeit wählen und starten
	import { onMount } from 'svelte';
	import { glut } from '#lib/glutwerk.svelte.ts';
	import { START_MAX, einzigeKammer, mitZeit, parseSoll, planDauer, terminiere, wartePunkt, type Rezept, type RezeptListe, type Startart } from '#lib/glutwerk.ts';
	import { dauer } from './glut';
	import { CARD, akzent as farbeAus } from './util';

	let { auswahl = 'alle', color = 'orange', w = 480, editing = false }: { auswahl?: string; color?: string; w?: number; editing?: boolean } = $props();
	let daten = $state<RezeptListe | null>(null);
	let fehler = $state('');
	let wahl = $state<Rezept | null>(null);
	let art = $state<Startart['art']>('jetzt');
	let inMin = $state(30);
	let essen = $state('18:00');
	let kammer = $state<'a' | 'b'>('a');
	let sendet = $state(false);
	let sicher = $state(''); // was auf den zweiten Tipp wartet
	let sicherUhr: ReturnType<typeof setTimeout> | undefined;

	async function hole(body?: object): Promise<boolean> {
		try {
			const r = await fetch('/api/glutwerk/rezepte', body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
			const j = await r.json().catch(() => null);
			if (r.ok) daten = j;
			fehler = r.ok ? '' : String(j?.message ?? 'Das hat nicht geklappt.');
			return r.ok;
		} catch {
			fehler = 'Keine Verbindung zu ViuCore.';
			return false;
		}
	}
	onMount(() => {
		const stop = glut.start();
		void hole();
		const uhr = setInterval(() => !wahl && !sendet && hole(), 60_000);
		return () => {
			stop();
			clearInterval(uhr);
			clearTimeout(sicherUhr);
		};
	});

	let akzent = $derived(farbeAus(color, '#FF9F43'));
	let liste = $derived((daten?.rezepte ?? []).filter((r) => auswahl !== 'favoriten' || r.favorit));
	// laufender oder geplanter Plan mit echten Zeiten
	let laufend = $derived.by(() => {
		const r = daten?.rezepte.find((x) => x.id === glut.plan.id);
		if (!r || glut.test || glut.plan.manuell) return null;
		const s = mitZeit(glut.plan);
		return s.length && s.at(-1)!.t > glut.jetzt ? { id: r.id, name: r.name, von: s[0].t, bis: s.at(-1)!.t } : null;
	});
	const uhrzeit = (t: number) => new Date(t).toLocaleTimeString('sv', { hour: '2-digit', minute: '2-digit' });
	const tag = (t: number) => new Date(t).toLocaleDateString('sv');
	let heute = $derived(tag(glut.jetzt));
	let wannStart = $derived<Startart>(art === 'minuten' ? { art, minuten: inMin } : art === 'essen' ? { art, zeit: essen || '18:00' } : { art });
	let termin = $derived(wahl && terminiere(wahl.schritte, wannStart, heute, uhrzeit(glut.jetzt)));
	let nurEine = $derived(wahl && glut.plan.anzahl !== 1 ? einzigeKammer(wahl.schritte) : '');
	/** Kammer, auf deren Solltemperatur gewartet würde */
	let warteOrt = $derived(wahl && wartePunkt(wahl.schritte) >= 0 ? nurEine ? kammer : glut.plan.anzahl === 1 ? 'a' : (wahl.schritte[wartePunkt(wahl.schritte)].ort as 'a' | 'b') : null);
	let fuehlerFehlt = $derived(!!warteOrt && !daten?.sensor[warteOrt]);
	const setzeMin = (n: number) => (inMin = Math.max(1, Math.min(START_MAX, Math.round(n) || 1)));
	const wann = (datum: string, zeit: string) => (datum === heute ? tr('heute {zeit}', { zeit }) : datum === tag(glut.jetzt + 86_400_000) ? tr('morgen {zeit}', { zeit }) : new Date(datum + 'T12:00').toLocaleDateString(gebiet(), { weekday: 'short' }) + ' ' + zeit);
	/** Sollwerte des Rezepts als Spanne, z. B. „110–290 °C“ */
	function grad(r: Rezept) {
		const s = r.schritte.map((x) => parseSoll(x.soll)).filter((x) => !!x);
		if (!s.length) return '';
		const lo = Math.min(...s.map((x) => x.lo)), hi = Math.max(...s.map((x) => x.hi));
		return (lo === hi ? `${lo}` : `${lo}–${hi}`) + ' °C';
	}
	const lang = (r: Rezept) => dauer(planDauer(r.schritte) * 60_000);

	function oeffne(r: Rezept) {
		if (editing) return;
		fehler = '';
		sicher = '';
		art = 'jetzt';
		kammer = einzigeKammer(r.schritte) || 'a';
		wahl = r;
	}
	/** Erster Tipp fragt nach, zweiter führt aus */
	function doppelt(was: string): boolean {
		clearTimeout(sicherUhr);
		if (sicher === was) {
			sicher = '';
			return true;
		}
		sicher = was;
		sicherUhr = setTimeout(() => (sicher = ''), 5000);
		return false;
	}
	async function sende(body: object) {
		sendet = true;
		const ok = await hole(body);
		if (ok) {
			await glut.aktualisiere();
			wahl = null;
		}
		sendet = false;
	}
	let ersetzt = $derived(!!laufend || !!glut.plan.manuell);
	const starten = () => {
		if (!wahl || editing || sendet || (art === 'temp' && fuehlerFehlt) || (ersetzt && !doppelt('start'))) return;
		void sende({ id: wahl.id, wann: wannStart, kammer });
	};
	const stoppen = () => {
		if (!editing && !sendet && doppelt('stopp')) void sende({ stopp: true });
	};
	function schieben(d: number) {
		const [h, m] = (essen || '18:00').split(':').map(Number);
		const n = (h * 60 + m + d + 1440) % 1440;
		essen = `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
	}
	const KNOPF = 'wd-btn h-12 px-4 text-[15px] font-semibold disabled:opacity-40';
	const TEIL = 'min-h-12 min-w-0 flex-1 truncate rounded-xl px-2 text-[15px]';
</script>

{#snippet teil(an: boolean, text: string, tu: () => void)}
	<button class="{TEIL} {an ? 'wd-well font-semibold' : 'wd-sub'}" style={an ? 'color:var(--wd-fg)' : ''} aria-pressed={an} onclick={tu}>{text}</button>
{/snippet}

<div class="flex h-full w-full flex-col gap-3 overflow-hidden p-4 {CARD}">
	{#if wahl && termin}
		<div class="flex shrink-0 items-center gap-3">
			<button class="wd-btn grid h-12 w-12 shrink-0 place-items-center text-[22px] leading-none" aria-label={tr('Zurück zur Rezeptliste')} onclick={() => (wahl = null)}>‹</button>
			<div class="min-w-0">
				<span class="block truncate text-[18px] font-semibold" style="color:var(--wd-fg)">{wahl.name}</span>
				<span class="wd-sub block truncate text-[14px]">{[lang(wahl), grad(wahl), wahl.portionen].filter(Boolean).join(' · ')}</span>
			</div>
		</div>
		<div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
			<div class="grid shrink-0 grid-cols-2 gap-2" role="group" aria-label={tr('Startzeit')}>
				{@render teil(art === 'jetzt', tr('Jetzt'), () => (art = 'jetzt'))}
				{@render teil(art === 'minuten', tr('In … Minuten'), () => (art = 'minuten'))}
				{#if warteOrt}{@render teil(art === 'temp', tr('Bei Solltemperatur'), () => (art = 'temp'))}{/if}
				{@render teil(art === 'essen', tr('Essen um …'), () => (art = 'essen'))}
			</div>
			{#if art === 'minuten'}
				<div class="flex shrink-0 items-center justify-center gap-2">
					<button class="wd-btn h-12 w-14 shrink-0 text-[15px] font-semibold" aria-label={tr('5 Minuten weniger')} onclick={() => setzeMin(inMin - 5)}>−5</button>
					<input class="wd-well h-12 w-[96px] min-w-0 rounded-xl text-center font-mono text-[22px] font-medium tabular-nums outline-none focus:ring-2 focus:ring-current" style="color:var(--wd-fg)" inputmode="numeric" enterkeyhint="done" maxlength="3" value={inMin} aria-label={tr('Start in Minuten')} onfocus={(e) => e.currentTarget.select()} onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()} onchange={(e) => { setzeMin(Number(e.currentTarget.value.replace(/[^\d]/g, '')) || inMin); e.currentTarget.value = String(inMin); }} />
					<button class="wd-btn h-12 w-14 shrink-0 text-[15px] font-semibold" aria-label={tr('5 Minuten mehr')} onclick={() => setzeMin(inMin < 5 ? 5 : inMin + 5)}>+5</button>
				</div>
			{:else if art === 'temp'}
				<p class="shrink-0 px-1 text-[15px] leading-snug" style="color:var(--wd-fg)">{fuehlerFehlt ? tr('Für diese Kammer ist noch kein Temperaturfühler gewählt. Das geht in der Verwaltung unter „Glutwerk“, „Grill einrichten“.') : tr('Vorheizen beginnt jetzt. Der nächste Schritt startet von selbst, sobald die Kammer heiß genug ist.')}</p>
			{:else if art === 'essen'}
				<div class="flex shrink-0 items-center justify-center gap-2">
					<button class="wd-btn h-12 w-14 shrink-0 text-[15px] font-semibold" aria-label={tr('15 Minuten früher')} onclick={() => schieben(-15)}>−15</button>
					<input type="time" class="wd-well h-12 min-w-0 rounded-xl px-3 text-center font-mono text-[22px] font-medium tabular-nums outline-none focus:ring-2 focus:ring-current" style="color:var(--wd-fg)" bind:value={essen} aria-label={tr('Essenszeit')} />
					<button class="wd-btn h-12 w-14 shrink-0 text-[15px] font-semibold" aria-label={tr('15 Minuten später')} onclick={() => schieben(15)}>+15</button>
				</div>
			{/if}
			{#if nurEine}
				<div class="flex shrink-0 gap-2" role="group" aria-label={tr('Kammer')}>
					{@render teil(kammer === 'a', glut.plan.kammerA, () => (kammer = 'a'))}
					{@render teil(kammer === 'b', glut.plan.kammerB, () => (kammer = 'b'))}
				</div>
			{/if}
			<div class="wd-well grid shrink-0 grid-cols-2 gap-3 rounded-xl px-4 py-3">
				<span><span class="wd-sub block text-[13px]">{tr('Los geht’s')}</span><span class="text-[17px] font-semibold tabular-nums" style="color:var(--wd-fg)">{art === 'jetzt' || art === 'temp' ? tr('sofort') : wann(termin.start.datum, termin.start.zeit)}</span></span>
				<span><span class="wd-sub block text-[13px]">{tr('Essen')}</span><span class="text-[17px] font-semibold tabular-nums" style="color:var(--wd-fg)">{art === 'temp' ? tr('ca.') + ' ' : ''}{wann(termin.ziel.datum, termin.ziel.zeit)}</span></span>
			</div>
			{#if wahl.zutaten.trim()}
				<ul class="grid gap-1.5 px-1 text-[15px] leading-snug {w >= 560 ? 'grid-cols-2 gap-x-6' : ''}" style="color:var(--wd-fg)" aria-label={tr('Zutaten')}>{#each wahl.zutaten.split('\n').filter((z) => z.trim()) as z, i (i)}<li>{z}</li>{/each}</ul>
			{/if}
		</div>
		{#if fehler || ersetzt}<p class="shrink-0 text-[14px] leading-snug" style="color:var(--wd-fg)" role="status">{fehler ? tr(fehler) : laufend ? tr('Ersetzt den laufenden Plan „{name}“.', { name: laufend.name }) : tr('Beendet den manuellen Modus.')}</p>{/if}
		<button class="h-14 shrink-0 rounded-2xl text-[17px] font-semibold disabled:opacity-50" style="background:{akzent};color:#1d1a33" disabled={sendet || (art === 'temp' && fuehlerFehlt)} onclick={starten}>{sicher === 'start' ? tr('Wirklich starten?') : art === 'jetzt' || art === 'temp' ? tr('Rezept starten') : tr('Einplanen')}</button>
	{:else}
		<span class="wd-label shrink-0 text-[17px]">{tr('Rezepte')}</span>
		{#if laufend}
			<div class="wd-well flex shrink-0 items-center gap-3 rounded-xl py-2 pr-2 pl-4">
				<span class="min-w-0 flex-1">
					<span class="block truncate text-[16px] font-semibold" style="color:var(--wd-fg)">{laufend.name}</span>
					<span class="wd-sub block truncate text-[14px]">{glut.plan.warten && laufend.von <= glut.jetzt ? tr('wartet auf {n} °C', { n: glut.plan.warten.ab }) + (glut.plan.warten.ist == null ? '' : ', ' + tr('jetzt {n} °C', { n: Math.round(glut.plan.warten.ist) })) : laufend.von > glut.jetzt ? tr('startet {wann}', { wann: wann(tag(laufend.von), uhrzeit(laufend.von)) }) : tr('läuft, Essen {wann}', { wann: wann(tag(laufend.bis), uhrzeit(laufend.bis)) })}</span>
				</span>
				{#if glut.plan.warten && laufend.von <= glut.jetzt}<button class="{KNOPF} shrink-0" disabled={sendet} onclick={() => !editing && sende({ weiter: true })}>{tr('Weiter')}</button>{/if}
				<button class="{KNOPF} shrink-0 {sicher === 'stopp' ? 'is-on' : ''}" disabled={sendet} onclick={stoppen}>{sicher === 'stopp' ? tr('Wirklich beenden?') : tr('Beenden')}</button>
			</div>
		{/if}
		{#if fehler}<p class="shrink-0 text-[14px]" style="color:var(--wd-fg)" role="status">{tr(fehler)}</p>{/if}
		{#if liste.length}
			<ul class="min-h-0 flex-1 overflow-y-auto">
				{#each liste as r, i (r.id)}
					<li class={i ? 'linie' : ''}>
						<button class="flex min-h-16 w-full items-center gap-3 px-2 py-2 text-left" onclick={() => oeffne(r)}>
							<span class="min-w-0 flex-1">
								<span class="flex items-center gap-2 text-[17px] font-semibold" style="color:var(--wd-fg)"><span class="truncate">{r.name}</span>{#if r.favorit}<svg width="16" height="16" viewBox="0 0 24 24" fill={akzent} class="shrink-0" role="img" aria-label={tr('Favorit')}><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z" /></svg>{/if}</span>
								<span class="wd-sub block truncate text-[14px]">{[lang(r), grad(r), r.gegrillt ? tr('{n}× gegrillt', { n: r.gegrillt }) : ''].filter(Boolean).join(' · ')}</span>
							</span>
							<span class="grid h-11 w-11 shrink-0 place-items-center rounded-full" style="background:{akzent};color:#1d1a33" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg></span>
						</button>
					</li>
				{/each}
			</ul>
		{:else if !fehler}
			<div class="wd-sub grid flex-1 place-items-center p-4 text-center text-sm">{!daten ? tr('Lade …') : auswahl === 'favoriten' ? tr('Noch keine Favoriten. In der Verwaltung unter „Glutwerk“ mit dem Stern markieren.') : tr('Noch keine Rezepte. In der Verwaltung unter „Glutwerk“ anlegen.')}</div>
		{/if}
	{/if}
</div>

<style>
	.linie {
		box-shadow: 0 -1px 0 rgba(var(--wd-rgb), 0.08);
	}
</style>
