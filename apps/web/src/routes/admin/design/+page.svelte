<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import { PANEL, FIELD, SELECT, BTN, BTN_PRIMARY, LABEL, LABEL_TEXT, HINT } from '#lib/admin/ui.ts';
	import { setContext } from 'svelte';
	import Icon from '#lib/Icon.svelte';
	import Scaled from '#lib/admin/Scaled.svelte';
	import { t } from '#lib/i18n.svelte.ts';
	import Toggle from '#lib/widgets/Toggle.svelte';
	import Cover from '#lib/widgets/Cover.svelte';
	import { Live, provideLive } from '#lib/live.svelte.ts';
	import { ICON_SETS, TOGGLE_LOOKS, COVER_LOOKS, THEMES, type IconSet, type ToggleLook, type CoverLook, type Theme } from '#lib/ui.ts';
	import { useTheme } from '#lib/theme.svelte.ts';

	let { data, form }: PageProps = $props();
	const OTHER = '__andere';
	// Startwerte einmalig übernehmen (danach gehört der Zustand dem Formular)
	const { design: d0, textFonts: TF, numFonts: NF } = untrack(() => data);
	let textSel = $state(TF.includes(d0.textFont) ? d0.textFont : OTHER);
	let textCustom = $state(TF.includes(d0.textFont) ? '' : d0.textFont);
	let numSel = $state(NF.includes(d0.numFont) ? d0.numFont : OTHER);
	let numCustom = $state(NF.includes(d0.numFont) ? '' : d0.numFont);
	let accent = $state(d0.accent);
	let cardAlpha = $state(d0.cardAlpha);
	let cardBorder = $state(d0.cardBorder);
	let radius = $state(d0.radius);
	let depth = $state(d0.depth ?? 'plastisch');
	const DEPTH = { flach: 0, weich: 0.55, plastisch: 1 } as const;
	let iconSet = $state<IconSet>(d0.iconSet ?? 'linien');
	let toggle = $state<ToggleLook>(d0.toggle ?? 'kugel');
	let cover = $state<CoverLook>(d0.cover ?? 'fenster');
	let themePref = $state<Theme>(d0.theme ?? 'dunkel');
	const theme = useTheme(() => themePref);
	setContext('wd-iconset', () => iconSet);
	// Beispielgeräte für die Vorschau (ohne Verbindung zu Home Assistant)
	const now = new Date().toISOString();
	const fake = (entity_id: string, state: string, attributes: Record<string, unknown>) => ({ entity_id, state, attributes, last_changed: now, last_updated: now });
	provideLive(
		new Live(
			[
				fake('light.vorschau_an', 'on', { friendly_name: tr('Terrasse') }),
				fake('switch.vorschau_aus', 'off', { friendly_name: tr('Keller') }),
				fake('cover.vorschau', 'open', { friendly_name: tr('Wohnzimmer'), current_position: 40 })
			],
			[]
		)
	);
	const SAMPLE = ['haus', 'licht', 'blitz', 'flamme', 'sonne', 'thermo', 'garage', 'musik'];
	let busy = $state(false);

	let textFont = $derived(textSel === OTHER ? textCustom.trim() : textSel);
	let numFont = $derived(numSel === OTHER ? numCustom.trim() : numSel);
	const slug = (f: string) => f.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
	let installed = $derived(new Set(data.installed));
	let missing = $derived([...new Set([textFont, numFont])].filter((f) => f && !installed.has(slug(f))));

	const ACCENTS = [
		['#ffb878', tr('Bernstein')],
		['#8ff0c4', tr('Mint')],
		['#9db8ff', tr('Himmel')],
		['#7ee8f0', tr('Türkis')],
		['#c4a7ff', tr('Lavendel')],
		['#ff9cc5', tr('Rosé')]
	];
	const RADIUS = { eckig: '0.75rem', normal: '1.5rem', rund: '2.25rem' } as const;
	let vars = $derived(
		`--font-sans:'${textFont}',system-ui,sans-serif;--font-mono:'${numFont}',ui-monospace,monospace;--color-glow:${accent};` +
			`--wd-card-bg:rgba(12,14,34,${cardAlpha / 100});--wd-card-border:${cardBorder ? 'rgba(255,255,255,.15)' : 'transparent'};--wd-radius:${RADIUS[radius]};--wd-d:${DEPTH[depth]}`
	);
	// Vorschau im hellen Modus: Karten hell (wie designCss → --wd-card-bg-hell)
	let previewVars = $derived(
		theme.light
			? `${vars};--wd-card-bg:rgba(255,255,255,${Math.min(0.92, cardAlpha / 100 + 0.25)});--wd-card-border:${cardBorder ? 'rgba(29,26,51,.12)' : 'transparent'}`
			: vars
	);
	const pending = () => {
		busy = true;
		return ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => update({ reset: false }).finally(() => (busy = false));
	};
</script>

<svelte:head>
	{#each [textFont, numFont] as f (f)}
		{#if f && installed.has(slug(f))}<link rel="stylesheet" href="/fonts/{slug(f)}/font.css" />{/if}
	{/each}
</svelte:head>

<Head title={tr('Design')} desc="Schriften, Akzentfarbe und Kartenstil für alle Seiten, Tablets und die Verwaltung." />

{#if form?.error}<p role="alert" class="mb-5 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr(form.error ?? '')}</p>{/if}
{#if form && 'ok' in form && form.ok}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr(String(form.ok))}</p>{/if}

<form method="POST" action="?/sprache" use:enhance={pending} class="{PANEL} mb-6 grid gap-3 p-5 sm:p-6">
	<h2 class="text-lg font-semibold">{t('Sprache der Oberfläche')}</h2>
	<div class="flex flex-wrap items-center gap-3">
		<select name="sprache" class="{SELECT} min-w-56" value={data.sprache} aria-label={t('Sprache')}>
			<option value="auto">{t('Automatisch (Browsersprache)')}</option>
			<option value="de">{tr('Deutsch')}</option>
			<option value="en">{tr('English')}</option>
		</select>
		<button class={BTN_PRIMARY}>{t('Speichern')}</button>
	</div>
	<p class={HINT}>{t('Gilt für Verwaltung, Seiten und Tablets. „Automatisch“ richtet sich nach der Sprache des Browsers bzw. Tablets; einzelne Tablets lassen sich unter Verwaltung → Tablets & Handys abweichend einstellen.')}</p>
	<p class={HINT}>{t('Die Übersetzung ins Englische ist noch nicht vollständig – fehlende Texte erscheinen auf Deutsch.')}</p>
</form>

<div class="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
	<form method="POST" action="?/save" use:enhance={pending} class="{PANEL} grid content-start gap-6 p-5 sm:p-6">
		<fieldset class="grid gap-3">
			<legend class="mb-1 text-lg font-semibold">{tr('Schriften')}</legend>
			<label class={LABEL}>
				<span class={LABEL_TEXT}>{tr('Texte und Überschriften')}</span>
				<select bind:value={textSel} class={SELECT}>
					{#each data.textFonts as f (f)}<option value={f}>{f}</option>{/each}
					<option value={OTHER}>{tr('Andere Google-Schrift …')}</option>
				</select>
			</label>
			{#if textSel === OTHER}
				<input bind:value={textCustom} aria-label={tr('Name der Google-Schrift für Texte')} placeholder={tr('Name wie auf fonts.google.com, z. B. Sora')} class={FIELD} />
			{/if}
			<label class={LABEL}>
				<span class={LABEL_TEXT}>{tr('Zahlen und Messwerte')}</span>
				<select bind:value={numSel} class={SELECT}>
					{#each data.numFonts as f (f)}<option value={f}>{f}</option>{/each}
					<option value={OTHER}>{tr('Andere Google-Schrift …')}</option>
				</select>
			</label>
			{#if numSel === OTHER}
				<input bind:value={numCustom} aria-label={tr('Name der Google-Schrift für Zahlen')} placeholder={tr('z. B. Azeret Mono')} class={FIELD} />
			{/if}
			<input type="hidden" name="textFont" value={textFont} />
			<input type="hidden" name="numFont" value={numFont} />
			<p class={HINT}>{tr('Schriften werden einmalig von Google Fonts geladen und dann von ViuCore selbst ausgeliefert – Tablets und Browser fragen nie bei Google an.')}</p>
		</fieldset>

		<fieldset class="grid gap-3">
			<legend class="mb-1 text-lg font-semibold">{tr('Akzentfarbe')}</legend>
			<div class="flex flex-wrap items-center gap-2" role="radiogroup" aria-label={tr('Akzentfarbe')}>
				{#each ACCENTS as [c, n] (c)}
					<button
						type="button"
						role="radio"
						aria-checked={accent === c}
						aria-label={n}
						title={n}
						onclick={() => (accent = c)}
						class="h-10 w-10 rounded-full ring-offset-2 ring-offset-[#14142a] transition {accent === c ? 'ring-2 ring-white' : ''}"
						style="background:{c}"
					></button>
				{/each}
				<label class="flex items-center gap-2 text-sm text-muted">
					<input type="color" bind:value={accent} class="h-10 w-12 cursor-pointer rounded-lg border-0 bg-transparent" aria-label={tr('Eigene Akzentfarbe')} />
					{tr('eigene')}
				</label>
			</div>
			<input type="hidden" name="accent" value={accent} />
		</fieldset>

		<fieldset class="grid gap-3">
			<legend class="mb-1 text-lg font-semibold">{tr('Karten')}</legend>
			<label class={LABEL}>
				<span class="flex justify-between {LABEL_TEXT}"><span>{tr('Deckkraft')}</span><span class="font-mono text-muted">{cardAlpha} %</span></span>
				<input type="range" name="cardAlpha" min="0" max="95" step="5" bind:value={cardAlpha} class="accent-[var(--color-glow)]" />
			</label>
			<label class="flex items-center gap-2 text-sm font-medium">
				<input type="checkbox" name="cardBorder" value="ja" bind:checked={cardBorder} class="rounded border-white/30 bg-white/5 text-glow" />
				{tr('Feiner Rahmen')}
			</label>
			<div class="flex gap-2" role="radiogroup" aria-label={tr('Ecken')}>
				{#each [['eckig', tr('Eckig')], ['normal', tr('Normal')], ['rund', tr('Rund')]] as [v, l] (v)}
					<label class="flex-1 cursor-pointer rounded-xl border px-3 py-2.5 text-center text-sm {radius === v ? 'border-glow bg-glow/10 text-glow' : 'border-white/15 hover:bg-white/5'}">
						<input type="radio" name="radius" value={v} bind:group={radius} class="sr-only" />
						{l}
					</label>
				{/each}
			</div>
			<div class="mt-1 text-sm font-medium">{tr('Tiefe')}</div>
			<div class="grid grid-cols-3 gap-2" role="radiogroup" aria-label={tr('Tiefe')}>
				{#each [['flach', tr('Flach'), tr('ohne Schatten')], ['weich', tr('Weich'), tr('leichte Tiefe')], ['plastisch', tr('Plastisch'), tr('3D mit Licht')]] as [v, l, sub] (v)}
					<label class="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border p-3 text-sm {depth === v ? 'border-glow bg-glow/10' : 'border-white/10 hover:bg-white/5'}">
						<input type="radio" name="depth" value={v} bind:group={depth} class="sr-only" />
						<span class="wd-btn h-9 w-14" style="--wd-d:{DEPTH[v as keyof typeof DEPTH]}" aria-hidden="true"></span>
						<span class="font-medium {depth === v ? 'text-glow' : ''}">{l}</span>
						<span class="text-xs text-muted">{sub}</span>
					</label>
				{/each}
			</div>
		</fieldset>

		<fieldset class="grid gap-3">
			<legend class="mb-1 text-lg font-semibold">{tr('Modus')}</legend>
			<div class="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label={tr('Heller oder dunkler Modus')}>
				{#each THEMES as t (t.value)}
					<label class="flex cursor-pointer flex-col gap-1 rounded-2xl border p-3 text-sm {themePref === t.value ? 'border-glow bg-glow/10' : 'border-white/10 hover:bg-white/5'}">
						<input type="radio" name="theme" value={t.value} bind:group={themePref} class="sr-only" />
						<span class="flex items-center gap-2" aria-hidden="true">
							<span class="h-5 w-5 rounded-full border border-white/30" style="background:{t.value === 'dunkel' ? '#14132b' : t.value === 'hell' ? '#eef1f8' : 'linear-gradient(90deg,#eef1f8 50%,#14132b 50%)'}"></span>
							<b>{tr(t.label ?? '')}</b>
						</span>
						<span class="text-muted">{tr(t.desc ?? '')}</span>
					</label>
				{/each}
			</div>
			<p class={HINT}>{tr('Gilt für Seiten und Tablets, nicht für die Verwaltung.')}</p>
		</fieldset>

		<fieldset class="grid gap-3">
			<legend class="mb-1 text-lg font-semibold">{tr('Symbole')}</legend>
			<div class="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={tr('Symbolset')}>
				{#each ICON_SETS as s (s.value)}
					<label class="flex cursor-pointer flex-col gap-2 rounded-2xl border p-3 {iconSet === s.value ? 'border-glow bg-glow/10' : 'border-white/10 hover:bg-white/5'}">
						<input type="radio" name="iconSet" value={s.value} bind:group={iconSet} class="sr-only" />
						<span class="flex justify-between gap-1 {iconSet === s.value ? 'text-glow' : 'text-white/85'}" aria-hidden="true">
							{#each SAMPLE as n (n)}<Icon name={n} set={s.value} size={22} />{/each}
						</span>
						<span class="text-sm"><b>{tr(s.label ?? '')}</b> <span class="text-muted">· {tr(s.desc ?? '')}</span></span>
					</label>
				{/each}
			</div>
		</fieldset>

		<fieldset class="grid gap-3">
			<legend class="mb-1 text-lg font-semibold">{tr('Bedienelemente')}</legend>
			<span class={LABEL_TEXT}>{tr('Licht und Schalter')}</span>
			<div class="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label={tr('Stil für Licht und Schalter')}>
				{#each TOGGLE_LOOKS as l (l.value)}
					<label class="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border p-2 text-sm {toggle === l.value ? 'border-glow bg-glow/10' : 'border-white/10 hover:bg-white/5'}" style={vars}>
						<input type="radio" name="toggle" value={l.value} bind:group={toggle} class="sr-only" />
						<span class="pointer-events-none block w-full" aria-hidden="true" inert>
							<Scaled w={l.value === 'schalter' || l.value === 'pille' ? 300 : 200} h={l.value === 'schalter' || l.value === 'pille' ? 100 : 180}><div class="h-full w-full p-1"><Toggle entity="light.vorschau_an" look={l.value} /></div></Scaled>
						</span>
						{tr(l.label ?? '')}
					</label>
				{/each}
			</div>
			<span class="mt-2 {LABEL_TEXT}">{tr('Rollos')}</span>
			<div class="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label={tr('Stil für Rollos')}>
				{#each COVER_LOOKS as l (l.value)}
					<label class="flex cursor-pointer flex-col gap-2 rounded-2xl border p-2 text-center text-sm {cover === l.value ? 'border-glow bg-glow/10' : 'border-white/10 hover:bg-white/5'}" style={vars}>
						<input type="radio" name="cover" value={l.value} bind:group={cover} class="sr-only" />
						<span class="pointer-events-none block w-full" aria-hidden="true" inert>
							<Scaled w={l.value === 'kompakt' ? 380 : 330} h={l.value === 'kompakt' ? 84 : 190}><Cover entity="cover.vorschau" look={l.value} /></Scaled>
						</span>
						{tr(l.label ?? '')}
					</label>
				{/each}
			</div>
			<p class={HINT}>{tr('Gilt für alle Seiten. Einzelne Widgets können im Editor einen anderen Stil bekommen.')}</p>
		</fieldset>

		<div class="flex flex-wrap gap-2">
			<button class={BTN_PRIMARY} disabled={busy || !textFont || !numFont}>{busy ? tr('Lade Schriften …') : tr('Speichern')}</button>
			<button formaction="?/reset" formnovalidate class={BTN} disabled={busy}>{tr('Standard')}</button>
		</div>
	</form>

	<section aria-labelledby="h-prev" class="grid content-start gap-3">
		<h2 id="h-prev" class="text-lg font-semibold">{tr('Vorschau')}</h2>
		<div class="overflow-hidden rounded-3xl border border-white/10 p-6 {theme.light ? 'wd-hell' : ''}" style="{previewVars};background:{theme.light ? 'linear-gradient(180deg,#8cbaf2,#e6f0fd)' : 'linear-gradient(180deg,#0A1130,#18193F 55%,#33244D)'}">
			<div class="font-sans">
				<div class="text-sm text-white/70">{tr('Sonntag, 22. November')}</div>
				<div class="text-[64px] leading-none font-light tracking-tight">21:47</div>
				<div class="mt-1 text-lg">{tr('Guten Abend')}</div>
			</div>
			<div class="mt-6 grid grid-cols-2 gap-3 font-sans">
				<div class="wd-card px-4 py-3">
					<div class="text-xs tracking-[1.5px] text-white/70">{tr('PV JETZT')}</div>
					<div class="font-mono text-3xl">4,2 <span class="text-base text-white/70">kW</span></div>
				</div>
				<div class="h-[170px]" inert><Toggle entity="light.vorschau_an" look={toggle} /></div>
				<div class="h-[170px]" inert><Toggle entity="switch.vorschau_aus" look={toggle} icon="power" /></div>
				<div class="col-span-2 {cover === 'kompakt' ? 'h-[76px]' : 'h-[170px]'}" inert><Cover entity="cover.vorschau" look={cover} /></div>
				<div class="wd-card col-span-2 flex items-center justify-between px-4 py-3">
					<span>{tr('Dunstabzug')}</span>
					<span class="flex gap-1.5">
						{#each [1, 2, 3, 4] as s (s)}<span class="grid h-8 w-8 place-items-center rounded-lg font-mono text-sm {s === 3 ? 'bg-glow text-night' : 'bg-white/10'}">{s}</span>{/each}
					</span>
				</div>
			</div>
		</div>
		{#if missing.length}
			<form method="POST" action="?/loadFont" use:enhance={pending} class="flex flex-wrap items-center gap-3 text-sm text-muted">
				<input type="hidden" name="font" value={missing[0]} />
				„{missing[0]}{tr('“ ist noch nicht geladen – die Vorschau zeigt eine Ersatzschrift.')}
				<button class={BTN} disabled={busy}>{busy ? tr('Lade …') : tr('Für Vorschau laden')}</button>
			</form>
		{/if}
	</section>
</div>
