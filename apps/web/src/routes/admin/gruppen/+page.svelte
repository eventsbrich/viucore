<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Schaltergruppen: mehrere Lichter/Schalter in ViuCore zusammenfassen – ein Tipp schaltet alle
	import { applyAction, deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import EntityPicker from '#lib/editor/EntityPicker.svelte';
	import { PANEL, BTN, BTN_PRIMARY, BTN_DANGER, FIELD, HINT } from '#lib/admin/ui.ts';
	import { GRUPPE_DOMAIN, GRUPPE_MITGLIEDER, leereGruppe, type Gruppe } from '#lib/gruppen.ts';

	let { data, form }: PageProps = $props();
	let busy = $state(false);

	async function post(action: string, payload: unknown) {
		busy = true;
		const fd = new FormData();
		fd.set('json', JSON.stringify(payload));
		const res = await fetch('?/' + action, { method: 'POST', body: fd, headers: { 'x-sveltekit-action': 'true' } });
		const result = deserialize(await res.text());
		await applyAction(result);
		await invalidateAll();
		busy = false;
		return result.type === 'success';
	}

	let edit = $state<Gruppe | null>(null);
	let alteId = $state('');
	let editEl = $state<HTMLElement | null>(null);
	function open(g: Gruppe) {
		edit = structuredClone($state.snapshot(g) as Gruppe);
		alteId = g.id;
		queueMicrotask(() => editEl?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
	}
	async function save() {
		if (edit && (await post('save', { gruppe: edit, alteId }))) edit = null;
	}
	function add(id: string) {
		if (edit && id && !edit.mitglieder.includes(id)) edit.mitglieder = [...edit.mitglieder, id];
	}
	const name = (id: string) => data.names[id] ?? id;
	const an = (g: Gruppe) => g.mitglieder.filter((m) => ['on', 'open', 'opening'].includes(data.states[m])).length;
</script>

<Head title={tr('Gruppen')} desc="Mehrere Lichter oder Schalter zu einer Gruppe zusammenfassen – ein Tipp schaltet alle. Die Gruppe gibt es nur in ViuCore, Home Assistant bleibt unverändert.">
	{#snippet actions()}
		<button class={BTN_PRIMARY} onclick={() => open(leereGruppe())}>{tr('Neue Gruppe')}</button>
	{/snippet}
</Head>

{#if form && 'error' in form && form.error}<p role="alert" class="mb-5 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr(form.error ?? '')}</p>{/if}
{#if form && 'ok' in form && form.ok}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr(String(form.ok))}</p>{/if}

<section class="mb-6 grid gap-3" aria-label={tr('Gruppen')}>
	{#each data.gruppen as g (g.id)}
		{@const zustand = data.states[`${GRUPPE_DOMAIN}.${g.id}`]}
		<article class="{PANEL} flex flex-wrap items-center gap-4 p-4 sm:p-5">
			<div class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl {['on', 'open', 'opening'].includes(zustand) ? 'bg-glow/20 text-glow' : 'bg-white/5 text-white/80'}" aria-hidden="true">
				<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" /></svg>
			</div>
			<div class="min-w-0 flex-1">
				<h3 class="font-semibold">{g.name} <code class="ml-1 text-xs font-normal opacity-60">{GRUPPE_DOMAIN}.{g.id}</code></h3>
				<p class="text-sm text-white/80">{g.mitglieder.map(name).join(' · ')}</p>
				<p class={HINT}>
					{g.modus === 'alle' ? tr('gilt als an, wenn alle an sind') : tr('gilt als an, sobald eins an ist')} · {tr('jetzt {an} von {von} an', { an: an(g), von: g.mitglieder.length })}
				</p>
			</div>
			<button class={BTN} onclick={() => open(g)}>{tr('Bearbeiten')}</button>
		</article>
	{:else}
		<div class="{PANEL} grid gap-3 p-6">
			<p class="text-white/80">{tr('Noch keine Gruppen. Beispiel: „Grill komplett“ = Grill-Licht links, rechts und Terrasse – im Schalter-Widget schaltet dann ein Tipp alle drei.')}</p>
			<div><button class={BTN_PRIMARY} onclick={() => open(leereGruppe())}>{tr('Neue Gruppe')}</button></div>
		</div>
	{/each}
</section>

{#if edit}
	<section bind:this={editEl} class="{PANEL} grid scroll-mt-6 gap-5 p-5 sm:p-6" aria-labelledby="h-edit">
		<h2 id="h-edit" class="text-lg font-semibold">{alteId ? tr('Gruppe bearbeiten') : tr('Neue Gruppe')}</h2>
		<label class="grid gap-1 text-sm">{tr('Name')}<input class={FIELD} bind:value={edit.name} placeholder={tr('z. B. Grill komplett')} /></label>

		<fieldset class="grid gap-3">
			<legend class="mb-2 text-sm">{tr('Lichter, Schalter und Rollos')}</legend>
			{#if edit.mitglieder.length}
				<ul class="grid gap-2">
					{#each edit.mitglieder as m (m)}
						<li class="flex min-h-11 items-center gap-3 rounded-xl bg-white/5 px-4 py-2 text-sm">
							<span class="h-2 w-2 shrink-0 rounded-full {['on', 'open'].includes(data.states[m]) ? 'bg-glow' : 'bg-white/30'}" aria-hidden="true"></span>
							<span class="min-w-0 flex-1">{name(m)} <code class="text-xs opacity-60">{m}</code></span>
							<button type="button" class="min-h-11 rounded-lg px-3 text-white/70 hover:bg-white/10" aria-label={tr('{p0} entfernen', { p0: name(m) })} onclick={() => edit && (edit.mitglieder = edit.mitglieder.filter((x) => x !== m))}>✕</button>
						</li>
					{/each}
				</ul>
			{/if}
			<EntityPicker domains={GRUPPE_MITGLIEDER} mehrfach gewaehlt={edit.mitglieder} onpick={add} onweg={(id) => edit && (edit.mitglieder = edit.mitglieder.filter((x) => x !== id))} onmehrere={(ids) => edit && (edit.mitglieder = [...new Set([...edit.mitglieder, ...ids])])} />
			<p class={HINT}>{tr('Erlaubt sind Lichter, Schalter, Lüfter, Rollos und Ein/Aus-Helfer – Schlösser, Garagentore und Tore bewusst nicht. Nur Lichter: Kachel leuchtet in der Lampenfarbe und ist dimmbar. Nur Rollos: auch im Rollo-Widget mit hoch, stopp, runter und Position.')}</p>
		</fieldset>

		<fieldset class="grid gap-2">
			<legend class="mb-1 text-sm">{tr('Die Gruppe gilt als an, …')}</legend>
			<div class="grid grid-cols-2 gap-1 rounded-xl bg-black/20 p-1 text-sm" role="group">
				{#each [['eine', tr('sobald eins an ist')], ['alle', tr('erst, wenn alle an sind')]] as [k, l] (k)}
					<button type="button" class="min-h-11 rounded-lg {edit.modus === k ? 'bg-white/15 font-medium' : 'text-white/70'}" aria-pressed={edit.modus === k} onclick={() => edit && (edit.modus = k as 'eine')}>{l}</button>
				{/each}
			</div>
			<p class={HINT}>{tr('Antippen schaltet immer alle gleich: ist die Gruppe an, gehen alle aus – sonst gehen alle an. Rollos: an = hoch, aus = runter.')}</p>
		</fieldset>

		<div class="flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
			<button class={BTN_PRIMARY} disabled={busy} onclick={save}>{tr('Speichern')}</button>
			<button class={BTN} onclick={() => (edit = null)}>{tr('Abbrechen')}</button>
			{#if alteId}<button class="{BTN_DANGER} ml-auto" disabled={busy} onclick={async () => edit && confirm(tr('„{name}“ löschen? Widgets mit dieser Gruppe zeigen sie dann nicht mehr.', { name: edit.name })) && (await post('del', alteId)) && (edit = null)}>{tr('Löschen')}</button>{/if}
		</div>
	</section>
{/if}
