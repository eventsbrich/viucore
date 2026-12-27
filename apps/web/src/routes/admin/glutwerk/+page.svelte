<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Glutwerk: Speicher für Grill-Zeitpläne mit Rezept; der aktive erscheint in allen Glutwerk-Widgets
	import { applyAction, deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import { PANEL, BTN, BTN_PRIMARY, BTN_DANGER, FIELD, SELECT, HINT } from '#lib/admin/ui.ts';
	import { LEER, aufZiel, mitZeit, zielOk, type Glutwerk, type Schritt } from '#lib/glutwerk.ts';

	let { data, form }: PageProps = $props();
	let plan = $state<Glutwerk | null>(null);
	let editEl = $state<HTMLElement | null>(null);
	let busy = $state(false);
	let ungespeichert = $state(false); // Vorschlag der KI, noch nicht im Speicher
	let ziel = $state({ datum: '', zeit: '18:00' });
	// svelte-ignore state_referenced_locally
	let frage = $state({ ...data.ki, wunsch: '', portionen: '', datum: '', zeit: '18:00' });
	let kiOffen = $state(false);
	let kiLaeuft = $state(false);
	let kiDa = $derived(data.kiAufgaben.some((k) => k.da));

	async function kiFragen() {
		kiLaeuft = true;
		try {
			const r = (await post('ki', frage)) as { vorschlag?: Glutwerk } | null;
			if (r?.vorschlag) {
				open(r.vorschlag);
				ungespeichert = true;
				kiOffen = false;
			}
		} finally {
			kiLaeuft = false;
		}
	}
	function umrechnen() {
		if (plan && zielOk(ziel.datum, ziel.zeit)) plan = { ...plan, ...aufZiel($state.snapshot(plan.schritte), ziel.datum, ziel.zeit) };
	}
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
		ungespeichert = false;
		const ende = mitZeit({ ...p, datum: p.datum || '2026-01-01' }).at(-1);
		const d = ende && new Date(ende.t);
		ziel = { datum: p.datum && d ? [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-') : '', zeit: ende?.zeit ?? '18:00' };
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
		<button class={BTN_PRIMARY} aria-expanded={kiOffen} onclick={() => (kiOffen = !kiOffen)}>{tr('KI-Vorschlag')}</button>
		<button class={BTN} disabled={busy} onclick={() => mitPlan('vorlage', '')}>{tr('Vorlage: Brisket, Pulled Pork und Ribs')}</button>
		<button class={BTN} onclick={() => open(LEER)}>{tr('Neuer Plan')}</button>
	{/snippet}
</Head>

{#if form && 'error' in form && form.error}<p role="alert" class="mb-5 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr(String(form.error))}</p>{/if}
{#if form && 'ok' in form && form.ok}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr(String(form.ok))}</p>{/if}

{#if kiOffen}
	<form class="{PANEL} mb-6 grid gap-4 p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-4" onsubmit={(e) => (e.preventDefault(), kiFragen())}>
		<h2 class="text-lg font-semibold sm:col-span-2 lg:col-span-4">{tr('Rezept und Zeitplan vorschlagen lassen')}</h2>
		<label class="grid gap-1 text-sm sm:col-span-2 lg:col-span-4">{tr('Was soll es geben?')}<textarea class="{FIELD} w-full min-w-0" rows="2" bind:value={frage.wunsch} maxlength="600" required placeholder={tr('z. B. 3 kg Pulled Pork und 4 Leitern Spareribs, nicht zu scharf')}></textarea></label>
		<label class="grid gap-1 text-sm">{tr('Servieren am')}<input type="date" class="{FIELD} w-full min-w-0" bind:value={frage.datum} required /></label>
		<label class="grid gap-1 text-sm">{tr('Servieren um')}<input type="time" class="{FIELD} w-full min-w-0" bind:value={frage.zeit} required /></label>
		<label class="grid gap-1 text-sm">{tr('Portionen')}<input class="{FIELD} w-full min-w-0" bind:value={frage.portionen} maxlength="40" placeholder={tr('z. B. 10 Personen')} /></label>
		<label class="grid gap-1 text-sm">{tr('KI-Aufgabe in Home Assistant')}
			<select class="{SELECT} w-full min-w-0" bind:value={frage.entity}>
				<option value="">{tr('Automatisch')}</option>
				{#each data.kiAufgaben as k (k.id)}<option value={k.id}>{k.name}{k.da ? '' : ' – ' + tr('nicht erreichbar')}</option>{/each}
			</select>
		</label>
		<label class="grid gap-1 text-sm sm:col-span-2">{tr('Dein Grill')}<input class="{FIELD} w-full min-w-0" bind:value={frage.grill} maxlength="300" placeholder={tr('z. B. Gasgrill mit großer und kleiner Kammer')} /></label>
		<label class="grid gap-1 text-sm">{tr('Name der Kammer 1')}<input class="{FIELD} w-full min-w-0" bind:value={frage.kammerA} maxlength="30" /></label>
		<label class="grid gap-1 text-sm">{tr('Name der Kammer 2')}<input class="{FIELD} w-full min-w-0" bind:value={frage.kammerB} maxlength="30" /></label>
		<div class="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-4">
			<button class={BTN_PRIMARY} disabled={busy || !kiDa}>{kiLaeuft ? tr('Die KI plant …') : tr('Vorschlag erfragen')}</button>
			<p class={HINT}>{kiDa ? tr('Deine Angaben gehen über Home Assistant an den dort eingerichteten KI-Dienst. Das kann bis zu drei Minuten dauern.') : tr('Keine KI-Aufgabe in Home Assistant erreichbar. Bitte dort die KI-Integration prüfen.')}</p>
		</div>
	</form>
{/if}

<section class="mb-6 grid gap-3" aria-label={tr('Gespeicherte Pläne')}>
	{#each sortiert as p (p.id)}
		<article class="{PANEL} flex flex-wrap items-center gap-4 p-4 sm:p-5">
			<div class="min-w-0 flex-[1_1_18rem]">
				<h2 class="font-semibold">{p.name}{#if p.id === data.aktiv}<span class="ml-2 rounded-full bg-mint/15 px-2.5 py-1 text-xs font-medium text-mint">{tr('Aktiv')}</span>{/if}</h2>
				<p class={HINT}>{p.datum ? tag(p.datum) : tr('Ohne Datum')} · {tr('{n} Schritte', { n: p.schritte.length })}{p.portionen ? ` · ${p.portionen}` : ''}</p>
			</div>
			<div class="flex flex-wrap gap-2">
				{#if p.id === data.aktiv}
					<button class={BTN} disabled={busy} onclick={() => post('aktiv', '')}>{tr('Deaktivieren')}</button>
				{:else}
					<button class={BTN} disabled={busy} onclick={() => post('aktiv', p.id)}>{tr('Aktivieren')}</button>
				{/if}
				<button class={BTN} onclick={() => open(p)}>{tr('Bearbeiten')}</button>
				{#if p.zutaten}<button class={BTN} disabled={busy} onclick={() => post('einkauf', p.id)}>{tr('Auf den Einkaufszettel')}</button>{/if}
				<button class={BTN} disabled={busy} onclick={() => mitPlan('kopie', p.id)}>{tr('Kopieren')}</button>
				<button class={BTN_DANGER} disabled={busy} onclick={() => loeschen(p)}>{tr('Löschen')}</button>
			</div>
		</article>
	{:else}
		<p class="{PANEL} p-6 text-white/80">{tr('Noch kein Plan gespeichert. Starte mit der Vorlage oder einem neuen Plan.')}</p>
	{/each}
	{#if data.aktiv}
		{#if data.sichtbar.length}<p class={HINT}>{tr('Der aktive Plan ist zu sehen auf: {geraete}', { geraete: data.sichtbar.join(', ') })}</p>
		{:else}<p class="rounded-2xl bg-amber-300/15 px-4 py-3 text-sm">{tr('Der aktive Plan ist noch auf keinem Gerät zu sehen. Lege unter „Seiten“ ein Glutwerk-Widget auf eine Seite, die ein Gerät anzeigt.')}</p>{/if}
	{/if}
	{#if data.offen}<p class={HINT}>{tr('Einkaufszettel: {n} offen. Auf dem Handy über das Widget „Einkaufszettel“, in der Android-App auch ohne Verbindung.', { n: data.offen })}</p>{/if}
</section>

{#if plan}
	<div bind:this={editEl} class="grid scroll-mt-6 gap-6">
		{#if ungespeichert}<p class="rounded-2xl bg-glow/15 px-4 py-3">{tr('Vorschlag der KI, noch nicht gespeichert. Bitte Mengen, Zeiten und Kerntemperaturen prüfen.')}</p>{/if}
		<section class="{PANEL} grid gap-4 p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
			<label class="grid gap-1 text-sm">{tr('Name')}<input class="{FIELD} w-full min-w-0" bind:value={plan.name} maxlength="60" placeholder={tr('z. B. Pulled Pork')} /></label>
			<label class="grid gap-1 text-sm">{tr('Datum')}<input type="date" class="{FIELD} w-full min-w-0" bind:value={plan.datum} /></label>
			<label class="grid gap-1 text-sm">{tr('Portionen')}<input class="{FIELD} w-full min-w-0" bind:value={plan.portionen} maxlength="40" placeholder={tr('z. B. 10 Personen')} /></label>
			<label class="grid gap-1 text-sm">{tr('Name der Kammer 1')}<input class="{FIELD} w-full min-w-0" bind:value={plan.kammerA} maxlength="30" /></label>
			<label class="grid gap-1 text-sm">{tr('Name der Kammer 2')}<input class="{FIELD} w-full min-w-0" bind:value={plan.kammerB} maxlength="30" /></label>
		</section>

		<section class="{PANEL} grid gap-4 p-5 sm:p-6 lg:grid-cols-2" aria-labelledby="h-rezept">
			<h2 id="h-rezept" class="text-lg font-semibold lg:col-span-2">{tr('Rezept')}</h2>
			<label class="grid content-start gap-1 text-sm">{tr('Zutaten (eine je Zeile)')}<textarea class="{FIELD} w-full min-w-0" rows="12" bind:value={plan.zutaten} maxlength="4000"></textarea></label>
			<label class="grid content-start gap-1 text-sm">{tr('Zubereitung (ein Absatz je Schritt)')}<textarea class="{FIELD} w-full min-w-0" rows="12" bind:value={plan.zubereitung} maxlength="8000"></textarea></label>
		</section>

		<section class="{PANEL} grid gap-3 p-5 sm:p-6" aria-labelledby="h-schritte">
			<h2 id="h-schritte" class="text-lg font-semibold">{tr('Zeitplan')}</h2>
			<p class={HINT}>{tr('Sollwert: 120, ein Bereich wie 110-120 oder „aus“. Leer lassen, wenn er gleich bleibt. Die Reihenfolge zählt: Eine frühere Uhrzeit als im Schritt davor gilt für den nächsten Tag.')}</p>
			<div class="flex flex-wrap items-end gap-3">
				<label class="grid gap-1 text-sm">{tr('Servieren am')}<input type="date" class="{FIELD} w-full min-w-0" bind:value={ziel.datum} /></label>
				<label class="grid gap-1 text-sm">{tr('Servieren um')}<input type="time" class="{FIELD} w-full min-w-0" bind:value={ziel.zeit} /></label>
				<button class={BTN} disabled={!plan.schritte.length || !zielOk(ziel.datum, ziel.zeit)} onclick={umrechnen}>{tr('Alle Zeiten zurückrechnen')}</button>
			</div>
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
			<button class={BTN} disabled={busy} onclick={() => mitPlan('start', plan)}>{tr('Speichern und aktivieren')}</button>
			<button class={BTN} onclick={() => (plan = null)}>{tr('Schließen')}</button>
		</div>
	</div>
{/if}
