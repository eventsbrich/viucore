<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import { PANEL, BTN, BTN_PRIMARY, BTN_DANGER, FIELD, LABEL, LABEL_TEXT, HINT } from '#lib/admin/ui.ts';

	let { data, form }: PageProps = $props();
	let level = $state(untrack(() => data.level));
	let to = $state(untrack(() => data.recipient));
	let note = $state('');
	let busy = $state('');
	let filter = $state<'alle' | 'probleme' | 'debug'>('alle');
	let search = $state('');
	let refreshing = $state(false);

	const hours = untrack(() => data.debugHours);
	const LEVELS = [
		{ v: 'aus', title: tr('Aus'), text: tr('Nichts wird gespeichert. Nur für den Notfall gedacht.') },
		{ v: 'normal', title: tr('Normal'), text: tr('Starts, Anmeldungen, Verbindungen, Warnungen und Fehler.') },
		{ v: 'debug', title: tr('Debug'), text: tr('Zusätzlich jede Anfrage und jeder Befehl. Endet nach {hours} Stunden von selbst.', { hours }) }
	] as const;

	const sevOf = (l: string) => / (DEBUG|INFO |WARN |ERROR) /.exec(l)?.[1].trim() ?? '';
	let shown = $derived(
		data.lines
			.filter((l) => (filter === 'probleme' ? /WARN|ERROR/.test(sevOf(l)) : filter === 'debug' ? sevOf(l) === 'DEBUG' : true))
			.filter((l) => !search || l.toLowerCase().includes(search.toLowerCase()))
			.reverse()
	);
	const mb = (n: number) => (n < 1048576 ? tr('{p0} KB', { p0: Math.max(0, Math.round(n / 1024)) }) : `${(n / 1048576).toFixed(1).replace('.', ',')} MB`);
	let rest = $derived.by(() => {
		if (data.level !== 'debug' || !data.debugUntil) return '';
		const m = Math.max(0, Math.round((data.debugUntil - Date.now()) / 60000));
		return m >= 60 ? tr('noch {p0} Std {p1} Min', { p0: Math.floor(m / 60), p1: m % 60 }) : tr('noch {m} Min', { m });
	});
	const COLOR: Record<string, string> = { ERROR: 'text-red-300', WARN: 'text-amber-200', DEBUG: 'text-white/45', INFO: '' };
	const done = (r: { update: (o?: { reset?: boolean }) => Promise<void> }) => r.update({ reset: false }).finally(() => (busy = ''));
	const msg = (sc: string) => (form && 'scope' in form && form.scope === sc ? (form as { ok?: string; error?: string }) : null);
	async function refresh() {
		refreshing = true;
		await invalidateAll().finally(() => (refreshing = false));
	}
</script>

<Head title={tr('Protokoll')} desc="Was ViuCore im Hintergrund tut – zum Nachsehen, Herunterladen oder Senden, wenn etwas nicht klappt." />

{#if form && !('scope' in form) && 'error' in form && form.error}<p role="alert" class="mb-5 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr(form.error ?? '')}</p>{/if}
{#if form && !('scope' in form) && 'ok' in form && form.ok}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr(String(form.ok))}</p>{/if}

<form method="POST" action="?/level" use:enhance={() => ((busy = 'level'), done)} class="{PANEL} mb-6 grid gap-4 p-5 sm:p-6">
	<div class="flex flex-wrap items-baseline justify-between gap-2">
		<h2 class="text-lg font-semibold">{tr('Stufe')}</h2>
		{#if rest}<span class="text-sm text-amber-100">{tr('Debug läuft –')} {rest}</span>{/if}
	</div>
	<fieldset class="grid gap-3 sm:grid-cols-3">
		<legend class="sr-only">{tr('Protokollstufe')}</legend>
		{#each LEVELS as l (l.v)}
			<label class="flex cursor-pointer gap-3 rounded-2xl border p-4 {level === l.v ? 'border-glow bg-glow/[.07]' : 'border-white/10 hover:border-white/25'}">
				<input type="radio" name="level" value={l.v} bind:group={level} class="mt-1 border-white/30 bg-white/5 text-glow" />
				<span>
					<span class="block font-semibold">{l.title}</span>
					<span class="block text-sm text-muted">{l.text}</span>
				</span>
			</label>
		{/each}
	</fieldset>
	<div><button class={BTN_PRIMARY} disabled={busy === 'level' || level === data.level}>{tr('Übernehmen')}</button></div>
</form>

<div class="mb-6 grid gap-6 lg:grid-cols-2">
	<section class="{PANEL} grid content-start gap-3 p-5 sm:p-6" aria-labelledby="h-dl">
		<h2 id="h-dl" class="text-lg font-semibold">{tr('Herunterladen')}</h2>
		<p class="text-sm text-muted">
			{tr('Eine Textdatei mit Version, System, Tablets, Hinweisen und dem ganzen Protokoll (')}{mb(data.size)}{tr('). Tokens und Passwörter sind unkenntlich gemacht.')}
		</p>
		<div class="flex flex-wrap gap-3">
			<a href="/admin/protokoll/download" class={BTN_PRIMARY} data-sveltekit-reload>{tr('Protokoll herunterladen')}</a>
			<form method="POST" action="?/clear" use:enhance={({ cancel }) => { if (!confirm(tr('Protokoll wirklich leeren? Das lässt sich nicht rückgängig machen.'))) return cancel(); return done; }}>
				<button class={BTN_DANGER} disabled={!data.size}>{tr('Leeren')}</button>
			</form>
		</div>
	</section>

	<form method="POST" action="?/send" use:enhance={() => ((busy = 'send'), (r) => done(r).then(() => { if (r.result.type === 'success') note = ''; }))} class="{PANEL} grid content-start gap-3 p-5 sm:p-6" aria-labelledby="h-send">
		<h2 id="h-send" class="text-lg font-semibold">{tr('Per E-Mail senden')}</h2>
		{#if msg('send')?.error}<p role="alert" class="rounded-xl bg-red-400/10 px-3 py-2 text-sm text-red-100">{tr(msg('send')?.error ?? '')}</p>{/if}
		{#if msg('send')?.ok}<p role="status" class="rounded-xl bg-mint/10 px-3 py-2 text-sm text-mint">{msg('send')?.ok}</p>{/if}
		{#if data.mail}
			<label class={LABEL}>
				<span class={LABEL_TEXT}>{tr('An (mehrere mit Komma)')}</span>
				<input name="to" type="text" inputmode="email" bind:value={to} required class={FIELD} placeholder={tr('support@example.com')} />
			</label>
			<label class={LABEL}>
				<span class={LABEL_TEXT}>{tr('Nachricht (optional)')}</span>
				<textarea name="note" bind:value={note} rows="3" maxlength="2000" class={FIELD} placeholder={tr('Was ist passiert, und wann ungefähr?')}></textarea>
			</label>
			<div><button class={BTN_PRIMARY} disabled={busy === 'send'}>{busy === 'send' ? tr('Sende …') : tr('Protokoll senden')}</button></div>
		{:else}
			<p class="text-sm text-muted">{tr('Zum Senden zuerst')} <a href="/admin/email" class="text-glow underline">{tr('E-Mail einrichten')}</a>{tr('. Herunterladen geht auch ohne.')}</p>
		{/if}
	</form>
</div>

<section class="{PANEL} p-5 sm:p-6" aria-labelledby="h-lines">
	<div class="flex flex-wrap items-end gap-3">
		<h2 id="h-lines" class="mr-auto text-lg font-semibold">{tr('Letzte Meldungen')}</h2>
		<label class="{LABEL} text-sm">
			<span class="sr-only">{tr('Filter')}</span>
			<select bind:value={filter} class="rounded-xl border-white/15 bg-[var(--vc-surface)] text-sm text-ink">
				<option value="alle">{tr('Alle')}</option>
				<option value="probleme">{tr('Warnungen und Fehler')}</option>
				<option value="debug">{tr('Nur Debug')}</option>
			</select>
		</label>
		<label class="{LABEL} text-sm">
			<span class="sr-only">{tr('Suchen')}</span>
			<input type="search" bind:value={search} placeholder={tr('Suchen …')} class="{FIELD} text-sm" />
		</label>
		<button type="button" class={BTN} onclick={refresh} disabled={refreshing}>{refreshing ? tr('Lade …') : tr('Aktualisieren')}</button>
	</div>
	{#if shown.length}
		<pre class="mt-4 max-h-[60vh] overflow-auto rounded-xl bg-black/40 p-3 font-mono text-xs leading-relaxed">{#each shown as l, i (i)}<span class="block whitespace-pre-wrap {COLOR[sevOf(l)] ?? ''}">{l}</span>{/each}</pre>
		<p class="mt-2 {HINT}">{tr('Neueste oben ·')} {shown.length} {tr('von')} {data.lines.length} {tr('Zeilen (die letzten 400).')}</p>
	{:else}
		<p class="mt-4 text-sm text-muted">{data.lines.length ? tr('Keine Zeile passt zum Filter.') : data.level === 'aus' ? tr('Das Protokoll ist aus.') : tr('Noch keine Meldungen.')}</p>
	{/if}
</section>
