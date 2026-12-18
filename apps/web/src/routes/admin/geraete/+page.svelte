<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Geräte-Wächter: Waschmaschine, Trockner, Spülmaschine … an einer Mess-Steckdose – läuft / fertig, Restzeit aus früheren Läufen
	import { applyAction, deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import EntityPicker from '#lib/editor/EntityPicker.svelte';
	import RegelnBereich from './RegelnBereich.svelte';
	import { PANEL, BTN, BTN_PRIMARY, BTN_DANGER, FIELD, SELECT, HINT } from '#lib/admin/ui.ts';
	import { TYPEN, blankGeraet, dauerText, typInfo, uhrzeit, type Geraet, type GeraetTyp, type Meldung } from '#lib/geraete.ts';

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
	// Zustand alle 15 s auffrischen (während nichts bearbeitet wird)
	onMount(() => {
		const id = setInterval(() => !edit && !busy && invalidateAll(), 15_000);
		return () => clearInterval(id);
	});

	let edit = $state<Geraet | null>(null);
	let editEl = $state<HTMLElement | null>(null);
	function open(g: Geraet) {
		edit = JSON.parse(JSON.stringify(g)) as Geraet;
		queueMicrotask(() => editEl?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
	}
	function neu(typ: GeraetTyp) {
		open(blankGeraet(typ));
	}
	async function save() {
		if (edit && (await post('save', edit))) edit = null;
	}
	const toggleTablet = (id: string) => {
		if (!edit) return;
		edit.tablets = edit.tablets.includes(id) ? edit.tablets.filter((x) => x !== id) : [...edit.tablets, id];
	};
	const MELDUNG: [Meldung, string][] = [['aus', tr('Keine')], ['hinweis', tr('Hinweis am Rand')], ['popup', tr('Großes Popup')]];
	const de = (n: number, d = 0) => n.toLocaleString('de-DE', { maximumFractionDigits: d });
	const datum = (ms: number) => new Date(ms).toLocaleString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
	const pfad = (k: number[], w = 120, h = 28) => {
		if (!k.length) return '';
		const m = Math.max(10, ...k);
		return k.map((v, i) => `${i ? 'L' : 'M'}${((i / Math.max(1, k.length - 1)) * w).toFixed(1)},${(h - (v / m) * (h - 2) - 1).toFixed(1)}`).join('');
	};
	const SICHER = { lernt: tr('lernt noch'), mittel: tr('mittel'), gut: tr('gut') };
</script>

<Head title={tr('Wächter & Regeln')} desc="Oben: Waschmaschine & Co. an einer Mess-Steckdose – ViuCore erkennt am Stromverbrauch, wann sie läuft und fertig ist, und schätzt die Restzeit. Unten: Regeln – wenn Tür, Schalter, Bewegungsmelder oder ein Wert sich ändert, wird geschaltet.">
	{#snippet actions()}
		<button class={BTN_PRIMARY} onclick={() => neu('waschmaschine')}>{tr('Neues Gerät')}</button>
	{/snippet}
</Head>

{#if form && 'error' in form && form.error}<p role="alert" class="mb-5 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr(form.error ?? '')}</p>{/if}
{#if form && 'ok' in form && form.ok}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr(String(form.ok))}</p>{/if}

<section class="mb-6 grid gap-4" aria-label={tr('Geräte')}>
	{#each data.geraete as { g, live, laeufe, ha: ents } (g.id)}
		{@const p = live.prognose}
		<article class="{PANEL} grid gap-4 p-4 sm:p-5 {g.enabled ? '' : 'opacity-60'}">
			<div class="flex flex-wrap items-center gap-4">
				<div class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl {live.phase === 'laeuft' ? 'bg-glow/20 text-glow' : live.phase === 'fertig' ? 'bg-mint/15 text-mint' : 'bg-white/5 text-white/70'}" aria-hidden="true">
					<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d={typInfo(g.typ).icon} /></svg>
				</div>
				<div class="min-w-0 flex-1">
					<h3 class="font-semibold">{g.name}</h3>
					<p class="text-sm text-white/80">
						{#if live.phase === 'laeuft'}
							{tr('Läuft seit')} {dauerText(live.laufzeit)}{#if p} {tr('· noch ca.')} <strong>{dauerText(p.rest)}</strong> {tr('(fertig gegen')} {uhrzeit(p.endeUm)} {tr('Uhr, Sicherheit')} {SICHER[p.sicherheit]}){/if}
						{:else if live.phase === 'fertig'}
							{tr('Fertig seit')} {uhrzeit(live.ende)} {tr('Uhr · lief')} {dauerText(live.laufzeit)}
						{:else}
							{tr('Aus')}
						{/if}
						{tr('· jetzt')} {live.watt == null ? '–' : de(live.watt, 1) + ' W'}
					</p>
					<p class={HINT}>
						{data.names[g.sensor] ?? g.sensor} {tr('· läuft ab')} {de(g.startW, 1)} W ({de(g.startMin, 1)} {tr('min) · fertig unter')} {de(g.endeW, 1)} W ({de(g.endeMin, 1)} {tr('min) ·')} {live.laeufe} {live.laeufe === 1 ? tr('Lauf') : tr('Läufe')} {tr('gelernt')}
					</p>
				</div>
				<div class="flex gap-2">
					<button class={BTN} title={tr('Neues Gerät mit denselben Einstellungen anlegen')} onclick={() => open({ ...g, id: '', name: g.name + tr(' (Kopie)'), tablets: [...g.tablets] })}>{tr('Kopieren')}</button>
					<button class={BTN} onclick={() => open(g)}>{tr('Bearbeiten')}</button>
				</div>
			</div>
			{#if live.kurve.length > 1}
				<svg viewBox="0 0 120 28" preserveAspectRatio="none" class="h-12 w-full text-glow" aria-label={tr('Leistung des laufenden Laufs')}><path d={pfad(live.kurve)} fill="none" stroke="currentColor" stroke-width="1.2" vector-effect="non-scaling-stroke" /></svg>
			{/if}
			{#if laeufe.length}
				<details class="rounded-xl bg-white/[.03] px-3 py-2">
					<summary class="min-h-9 cursor-pointer py-1 text-sm">{tr('Letzte Läufe (')}{live.laeufe})</summary>
					<ul class="mt-2 grid gap-1">
						{#each laeufe as l (l.id)}
							<li class="flex flex-wrap items-center gap-3 text-sm">
								<span class="w-36 tabular-nums">{datum(l.start)}</span>
								<span class="w-20 tabular-nums">{dauerText(l.dauer / 60)}</span>
								<span class="w-20 tabular-nums">{de(l.kwh, 2)} kWh</span>
								<svg viewBox="0 0 120 28" preserveAspectRatio="none" class="h-6 min-w-24 flex-1 text-white/60" aria-hidden="true"><path d={pfad(l.kurve)} fill="none" stroke="currentColor" stroke-width="1" vector-effect="non-scaling-stroke" /></svg>
								<button class={BTN_DANGER} disabled={busy} title={tr('Fehlmessung? Dann zählt er nicht mehr für die Restzeit')} onclick={() => confirm(tr('Diesen Lauf löschen?')) && post('delLauf', l.id)}>{tr('Löschen')}</button>
							</li>
						{/each}
					</ul>
				</details>
			{/if}
			{#if g.haSensoren}<p class={HINT}>{tr('In Home Assistant:')} <code>{ents.status}</code>, <code>{ents.rest}</code></p>{/if}
		</article>
	{:else}
		<div class="{PANEL} grid gap-4 p-6">
			<p class="text-white/80">{tr('Noch kein Gerät. Was hängt an einer Mess-Steckdose?')}</p>
			<div class="grid gap-2 sm:grid-cols-3">
				{#each TYPEN as t (t.value)}
					<button class="flex min-h-11 items-center gap-3 rounded-2xl bg-white/5 px-4 py-3 text-left hover:bg-white/10" onclick={() => neu(t.value)}>
						<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={t.icon} /></svg>
						<span class="font-medium">{tr(t.label ?? '')}</span>
					</button>
				{/each}
			</div>
		</div>
	{/each}
</section>

{#if edit}
	<section bind:this={editEl} class="{PANEL} grid scroll-mt-6 gap-5 p-5 sm:p-6" aria-labelledby="h-edit">
		<h2 id="h-edit" class="text-lg font-semibold">{edit.id ? tr('Gerät bearbeiten') : tr('Neues Gerät')}</h2>
		<div class="grid gap-3 sm:grid-cols-2">
			<label class="grid gap-1 text-sm">{tr('Name')}<input class={FIELD} bind:value={edit.name} placeholder={tr('z. B. Waschmaschine')} /></label>
			<label class="grid gap-1 text-sm">{tr('Art')}<select class={SELECT} bind:value={edit.typ}>{#each TYPEN as t (t.value)}<option value={t.value}>{tr(t.label ?? '')}</option>{/each}</select></label>
		</div>
		<div class="grid gap-1 text-sm">
			{tr('Leistung der Steckdose (Watt)')}
			<EntityPicker value={edit.sensor} domains={['sensor']} onpick={(id) => edit && (edit.sensor = id)} />
			<span class={HINT}>{tr('Beim Shelly Plug S heißt er meist „… Leistung“ oder „… Power“.')}</span>
		</div>

		<fieldset class="grid gap-3">
			<legend class="mb-1 text-sm">{tr('Erkennung')}</legend>
			<div class="grid gap-3 sm:grid-cols-2">
				<div class="grid gap-1 text-sm">
					{tr('Läuft, wenn über')}
					<div class="flex items-center gap-2"><input class="{FIELD} w-24" type="number" step="0.5" min="0.5" bind:value={edit.startW} aria-label={tr('Start-Schwelle in Watt')} /> {tr('W für')} <input class="{FIELD} w-20" type="number" step="0.5" min="0.1" bind:value={edit.startMin} aria-label={tr('Minuten')} /> min</div>
				</div>
				<div class="grid gap-1 text-sm">
					{tr('Fertig, wenn unter')}
					<div class="flex items-center gap-2"><input class="{FIELD} w-24" type="number" step="0.5" min="0" bind:value={edit.endeW} aria-label={tr('Ende-Schwelle in Watt')} /> {tr('W für')} <input class="{FIELD} w-20" type="number" step="0.5" min="0.1" bind:value={edit.endeMin} aria-label={tr('Minuten')} /> min</div>
				</div>
			</div>
			<p class={HINT}>{tr('Waschmaschinen machen Pausen (Einweichen, Abpumpen) – „fertig“ deshalb erst nach einigen Minuten Ruhe. Spülmaschinen trocknen am Ende oft lange ohne Strom: dort 10–20 min wählen.')}</p>
			<label class="grid gap-1 text-sm sm:max-w-xs">{tr('„Fertig“ anzeigen für')}
				<select class={SELECT} bind:value={edit.fertigMin}>
					{#each [[15, tr('15 Minuten')], [30, tr('30 Minuten')], [60, tr('1 Stunde')], [120, tr('2 Stunden')], [240, tr('4 Stunden')]] as [v, l] (v)}<option value={v}>{l}</option>{/each}
				</select>
			</label>
		</fieldset>

		<fieldset class="grid gap-3">
			<legend class="mb-1 text-sm">{tr('Meldungen auf den Tablets')}</legend>
			<div class="grid gap-3 sm:grid-cols-2">
				<label class="grid gap-1 text-sm">{tr('Beim Start (mit Restzeit)')}<select class={SELECT} bind:value={edit.meldungStart}>{#each MELDUNG as [v, l] (v)}<option value={v}>{l}</option>{/each}</select></label>
				<label class="grid gap-1 text-sm">{tr('Wenn fertig')}<select class={SELECT} bind:value={edit.meldungEnde}>{#each MELDUNG as [v, l] (v)}<option value={v}>{l}</option>{/each}</select></label>
			</div>
			<label class="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" bind:checked={edit.ton} /> {tr('Ton, wenn fertig')}</label>
			<div class="flex flex-wrap gap-2">
				<button type="button" class="min-h-11 rounded-xl px-4 text-sm {edit.tablets.length === 0 ? 'bg-glow text-night' : 'bg-white/10'}" aria-pressed={edit.tablets.length === 0} onclick={() => edit && (edit.tablets = [])}>{tr('Alle Tablets')}</button>
				{#each data.tablets as t (t.id)}
					<button type="button" class="inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm {edit.tablets.includes(t.id) ? 'bg-glow text-night' : 'bg-white/10'}" aria-pressed={edit.tablets.includes(t.id)} onclick={() => toggleTablet(t.id)}><span class="h-2 w-2 rounded-full {t.online ? 'bg-mint' : 'bg-white/30'}"></span>{t.name}</button>
				{/each}
			</div>
			<p class={HINT}>{tr('Dauerhaft sichtbar wird der Stand mit dem Widget „Gerätestatus“ (Fortschritt, Restzeit, Leistung).')}</p>
		</fieldset>

		<label class="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" bind:checked={edit.haSensoren} /> {tr('Status und Restzeit als Sensoren in Home Assistant anlegen (für eigene Automationen)')}</label>
		<label class="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" bind:checked={edit.enabled} /> {tr('Gerät überwachen')}</label>

		<div class="flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
			<button class={BTN_PRIMARY} disabled={busy} onclick={save}>{tr('Speichern')}</button>
			<button class={BTN} onclick={() => (edit = null)}>{tr('Abbrechen')}</button>
			{#if edit.id}<button class="{BTN_DANGER} ml-auto" disabled={busy} onclick={async () => edit && confirm(tr('„{name}“ und alle gelernten Läufe löschen?', { name: edit.name })) && (await post('del', edit.id)) && (edit = null)}>{tr('Löschen')}</button>{/if}
		</div>
	</section>
{/if}

<RegelnBereich regeln={data.regeln} names={data.names} klassen={data.klassen} laeufe={data.regelLaeufe} {post} {busy} />
