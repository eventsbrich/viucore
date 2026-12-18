<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Szenen: jedes Gerät auf seinen eigenen Wert – ein Tipp stellt alles ein, ein zweiter stellt den Zustand von vorher wieder her
	import { applyAction, deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import EntityPicker from '#lib/editor/EntityPicker.svelte';
	import { PANEL, BTN, BTN_PRIMARY, BTN_DANGER, FIELD, SELECT, HINT } from '#lib/admin/ui.ts';
	import { SZENE_DOMAIN, SZENE_MITGLIEDER, leereSzene, schrittText, type Schritt, type Szene } from '#lib/szenen.ts';

	type Meta = PageProps['data']['meta'][string];
	let { data, form }: PageProps = $props();
	let busy = $state(false);
	// Geräteinfos: vom Server geladen plus frisch erfasste
	let extra = $state<Record<string, Meta>>({});
	let meta = $derived<Record<string, Meta>>({ ...data.meta, ...extra });

	async function post(action: string, payload: unknown, neuLaden = true) {
		busy = true;
		const fd = new FormData();
		fd.set('json', JSON.stringify(payload));
		const res = await fetch('?/' + action, { method: 'POST', body: fd, headers: { 'x-sveltekit-action': 'true' } });
		const result = deserialize(await res.text());
		if (neuLaden) {
			await applyAction(result);
			await invalidateAll();
		}
		busy = false;
		return result;
	}

	let edit = $state<Szene | null>(null);
	let alteId = $state('');
	let editEl = $state<HTMLElement | null>(null);
	function open(s: Szene) {
		edit = structuredClone($state.snapshot(s) as Szene);
		alteId = s.id;
		queueMicrotask(() => editEl?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
	}
	async function save() {
		if (edit && (await post('save', { szene: edit, alteId })).type === 'success') edit = null;
	}
	/** Jetzigen Zustand holen – für neue Geräte oder „alles übernehmen“ */
	async function erfasse(ids: string[], ersetzen: boolean) {
		const r = await post('erfassen', ids, false);
		if (r.type !== 'success' || !edit) return;
		const d = r.data as { schritte: Schritt[]; meta: Record<string, Meta> };
		extra = { ...extra, ...d.meta };
		if (ersetzen) edit.schritte = edit.schritte.map((x) => d.schritte.find((y) => y.entity === x.entity) ?? x);
		else edit.schritte = [...edit.schritte, ...d.schritte.filter((y) => !edit!.schritte.some((x) => x.entity === y.entity))];
	}
	function add(id: string) {
		if (edit && id && !edit.schritte.some((x) => x.entity === id)) void erfasse([id], false);
	}
	const dom = (id: string) => id.split('.')[0];
	const optionenVon = (x: Schritt) => (meta[x.entity]?.optionen.length ? meta[x.entity].optionen : x.option ? [x.option] : []);
	const name = (id: string) => meta[id]?.name ?? id;
	const hex = (c?: [number, number, number] | null) => '#' + (c ?? [255, 200, 120]).map((n) => n.toString(16).padStart(2, '0')).join('');
	const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
	const farbart = (x: Schritt) => (x.farbe ? 'farbe' : x.kelvin ? 'weiss' : '');
	function setFarbart(x: Schritt, a: string) {
		x.farbe = a === 'farbe' ? (x.farbe ?? [255, 160, 60]) : null;
		x.kelvin = a === 'weiss' ? (x.kelvin ?? 2700) : null;
	}
</script>

<Head title={tr('Szenen')} desc="Jedes Gerät auf seinen eigenen Wert – Licht 30 % warmweiß, Lüfter Stufe 3, Rollo halb. Ein Tipp stellt alles ein, ein zweiter stellt auf Wunsch den Zustand von vorher wieder her.">
	{#snippet actions()}
		<button class={BTN_PRIMARY} onclick={() => open(leereSzene())}>{tr('Neue Szene')}</button>
	{/snippet}
</Head>

{#if form && 'error' in form && form.error}<p role="alert" class="mb-5 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr(form.error ?? '')}</p>{/if}
{#if form && 'ok' in form && form.ok}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr(String(form.ok))}</p>{/if}

<section class="mb-6 grid gap-3" aria-label={tr('Szenen')}>
	{#each data.szenen as s (s.id)}
		{@const an = data.aktiv[s.id]}
		<article class="{PANEL} flex flex-wrap items-center gap-4 p-4 sm:p-5">
			<div class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl {an ? 'bg-glow/20 text-glow' : 'bg-white/5 text-white/80'}" aria-hidden="true">
				<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.4 5.2 5.6.6-4.2 3.8 1.2 5.6L12 15.4 7 18.2l1.2-5.6L4 8.8l5.6-.6z" /></svg>
			</div>
			<div class="min-w-0 flex-1">
				<h3 class="font-semibold">{s.name} <code class="ml-1 text-xs font-normal opacity-60">{SZENE_DOMAIN}.{s.id}</code>{#if an}<span class="ml-2 rounded-full bg-glow/20 px-2 py-0.5 text-xs text-glow">{tr('aktiv')}</span>{/if}</h3>
				<p class="text-sm text-white/80">{s.schritte.map((x) => `${name(x.entity)}: ${tr(schrittText(x))}`).join(' · ')}</p>
				<p class={HINT}>{s.zurueck ? tr('zweiter Tipp stellt den Zustand von vorher wieder her') : tr('ohne Zurück – jeder Tipp stellt die Szene ein')}</p>
			</div>
			<div class="flex flex-wrap gap-2">
				{#if an && s.zurueck}<button class={BTN} disabled={busy} onclick={() => post('schalten', { id: s.id, an: false })}>{tr('Zurücknehmen')}</button>
				{:else}<button class={BTN} disabled={busy} title={tr('Schaltet die Geräte jetzt')} onclick={() => post('schalten', { id: s.id, an: true })}>{tr('Auslösen')}</button>{/if}
				<button class={BTN} onclick={() => open(s)}>{tr('Bearbeiten')}</button>
			</div>
		</article>
	{:else}
		<div class="{PANEL} grid gap-3 p-6">
			<p class="text-white/80">{tr('Noch keine Szenen. Beispiel: „Grillabend“ – Grill-Licht 100 % warmweiß, Terrasse 30 %, Dunstabzug Stufe 3. Tipp: alles am Tablet so einstellen, Geräte hinzufügen – die jetzigen Werte werden übernommen.')}</p>
			<div><button class={BTN_PRIMARY} onclick={() => open(leereSzene())}>{tr('Neue Szene')}</button></div>
		</div>
	{/each}
</section>

{#if edit}
	<section bind:this={editEl} class="{PANEL} grid scroll-mt-6 gap-5 p-5 sm:p-6" aria-labelledby="h-edit">
		<h2 id="h-edit" class="text-lg font-semibold">{alteId ? tr('Szene bearbeiten') : tr('Neue Szene')}</h2>
		<label class="grid gap-1 text-sm">{tr('Name')}<input class={FIELD} bind:value={edit.name} placeholder={tr('z. B. Grillabend')} /></label>

		<fieldset class="grid gap-3">
			<legend class="mb-2 text-sm">{tr('Geräte und ihre Werte')}</legend>
			{#each edit.schritte as x, i (x.entity)}
				{@const d = dom(x.entity)}
				{@const m = meta[x.entity]}
				<div class="grid gap-3 rounded-2xl bg-white/5 p-4">
					<div class="flex flex-wrap items-center gap-3">
						<span class="min-w-0 flex-1 text-sm font-medium">{name(x.entity)} <code class="text-xs font-normal opacity-60">{x.entity}</code></span>
						{#if d !== 'select' && d !== 'input_select' && d !== 'cover'}
							<div class="grid grid-cols-2 gap-1 rounded-xl bg-black/20 p-1 text-sm" role="group" aria-label={tr('Zustand')}>
								{#each [[true, tr('an')], [false, tr('aus')]] as [v, l] (String(v))}
									<button type="button" class="min-h-11 rounded-lg px-4 {x.an === v ? 'bg-white/15 font-medium' : 'text-white/70'}" aria-pressed={x.an === v} onclick={() => (x.an = v as boolean)}>{l}</button>
								{/each}
							</div>
						{/if}
						<button type="button" class="min-h-11 rounded-lg px-3 text-white/70 hover:bg-white/10" aria-label={tr('{p0} entfernen', { p0: name(x.entity) })} onclick={() => edit && (edit.schritte = edit.schritte.filter((_, j) => j !== i))}>✕</button>
					</div>
					{#if d === 'light' && x.an}
						{#if m?.dimmbar !== false}
							<label class="grid gap-1 text-sm">{tr('Helligkeit')} {x.hell ?? 100} %<input type="range" min="1" max="100" value={x.hell ?? 100} oninput={(e) => (x.hell = Number(e.currentTarget.value))} /></label>
						{/if}
						{#if m?.farbig || m?.weiss}
							<div class="flex flex-wrap items-center gap-3 text-sm">
								<select class={SELECT} value={farbart(x)} onchange={(e) => setFarbart(x, e.currentTarget.value)} aria-label={tr('Lichtfarbe')}>
									<option value="">{tr('Farbe nicht ändern')}</option>
									{#if m?.weiss}<option value="weiss">{tr('Weißton')}</option>{/if}
									{#if m?.farbig}<option value="farbe">{tr('Farbe')}</option>{/if}
								</select>
								{#if x.farbe}<input type="color" class="h-11 w-16 rounded-lg bg-transparent" value={hex(x.farbe)} oninput={(e) => (x.farbe = rgb(e.currentTarget.value))} aria-label={tr('Farbe')} />{/if}
								{#if x.kelvin}<label class="flex flex-1 items-center gap-3">{x.kelvin} K<input type="range" class="flex-1" min="2000" max="6500" step="100" value={x.kelvin} oninput={(e) => (x.kelvin = Number(e.currentTarget.value))} aria-label={tr('Weißton')} /></label>{/if}
							</div>
						{/if}
					{:else if d === 'fan' && x.an}
						<label class="grid gap-1 text-sm">{tr('Stufe')} {x.prozent ?? 100} %<input type="range" min="1" max="100" value={x.prozent ?? 100} oninput={(e) => (x.prozent = Number(e.currentTarget.value))} /></label>
					{:else if d === 'select' || d === 'input_select'}
						<select class={SELECT} bind:value={x.option} aria-label={tr('Auswahl')}>
							{#each optionenVon(x) as o (o)}<option value={o}>{o}</option>{/each}
						</select>
					{:else if d === 'cover'}
						<label class="grid gap-1 text-sm">{m?.position === false ? tr('Offen oder zu') : tr('Position')} {x.position ?? 0} %<input type="range" min="0" max="100" step={m?.position === false ? 100 : 5} value={x.position ?? 0} oninput={(e) => ((x.position = Number(e.currentTarget.value)), (x.an = x.position > 0))} /></label>
					{/if}
				</div>
			{/each}
			<EntityPicker domains={SZENE_MITGLIEDER} mehrfach gewaehlt={edit.schritte.map((x) => x.entity)} onpick={add} onweg={(id) => edit && (edit.schritte = edit.schritte.filter((x) => x.entity !== id))} onmehrere={(ids) => edit && erfasse(ids.filter((id) => !edit!.schritte.some((x) => x.entity === id)), false)} />
			<div class="flex flex-wrap items-center gap-3">
				{#if edit.schritte.length}<button type="button" class={BTN} disabled={busy} onclick={() => edit && erfasse(edit.schritte.map((x) => x.entity), true)}>{tr('Alle Werte von jetzt übernehmen')}</button>{/if}
				<p class="{HINT} flex-1">{tr('Neue Geräte kommen mit ihrem jetzigen Zustand dazu. Am einfachsten: alles am Tablet einstellen und dann übernehmen. Garagentore, Tore, Türen und Schlösser sind ausgeschlossen.')}</p>
			</div>
		</fieldset>

		<label class="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" bind:checked={edit.zurueck} /> {tr('Zurück: zweiter Tipp stellt den Zustand von vorher wieder her')}</label>
		<p class="{HINT} -mt-3">{tr('Wird ein Gerät der Szene später von Hand umgeschaltet, gilt die Szene als beendet – dann stellt der nächste Tipp sie neu ein.')}</p>

		<div class="flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
			<button class={BTN_PRIMARY} disabled={busy} onclick={save}>{tr('Speichern')}</button>
			<button class={BTN} onclick={() => (edit = null)}>{tr('Abbrechen')}</button>
			{#if alteId}<button class="{BTN_DANGER} ml-auto" disabled={busy} onclick={async () => edit && confirm(tr('„{name}“ löschen? Widgets mit dieser Szene zeigen sie dann nicht mehr.', { name: edit.name })) && (await post('del', alteId)).type === 'success' && (edit = null)}>{tr('Löschen')}</button>{/if}
		</div>
	</section>
{/if}
