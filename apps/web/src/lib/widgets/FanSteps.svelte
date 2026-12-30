<script lang="ts">
	// Lüfter mit Stufen (fan.*), z. B. Dunstabzug mit 10 Stufen – Propeller dreht passend schnell.
	// Optional mit Betriebsart (climate.*), echter Drehzahl, Timer, Tastenlicht und Kindersicherung (z. B. Tuya Local):
	// Ist die Kachel hoch genug, steht alles darauf – sonst öffnet Antippen der Kopfzeile ein Bedienfeld.
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { useLive } from '#lib/live.svelte.ts';
	import { nameOf, num, CARD, ACCENTS, akzent } from './util';

	let {
		entity = '', name = '', steps = '', color = 'tuerkis', betriebEntity = '', tempoEntity = '', timerEntity = '', lichtEntity = '', sperreEntity = '', w = 520, h = 140
	}: {
		entity?: string; name?: string; steps?: string; color?: string; betriebEntity?: string; tempoEntity?: string; timerEntity?: string; lichtEntity?: string; sperreEntity?: string; w?: number; h?: number;
	} = $props();
	const live = useLive();
	let st = $derived(live.get(entity));
	let weg = $derived(!!entity && (!st || st.state === 'unavailable'));
	let label = $derived(name || nameOf(st, tr('Lüfter')));
	let c = $derived(akzent(color, ACCENTS.tuerkis));
	let n = $derived.by(() => {
		const fixed = Number(steps);
		if (fixed > 0) return Math.min(10, fixed);
		const step = st?.attributes.percentage_step as number | undefined;
		return step ? Math.min(10, Math.max(1, Math.round(100 / step))) : 3;
	});
	let pct = $derived(st?.state === 'on' ? ((st.attributes.percentage as number | undefined) ?? 100) : 0);
	let level = $derived(Math.round((pct / 100) * n));

	// ---------- Zusatzwerte ----------
	const da = (id: string) => {
		const s = id ? live.get(id) : undefined;
		return s && s.state !== 'unavailable' ? s : undefined;
	};
	let klima = $derived(da(betriebEntity));
	let voreinstellungen = $derived((klima?.attributes.preset_modes as string[] | undefined) ?? []);
	let art = $derived.by<'' | 'aus' | 'ein' | 'auto' | 'timer'>(() => {
		if (!klima) return '';
		if (klima.state === 'off') return 'aus';
		if (klima.attributes.preset_mode === 'Timer') return 'timer';
		return klima.state === 'auto' ? 'auto' : 'ein';
	});
	let kannAuto = $derived(((klima?.attributes.hvac_modes as string[] | undefined) ?? []).includes('auto'));
	let drehzahl = $derived(num(da(tempoEntity)));
	let dreht = $derived(drehzahl ?? pct);
	let dauer = $derived(dreht > 0 ? Math.max(0.24, 24 / dreht) : 0);
	const zahl = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null);
	let temp = $derived(zahl(klima?.attributes.current_temperature));
	let feuchte = $derived(zahl(klima?.attributes.current_humidity));
	let timer = $derived(da(timerEntity));
	let kannTimer = $derived(!!timer && voreinstellungen.includes('Timer'));
	let rest = $derived(art === 'timer' ? num(timer) : null);
	let licht = $derived(da(lichtEntity));
	let lichtStufe = $derived(licht?.state === 'on' ? Math.round((((licht.attributes.brightness as number | undefined) ?? 255) / 255) * 4) : 0);
	let gesperrt = $derived(da(sperreEntity)?.state === 'locked');

	let status = $derived(
		weg ? tr('Nicht verfügbar')
			: art === 'auto' ? tr('Automatik')
			: art === 'timer' ? (rest ? tr('Timer {n} Min', { n: Math.ceil(rest) }) : 'Timer')
			: level && art !== 'aus' ? tr('Stufe {level}', { level }) : tr('Aus')
	);
	let aktiv = $derived(!weg && (dreht > 0 || (level > 0 && art !== 'aus')));
	let werte = $derived([drehzahl != null ? tr('Drehzahl {n} %', { n: Math.round(drehzahl) }) : '', temp != null ? `${temp} °C` : '', feuchte != null ? tr('{n} % Feuchte', { n: feuchte }) : ''].filter(Boolean));

	// ---------- Aufteilung ----------
	let mehr = $derived(!!klima || !!licht);
	let zeilen = $derived((klima ? 1 : 0) + (kannTimer ? 1 : 0) + (licht ? 1 : 0));
	let zweireihig = $derived(w < 430 && n > 6);
	let flach = $derived(h < 125); // sehr niedrige Kachel: alles kleiner, ohne Messwerte
	let alles = $derived(mehr && h >= 150 + zeilen * 58 + (zweireihig ? 54 : 0));
	let fenster = $state<HTMLDialogElement>();

	// ---------- Schalten ----------
	function set(l: number) {
		if (l === 0) aus();
		else live.call('fan', 'set_percentage', { entity_id: entity }, { percentage: Math.round((l / n) * 100) });
	}
	function aus() {
		if (klima) live.call('climate', 'set_hvac_mode', { entity_id: betriebEntity }, { hvac_mode: 'off' });
		else live.call('fan', 'turn_off', { entity_id: entity });
	}
	const modus = (preset: string, hvac: string) =>
		voreinstellungen.includes(preset)
			? live.call('climate', 'set_preset_mode', { entity_id: betriebEntity }, { preset_mode: preset })
			: live.call('climate', 'set_hvac_mode', { entity_id: betriebEntity }, { hvac_mode: hvac });
	async function starteTimer(min: number) {
		await live.call('number', 'set_value', { entity_id: timerEntity }, { value: min });
		await modus('Timer', 'auto');
	}
	function setLicht(l: number) {
		if (l === 0) live.call('light', 'turn_off', { entity_id: lichtEntity });
		else live.call('light', 'turn_on', { entity_id: lichtEntity }, { brightness: Math.round((l / 4) * 255) });
	}
</script>

{#snippet kopf(klein = false)}
	<span class="wd-chip shrink-0 {klein ? 'h-8 w-8' : 'h-11 w-11'}" class:is-on={aktiv}>
		<svg aria-hidden="true" width={klein ? 20 : 28} height={klein ? 20 : 28} viewBox="0 0 24 24" fill="none" stroke={aktiv ? '#0B0E13' : 'var(--wd-icon)'} stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" class="spin shrink-0" style="animation-duration:{dauer}s;animation-play-state:{dreht > 0 ? 'running' : 'paused'}"><path d="M10.83 13.06c-1.82.94-4.27 2.38-6.02 1.17-1.82-1.26-.62-4.45 1.89-4.94 2.06-.4 3.54.82 4.13 3.77zM13.17 10.94c1.82-.94 4.27-2.38 6.02-1.17 1.82 1.26.62 4.45-1.89 4.94-2.06.4-3.54-.82-4.13-3.77zM10.94 10.83c-.94-1.82-2.38-4.27-1.17-6.02 1.26-1.82 4.45-.62 4.94 1.89.4 2.06-.82 3.54-3.77 4.13zM13.06 13.17c.94 1.82 2.38 4.27 1.17 6.02-1.26 1.82-4.45.62-4.94-1.89-.4-2.06.82-3.54 3.77-4.13z" /></svg>
	</span>
	<span class="flex min-w-0 flex-1 flex-col text-left">
		<span class="wd-label truncate text-[17px]">{label}</span>
		{#if werte.length && !weg && !klein}<span class="wd-sub truncate text-[13px] tabular-nums">{werte.join(' · ')}</span>{/if}
	</span>
	{#if gesperrt}
		<svg role="img" aria-label={tr('Kindersicherung an')} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--wd-icon)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="shrink-0"><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3" /></svg>
	{/if}
	<span class="wd-ink shrink-0 text-[15px] font-semibold" style="color:{aktiv || art === 'auto' || art === 'timer' ? c : 'rgba(var(--wd-rgb), .7)'}">{status}</span>
{/snippet}

{#snippet knopf(text: string, an: boolean, tun: () => void, hinweis = '')}
	<button onclick={tun} disabled={weg} aria-pressed={an} aria-label={hinweis || undefined} class="wd-btn h-11 min-w-0 flex-1 truncate !rounded-xl px-1 text-[15px] font-semibold" class:is-on={an}>{text}</button>
{/snippet}

{#snippet stufen(mitAus: boolean, klein = false)}
	<div class="wd-well reihe flex items-end rounded-2xl {klein ? 'gap-1 p-1' : 'gap-1.5 p-1.5'} {weg ? 'opacity-45' : ''}" role="group" aria-label={tr('Stufen {label}', { label })}>
		{#if mitAus}
			<button onclick={() => set(0)} disabled={weg} aria-pressed={!weg && (level === 0 || art === 'aus')} class="wd-btn {klein ? 'h-8' : 'h-12'} flex-[1.4] !rounded-xl !px-1 text-[15px] font-semibold" style={level === 0 ? '' : 'opacity:.75'}>{tr('Aus')}</button>
		{/if}
		{#each Array.from({ length: n }, (_, i) => i + 1) as l (l)}
			{@const stufe = art === 'aus' ? 0 : level}
			<button
				onclick={() => set(l)}
				disabled={weg}
				aria-pressed={stufe === l}
				aria-label={tr('Stufe {l}', { l })}
				class="wd-btn relative {klein ? 'h-8' : 'h-12'} min-w-0 flex-1 !rounded-xl !px-0 text-[15px] font-semibold"
				class:is-on={l === stufe}
				style={l < stufe ? 'background:linear-gradient(180deg,color-mix(in srgb,var(--wd-c) 40%,transparent),color-mix(in srgb,var(--wd-c) 22%,transparent))' : ''}
			>
				{l}
				<span class="absolute bottom-1 left-1/2 h-1 w-3 max-w-[70%] -translate-x-1/2 rounded-full" style="background:{l <= stufe ? (l === stufe ? '#0B0E13' : 'var(--wd-c)') : 'rgba(var(--wd-rgb),.15)'};opacity:{l === stufe ? 0.4 : 1}" aria-hidden="true"></span>
			</button>
		{/each}
	</div>
{/snippet}

{#snippet bedienung()}
	{#if klima}
		<div class="flex gap-1.5" role="group" aria-label={tr('Betriebsart')}>
			{@render knopf(tr('Aus'), art === 'aus', aus)}
			{@render knopf(tr('Ein'), art === 'ein', () => modus('On', 'fan_only'))}
			{#if kannAuto}{@render knopf(tr('Automatik'), art === 'auto', () => modus('Auto', 'auto'))}{/if}
		</div>
	{/if}
	<div class="breite" class:viele={n > 6}>{@render stufen(!klima)}</div>
	{#if kannTimer}
		<div class="flex items-center gap-1.5" role="group" aria-label={tr('Timer')}>
			<span class="wd-sub w-[76px] shrink-0 truncate text-[14px]">{tr('Timer')}</span>
			{#each [5, 10, 15, 30] as m (m)}{@render knopf(tr('{n} Min', { n: m }), false, () => starteTimer(m), tr('Timer {n} Min', { n: m }))}{/each}
		</div>
	{/if}
	{#if licht}
		<div class="flex items-center gap-1.5" role="group" aria-label={tr('Tastenlicht')}>
			<span class="wd-sub w-[76px] shrink-0 truncate text-[14px]">{tr('Tastenlicht')}</span>
			{@render knopf(tr('Aus'), lichtStufe === 0, () => setLicht(0))}
			{#each [1, 2, 3, 4] as l (l)}{@render knopf(String(l), lichtStufe === l, () => setLicht(l), tr('Tastenlicht Stufe {l}', { l }))}{/each}
		</div>
	{/if}
{/snippet}

<div class="flex h-full w-full flex-col justify-center px-4 {flach ? 'gap-1.5 py-1' : 'gap-3 py-3'} {CARD}" style="--wd-c:{c}">
	{#if mehr && !alles}
		<button class="flex w-full min-w-0 items-center gap-3" aria-haspopup="dialog" aria-label={tr('{label} bedienen', { label })} onclick={() => fenster?.showModal()}>
			{@render kopf(flach)}
			<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--wd-icon)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="shrink-0"><path d="M9 6l6 6-6 6" /></svg>
		</button>
	{:else}
		<div class="flex min-w-0 items-center gap-3">{@render kopf(flach)}</div>
	{/if}
	{#if alles}{@render bedienung()}{:else}{@render stufen(true, flach)}{/if}
</div>

{#if mehr && !alles}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
	<dialog bind:this={fenster} class="feld" style="--wd-c:{c}" aria-label={label} onclick={(e) => e.target === fenster && fenster?.close()}>
		<div class="flex flex-col gap-4 p-5">
			<div class="flex min-w-0 items-center gap-3">
				{@render kopf()}
				<button class="wd-btn grid h-11 w-11 shrink-0 place-items-center !rounded-xl !p-0" aria-label={tr('Schließen')} onclick={() => fenster?.close()}>
					<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
				</button>
			</div>
			{@render bedienung()}
		</div>
	</dialog>
{/if}

<style>
	.spin {
		animation: spin linear infinite;
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	/* Schmal (Handy): viele Stufen in zwei Reihen, damit man sie gut trifft */
	.breite {
		container-type: inline-size;
	}
	@container (max-width: 400px) {
		.viele .reihe {
			display: grid;
			grid-template-columns: repeat(5, 1fr);
		}
	}
	.feld {
		margin: auto;
		width: min(620px, calc(100vw - 24px));
		max-height: calc(100vh - 24px);
		overflow: auto;
		border: 1px solid rgba(var(--wd-rgb), 0.14);
		border-radius: 24px;
		background: #1b1f2a;
		color: rgb(var(--wd-rgb));
		box-shadow: 0 24px 70px rgba(0, 0, 0, 0.5);
	}
	:global(.wd-hell) .feld {
		background: #f6f7fb;
	}
	.feld::backdrop {
		background: rgba(8, 10, 16, 0.6);
	}
</style>
