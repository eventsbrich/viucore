<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Glutwerk: Speicher für Grill-Zeitpläne mit Rezept; der aktive erscheint in allen Glutwerk-Widgets
	import { applyAction, deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import { PANEL, BTN, BTN_PRIMARY, BTN_DANGER, FIELD, SELECT, HINT } from '#lib/admin/ui.ts';
	import { LEER, mitZeit, type Glutwerk, type Schritt } from '#lib/glutwerk.ts';

	let { data, form }: PageProps = $props();
	let plan = $state<Glutwerk | null>(null);
	let editEl = $state<HTMLElement | null>(null);
	let busy = $state(false);
	let tage = $derived(plan ? mitZeit({ ...plan, datum: plan.datum || '2026-01-01' }).map((s) => s.tag) : []);
	let sortiert = $derived([...data.plaene].sort((a, b) => Number(b.id === data.aktiv) - Number(a.id === data.aktiv) || a.name.localeCompare(b.name)));

	async function post(action: string, payload: unknown): Promise<{ id?: string } | null> {
		busy = true;
		const fd = new FormData();
		fd.set('json', JSON.stringify(payload));
		const res = await fetch('?/' + action, { method: 'POST', body: fd, headers: { 'x-sveltekit-action': 'true' } });
		const result = deserialize(await res.text());
		await applyAction(result);
		await invalidateAll();
		busy = false;
		return result.type === 'success' ? ((result.data ?? {}) as { id?: string }) : null;
	}
	function open(p: Glutwerk) {
		plan = structuredClone(p);
		queueMicrotask(() => editEl?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
	}
	/** Aktion, die einen Plan anlegt oder speichert – danach diesen Plan geöffnet lassen */
	async function mitPlan(action: string, payload: unknown) {
		const r = await post(action, payload);
		const p = r && data.plaene.find((x) => x.id === r.id);
		if (p) open(p);
	}
	async function loeschen(p: Glutwerk) {
		if (!confirm(tr('„{name}“ endgültig löschen?', { name: p.name }))) return;
		if ((await post('del', p.id)) && plan?.id === p.id) plan = null;
	}
	const neu = (i: number) => {
		if (!plan) return;
		const v: Schritt | undefined = plan.schritte[i - 1];
		plan.schritte.splice(i, 0, { zeit: v?.zeit ?? '12:00', ort: v?.ort ?? 'a', wo: v?.wo ?? '', soll: '', text: '' });
	};
	const tag = (d: string) => new Date(d + 'T12:00').toLocaleDateString(gebiet(), { day: 'numeric', month: 'long', year: 'numeric' });
</script>

<Head title={tr('Glutwerk')} desc="Speicher für lange Grilltage: jeder Plan mit Rezept, Uhrzeiten und Solltemperaturen für zwei Kammern. Der aktive Plan erscheint in den Glutwerk-Widgets.">
	{#snippet actions()}
		<button class={BTN} disabled={busy} onclick={() => mitPlan('vorlage', '')}>{tr('Vorlage: Brisket, Pulled Pork und Ribs')}</button>
		<button class={BTN_PRIMARY} onclick={() => open(LEER)}>{tr('Neuer Plan')}</button>
	{/snippet}
</Head>

{#if form && 'error' in form && form.error}<p role="alert" class="mb-5 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr(String(form.error))}</p>{/if}
{#if form && 'ok' in form && form.ok}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr(String(form.ok))}</p>{/if}

<section class="mb-6 grid gap-3" aria-label={tr('Gespeicherte Pläne')}>
	{#each sortiert as p (p.id)}
		<article class="{PANEL} flex flex-wrap items-center gap-4 p-4 sm:p-5">
			<div class="min-w-0 flex-1">
				<h2 class="font-semibold">{p.name}{#if p.id === data.aktiv}<span class="ml-2 rounded-full bg-mint/15 px-2.5 py-1 text-xs font-medium text-mint">{tr('Auf den Tablets')}</span>{/if}</h2>
				<p class={HINT}>{p.datum ? tag(p.datum) : tr('Ohne Datum')} · {tr('{n} Schritte', { n: p.schritte.length })}{p.portionen ? ` · ${p.portionen}` : ''}</p>
			</div>
			<div class="flex flex-wrap gap-2">
				{#if p.id === data.aktiv}
					<button class={BTN} disabled={busy} onclick={() => post('aktiv', '')}>{tr('Von den Tablets nehmen')}</button>
				{:else}
					<button class={BTN} disabled={busy} onclick={() => post('aktiv', p.id)}>{tr('Auf die Tablets')}</button>
				{/if}
				<button class={BTN} onclick={() => open(p)}>{tr('Bearbeiten')}</button>
				<button class={BTN} disabled={busy} onclick={() => mitPlan('kopie', p.id)}>{tr('Kopieren')}</button>
				<button class={BTN_DANGER} disabled={busy} onclick={() => loeschen(p)}>{tr('Löschen')}</button>
			</div>
		</article>
	{:else}
		<p class="{PANEL} p-6 text-white/80">{tr('Noch kein Plan gespeichert. Starte mit der Vorlage oder einem neuen Plan.')}</p>
	{/each}
</section>

{#if plan}
	<div bind:this={editEl} class="grid scroll-mt-6 gap-6">
		<section class="{PANEL} grid gap-4 p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
			<label class="grid gap-1 text-sm">{tr('Name')}<input class={FIELD} bind:value={plan.name} maxlength="60" placeholder={tr('z. B. Pulled Pork')} /></label>
			<label class="grid gap-1 text-sm">{tr('Datum')}<input type="date" class={FIELD} bind:value={plan.datum} /></label>
			<label class="grid gap-1 text-sm">{tr('Portionen')}<input class={FIELD} bind:value={plan.portionen} maxlength="40" placeholder={tr('z. B. 10 Personen')} /></label>
			<label class="grid gap-1 text-sm">{tr('Name der Kammer 1')}<input class={FIELD} bind:value={plan.kammerA} maxlength="30" /></label>
			<label class="grid gap-1 text-sm">{tr('Name der Kammer 2')}<input class={FIELD} bind:value={plan.kammerB} maxlength="30" /></label>
		</section>

		<section class="{PANEL} grid gap-4 p-5 sm:p-6 lg:grid-cols-2" aria-labelledby="h-rezept">
			<h2 id="h-rezept" class="text-lg font-semibold lg:col-span-2">{tr('Rezept')}</h2>
			<label class="grid content-start gap-1 text-sm">{tr('Zutaten (eine je Zeile)')}<textarea class={FIELD} rows="12" bind:value={plan.zutaten} maxlength="4000"></textarea></label>
			<label class="grid content-start gap-1 text-sm">{tr('Zubereitung (ein Absatz je Schritt)')}<textarea class={FIELD} rows="12" bind:value={plan.zubereitung} maxlength="8000"></textarea></label>
		</section>

		<section class="{PANEL} grid gap-3 p-5 sm:p-6" aria-labelledby="h-schritte">
			<h2 id="h-schritte" class="text-lg font-semibold">{tr('Zeitplan')}</h2>
			<p class={HINT}>{tr('Sollwert: 120, ein Bereich wie 110-120 oder „aus“. Leer lassen, wenn er gleich bleibt. Die Reihenfolge zählt: Eine frühere Uhrzeit als im Schritt davor gilt für den nächsten Tag.')}</p>
			{#each plan.schritte as s, i (s)}
				<div class="grid gap-2 border-t border-[var(--vc-line)] pt-3 lg:grid-cols-[7.5rem_11rem_8rem_minmax(0,1fr)_auto] lg:items-center">
					<div>
						<input type="time" class="{FIELD} w-full" bind:value={s.zeit} aria-label={tr('Uhrzeit')} />
						{#if tage[i]}<span class="text-xs text-glow">{tr('+{n} Tag', { n: tage[i] })}</span>{/if}
					</div>
					<select class={SELECT} bind:value={s.ort} aria-label={tr('Ort')}>
						<option value="a">{plan.kammerA}</option>
						<option value="b">{plan.kammerB}</option>
						<option value="">{tr('Anderer Ort')}</option>
					</select>
					{#if s.ort}
						<input class="{FIELD} min-w-0" bind:value={s.soll} placeholder="°C" aria-label={tr('Sollwert')} maxlength="12" />
					{:else}
						<input class="{FIELD} min-w-0" bind:value={s.wo} placeholder={tr('z. B. Backofen')} aria-label={tr('Name des Ortes')} maxlength="40" />
					{/if}
					<input class="{FIELD} min-w-0" bind:value={s.text} placeholder={tr('Was ist zu tun?')} aria-label={tr('Was ist zu tun?')} maxlength="160" />
					<div class="flex gap-1">
						<button class={BTN} title={tr('Schritt darunter einfügen')} aria-label={tr('Schritt darunter einfügen')} onclick={() => neu(i + 1)}>+</button>
						<button class={BTN_DANGER} onclick={() => plan?.schritte.splice(i, 1)}>{tr('Löschen')}</button>
					</div>
				</div>
			{/each}
			<div><button class={BTN} onclick={() => neu(plan?.schritte.length ?? 0)}>{tr('Schritt hinzufügen')}</button></div>
		</section>
		<div class="flex flex-wrap gap-2">
			<button class={BTN_PRIMARY} disabled={busy} onclick={() => mitPlan('save', plan)}>{tr('Speichern')}</button>
			<button class={BTN} onclick={() => (plan = null)}>{tr('Schließen')}</button>
		</div>
	</div>
{/if}
