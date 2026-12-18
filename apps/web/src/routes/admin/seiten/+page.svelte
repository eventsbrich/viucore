<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import { PANEL, FIELD, SELECT, BTN, BTN_PRIMARY, BTN_DANGER, LABEL, LABEL_TEXT, HINT } from '#lib/admin/ui.ts';
	import { KLASSEN, type Klasse } from '#lib/geraet.ts';

	let { data, form }: PageProps = $props();
	let title = $state('');
	// svelte-ignore state_referenced_locally
	let screen = $state(data.screens[0]?.id ?? '');
	let formatFor = $state('');
	// Filter nach Gerät (gemerkt im Browser)
	let filter = $state<Klasse | 'alle'>('alle');
	$effect(() => {
		try {
			const f = localStorage.getItem('viucore:seiten-filter');
			if (f === 'alle' || (f && f in KLASSEN)) filter = f as Klasse | 'alle';
		} catch {}
	});
	const setzeFilter = (f: Klasse | 'alle') => {
		filter = f;
		try {
			localStorage.setItem('viucore:seiten-filter', f);
		} catch {}
	};
	const anzahl = (k: Klasse) => data.pages.filter((p) => p.klasse === k).length;
	let sichtbar = $derived(filter === 'alle' ? data.pages : data.pages.filter((p) => p.klasse === filter));
	let ohneHandy = $derived(data.pages.filter((p) => p.klasse !== 'handy' && !data.pages.some((h) => h.title === p.title + tr(' · Handy'))).length);
	const keep = () => ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => update({ reset: false });
</script>

<Head title={tr('Seiten')} desc="Seiten für Wandtablet, Handy oder Bildschirm. Gestaltet werden sie im Editor, zugewiesen unter Tablets & Handys.">
	{#snippet actions()}
		{#if ohneHandy}
			<form method="POST" action="?/handy" use:enhance={keep}><input type="hidden" name="alle" value="ja" /><button class={BTN} title={tr('Für {ohneHandy} Seiten eine Handy-Version (Galaxy S26 Ultra) anlegen', { ohneHandy: ohneHandy })}>{tr('Handy-Versionen anlegen (')}{ohneHandy})</button></form>
		{/if}
		<a class={BTN} href="/admin/seiten/raeume">{tr('Seiten aus Räumen erzeugen')}</a>
	{/snippet}
</Head>

{#if form?.error}<p role="alert" class="mb-5 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr(form.error ?? '')}</p>{/if}
{#if form && 'ok' in form && form.ok}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr(String(form.ok))}</p>{/if}

<section class="{PANEL} mb-6 p-5 sm:p-6" aria-labelledby="h-new">
	<h2 id="h-new" class="text-lg font-semibold">{tr('Neue Seite')}</h2>
	<form method="POST" action="?/create" use:enhance class="mt-4 flex flex-wrap items-end gap-3">
		<label class="{LABEL} min-w-56 flex-1">
			<span class={LABEL_TEXT}>{tr('Name')}</span>
			<input name="title" bind:value={title} required maxlength="60" placeholder={tr('z. B. Garten')} class={FIELD} />
		</label>
		<label class={LABEL}>
			<span class={LABEL_TEXT}>{tr('Bildschirmgröße')}</span>
			<select name="screen" bind:value={screen} class={SELECT}>
				{#each data.screens as s (s.id)}<option value={s.id}>{tr(s.label ?? '')}</option>{/each}
			</select>
		</label>
		<label class={LABEL}>
			<span class={LABEL_TEXT}>{tr('Vorlage')}</span>
			<select name="vorlage" class={SELECT}>
				<option value="">{tr('Leer')}</option>
				<option value="multimedia">{tr('Multimedia (Lautsprecher, Spotify, Alexa)')}</option>
			</select>
		</label>
		<button class="{BTN_PRIMARY} h-[42px]">{tr('Anlegen und gestalten')}</button>
	</form>
	<p class="mt-2 {HINT}">{tr('Eigene Größen (z. B. aus einem gekoppelten Tablet) unter')} <a href="/admin/bildschirme" class="text-glow underline">{tr('Bildschirmgrößen')}</a>.</p>
</section>

<div class="mb-4 flex flex-wrap gap-2" role="group" aria-label={tr('Seiten filtern')}>
	<button onclick={() => setzeFilter('alle')} class="h-9 rounded-xl px-3.5 text-sm font-semibold {filter === 'alle' ? 'bg-glow text-night' : 'border border-[var(--vc-line)] text-muted hover:text-ink'}">{tr('Alle (')}{data.pages.length})</button>
	{#each Object.entries(KLASSEN) as [k, label] (k)}
		{#if anzahl(k as Klasse)}
			<button onclick={() => setzeFilter(k as Klasse)} class="h-9 rounded-xl px-3.5 text-sm font-semibold {filter === k ? 'bg-glow text-night' : 'border border-[var(--vc-line)] text-muted hover:text-ink'}">{label} ({anzahl(k as Klasse)})</button>
		{/if}
	{/each}
</div>

<ul class="grid gap-3">
	{#each sichtbar as p (p.slug)}
		<li class="{PANEL} px-5 py-4">
			<div class="flex flex-wrap items-center gap-x-4 gap-y-2">
				<div class="min-w-0 flex-1">
					<div class="flex flex-wrap items-center gap-2 text-lg font-semibold">
						{p.title}
						<span class="rounded-full bg-white/[.08] px-2.5 py-0.5 text-xs font-medium text-muted">{KLASSEN[p.klasse]}</span>
						{#if p.start}<span class="rounded-full bg-glow/20 px-2.5 py-0.5 text-xs font-semibold text-glow">{tr('Startseite')}</span>{/if}
					</div>
					<div class="text-sm text-muted">
						{p.w}×{p.h}{p.screen ? ` · ${p.screen}` : ''} · {p.widgets} {tr('Widgets · bearbeitet')} {p.when}
						{#if p.usedBy.length}{tr('· auf')} {p.usedBy.join(', ')}{/if}
					</div>
				</div>
				<a href="/p/{p.slug}" class="rounded-xl px-3 py-2 text-sm hover:bg-white/10">{tr('Ansehen')}</a>
				<a href="/edit/{p.slug}" class={BTN_PRIMARY}>{tr('Bearbeiten')}</a>
			</div>
			<div class="mt-3 flex flex-wrap gap-1.5 border-t border-white/[.07] pt-3">
				{#if !p.start}
					<form method="POST" action="?/start" use:enhance={keep}><input type="hidden" name="slug" value={p.slug} /><button class="rounded-lg px-3 py-1.5 text-sm hover:bg-white/10">{tr('Als Startseite')}</button></form>
				{/if}
				{#if p.klasse !== 'handy' && !data.pages.some((h) => h.title === p.title + tr(' · Handy'))}
					<form method="POST" action="?/handy" use:enhance={keep}><input type="hidden" name="slug" value={p.slug} /><button class="rounded-lg px-3 py-1.5 text-sm hover:bg-white/10">{tr('Handy-Version')}</button></form>
				{/if}
				<form method="POST" action="?/duplicate" use:enhance={keep}><input type="hidden" name="slug" value={p.slug} /><button class="rounded-lg px-3 py-1.5 text-sm hover:bg-white/10">{tr('Duplizieren')}</button></form>
				<button type="button" aria-expanded={formatFor === p.slug} onclick={() => (formatFor = formatFor === p.slug ? '' : p.slug)} class="rounded-lg px-3 py-1.5 text-sm hover:bg-white/10">{tr('Format ändern')}</button>
				{#if !p.start}
					<form
						method="POST"
						action="?/remove"
						use:enhance={({ cancel }) => {
							if (!confirm(tr('Seite „{title}“ wirklich löschen?{p1}', { title: p.title, p1: p.usedBy.length ? `\nSie wird auf ${p.usedBy.join(', ')} angezeigt.` : '' }))) cancel();
							return keep();
						}}
					>
						<input type="hidden" name="slug" value={p.slug} /><button class={BTN_DANGER}>{tr('Löschen')}</button>
					</form>
				{/if}
			</div>
			{#if formatFor === p.slug}
				<form method="POST" action="?/format" use:enhance={() => ({ update }) => { formatFor = ''; return update({ reset: false }); }} class="mt-3 flex flex-wrap items-end gap-3 rounded-2xl bg-white/[.04] p-4">
					<input type="hidden" name="slug" value={p.slug} />
					<label class={LABEL}>
						<span class={LABEL_TEXT}>{tr('Neue Größe')}</span>
						<select name="screen" class={SELECT}>
							{#each data.screens as s (s.id)}<option value={s.id}>{tr(s.label ?? '')}</option>{/each}
						</select>
					</label>
					<label class="flex items-center gap-2 pb-2.5 text-sm">
						<input type="checkbox" name="scale" value="ja" checked class="rounded border-white/30 bg-white/5 text-glow" />
						{tr('Widgets mitskalieren')}
					</label>
					<button class={BTN}>{tr('Format übernehmen')}</button>
				</form>
			{/if}
		</li>
	{/each}
</ul>
