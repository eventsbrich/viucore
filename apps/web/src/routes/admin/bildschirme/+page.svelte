<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import { PANEL, FIELD, BTN, BTN_PRIMARY, BTN_DANGER, LABEL, LABEL_TEXT, HINT } from '#lib/admin/ui.ts';

	let { data, form }: PageProps = $props();
	let label = $state('');
	let w = $state<number | null>(null);
	let h = $state<number | null>(null);
	const take = (t: { name: string; w: number; h: number }) => {
		label = t.name;
		w = t.w;
		h = t.h;
		document.getElementById('scr-label')?.focus();
	};
	// Vorschau-Rechteck im Seitenverhältnis
	const box = (sw: number, sh: number) => {
		const s = 44 / Math.max(sw, sh);
		return `width:${Math.round(sw * s)}px;height:${Math.round(sh * s)}px`;
	};
</script>

<Head title={tr('Bildschirmgrößen')} desc="Die Bühnengröße einer Seite. ViuCore skaliert sie passend aufs Display – gleiche Seitenverhältnisse sehen am besten aus." />

{#if form?.error}<p role="alert" class="mb-5 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr(form.error ?? '')}</p>{/if}
{#if form && 'ok' in form && form.ok}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr(String(form.ok))}</p>{/if}

{#if data.reported.length}
	<section class="{PANEL} mb-6 p-5" aria-labelledby="h-rep">
		<h2 id="h-rep" class="text-lg font-semibold">{tr('Von deinen Tablets gemeldet')}</h2>
		<ul class="mt-3 grid gap-2">
			{#each data.reported as t (t.name)}
				<li class="flex flex-wrap items-center gap-3">
					<span class="font-medium">{t.name}</span>
					<span class="font-mono text-sm text-muted">{t.w}×{t.h}</span>
					{#if t.known}<span class="text-sm text-mint">{tr('schon vorhanden')}</span>{:else}<button onclick={() => take(t)} class="rounded-lg px-3 py-1.5 text-sm text-glow hover:bg-white/10">{tr('Als Größe übernehmen')}</button>{/if}
				</li>
			{/each}
		</ul>
		<p class="mt-2 {HINT}">{tr('Gemeldet wird die nutzbare Fläche im Browser bzw. in der App (ohne Leisten).')}</p>
	</section>
{/if}

<section class="{PANEL} mb-6 p-5 sm:p-6" aria-labelledby="h-add">
	<h2 id="h-add" class="text-lg font-semibold">{tr('Eigene Größe')}</h2>
	<form method="POST" action="?/add" use:enhance={() => ({ result, update }) => { if (result.type === 'success') { label = ''; w = null; h = null; } return update({ reset: false }); }} class="mt-4 flex flex-wrap items-end gap-3">
		<label class="{LABEL} min-w-52 flex-1">
			<span class={LABEL_TEXT}>{tr('Name')}</span>
			<input id="scr-label" name="label" bind:value={label} required maxlength="40" placeholder={tr('z. B. Lenovo Tab M11 quer')} class={FIELD} />
		</label>
		<label class="{LABEL} w-28">
			<span class={LABEL_TEXT}>{tr('Breite')}</span>
			<input name="w" type="number" bind:value={w} required min="240" max="7680" placeholder="1280" class={FIELD} />
		</label>
		<label class="{LABEL} w-28">
			<span class={LABEL_TEXT}>{tr('Höhe')}</span>
			<input name="h" type="number" bind:value={h} required min="240" max="4320" placeholder="800" class={FIELD} />
		</label>
		<button class="{BTN_PRIMARY} h-[42px]">{tr('Speichern')}</button>
	</form>
	<p class="mt-3 {HINT}">
		{tr('Angaben in CSS-Pixeln: Auflösung geteilt durch Pixeldichte. Beispiele: Fire HD 10 (1920×1200, Faktor 1,5) → 1280×800 · Lenovo Tab M11 (1920×1200, Faktor 1,6) → 1200×750.')}
	</p>
</section>

<ul class="grid gap-2 sm:grid-cols-2">
	{#each data.screens as s (s.id)}
		<li class="{PANEL} flex items-center gap-4 px-5 py-4">
			<span class="grid h-12 w-12 shrink-0 place-items-center" aria-hidden="true"><span class="rounded-[3px] border-2 border-glow/70" style={box(s.w, s.h)}></span></span>
			<div class="min-w-0 flex-1">
				<div class="flex flex-wrap items-center gap-2 font-semibold">
					{tr(s.label ?? '')}
					{#if s.builtin}<span class="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-medium text-muted">{tr('Vorlage')}</span>{/if}
				</div>
				<div class="truncate text-sm text-muted"><span class="font-mono">{s.w}×{s.h}</span>{s.pages.length ? ` · ${s.pages.join(', ')}` : ''}</div>
			</div>
			{#if !s.builtin}
				<form method="POST" action="?/remove" use:enhance={({ cancel }) => { if (!confirm(tr('„{label}“ entfernen? Seiten behalten ihre Größe.', { label: s.label }))) cancel(); }}>
					<input type="hidden" name="id" value={s.id} /><button class={BTN_DANGER}>{tr('Entfernen')}</button>
				</form>
			{/if}
		</li>
	{/each}
</ul>
