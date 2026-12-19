<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Regeln im Wächter: Wenn (Tür, Schalter, Bewegung, Wert …) → Dann (schalten, Meldung) → nach x Minuten wieder aus
	import EntityPicker from '#lib/editor/EntityPicker.svelte';
	import ZustandWahl from '#lib/editor/ZustandWahl.svelte';
	import { PANEL, BTN, BTN_PRIMARY, BTN_DANGER, FIELD, SELECT, HINT } from '#lib/admin/ui.ts';
	import { AKTIONEN, VORLAGEN, bedingungen, beschreibung, blankRegel, type Regel } from '#lib/regeln.ts';

	let {
		regeln,
		names,
		klassen,
		laeufe,
		post,
		busy
	}: {
		regeln: Regel[];
		names: Record<string, string>;
		klassen: Record<string, string>;
		laeufe: Record<string, { aktivJetzt: boolean; nachlaufBis: number | null; zuletzt: number | null; wartet: boolean }>;
		post: (action: string, payload: unknown) => Promise<boolean>;
		busy: boolean;
	} = $props();

	let edit = $state<Regel | null>(null);
	let editEl = $state<HTMLElement | null>(null);
	const name = (id: string) => names[id] ?? id;
	function oeffnen(r: Regel) {
		edit = JSON.parse(JSON.stringify({ ...r, auch: r.auch ?? [] })) as Regel;
		queueMicrotask(() => editEl?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
	}
	function vorlage(v: Partial<Regel>) {
		oeffnen({ ...blankRegel(), ...JSON.parse(JSON.stringify(v)) });
	}
	async function speichern() {
		if (edit && (await post('regelSpeichern', edit))) edit = null;
	}
	const uhr = (t: number) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
	let bedListe = $derived(edit ? bedingungen(edit.wenn.entity, klassen[edit.wenn.entity] ?? '') : []);
	let mitWert = $derived(edit ? ['ueber', 'unter', 'gleich'].includes(edit.wenn.bed) : false);
</script>

<section class="mt-10 mb-6" aria-labelledby="h-regeln">
	<div class="mb-4 flex flex-wrap items-end justify-between gap-3">
		<div>
			<h2 id="h-regeln" class="text-2xl font-bold tracking-tight">{tr('Regeln')}</h2>
			<p class="max-w-2xl text-sm text-muted">{tr('Wenn eine Tür aufgeht, ein Schalter an ist oder der Bewegungsmelder auslöst, dann schaltet ViuCore – und auf Wunsch nach einigen Minuten wieder aus.')}</p>
		</div>
		<div class="flex flex-wrap gap-2">
			{#each VORLAGEN as v (v.label)}<button class={BTN} onclick={() => vorlage(v.regel)}>{tr(v.label ?? '')}</button>{/each}
			<button class={BTN_PRIMARY} onclick={() => oeffnen(blankRegel())}>{tr('Neue Regel')}</button>
		</div>
	</div>

	{#if regeln.length}
		<div class="grid gap-3">
			{#each regeln as r (r.id)}
				{@const l = laeufe[r.id]}
				<article class="{PANEL} flex flex-wrap items-center gap-4 p-4 sm:p-5 {r.aktiv ? '' : 'opacity-60'}">
					<div class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl {l?.nachlaufBis ? 'bg-amber-300/20 text-amber-200' : 'bg-glow/15 text-glow'}" aria-hidden="true">
						<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M13 3L4 14h7l-1 7 9-11h-7z" /></svg>
					</div>
					<div class="min-w-0 flex-1">
						<p class="font-semibold">{r.name}</p>
						<p class="text-sm text-muted">{beschreibung(r, name)}</p>
						{#if l?.nachlaufBis}<p class="text-xs text-amber-200">{tr('läuft – aus um')} {uhr(l.nachlaufBis)}</p>
						{:else if l?.wartet}<p class="text-xs text-amber-200">{tr('Bedingung erfüllt – wartet')} {r.wenn.fuerMin} min</p>
						{:else if l?.zuletzt}<p class="text-xs text-muted">{tr('zuletzt ausgelöst um')} {uhr(l.zuletzt)}</p>{/if}
					</div>
					<div class="flex flex-wrap gap-2">
						<button class={BTN} disabled={busy} onclick={() => confirm(tr('„{name}“ jetzt ausführen? Die Geräte werden wirklich geschaltet.', { name: r.name })) && post('regelTesten', { id: r.id })}>{tr('Jetzt ausführen')}</button>
						<button class={BTN} disabled={busy} onclick={() => post('regelAktiv', { id: r.id, aktiv: !r.aktiv })}>{r.aktiv ? tr('Ausschalten') : tr('Einschalten')}</button>
						<button class={BTN_PRIMARY} onclick={() => oeffnen(r)}>{tr('Bearbeiten')}</button>
					</div>
				</article>
			{/each}
		</div>
	{:else if !edit}
		<p class="{PANEL} p-5 text-sm text-muted">{tr('Noch keine Regeln. Am schnellsten über eine der Vorlagen oben, z. B. „Bewegung → Licht an, danach aus“.')}</p>
	{/if}
</section>

{#if edit}
	<section bind:this={editEl} class="{PANEL} grid scroll-mt-6 gap-5 p-5 sm:p-6" aria-labelledby="h-regel-edit">
		<h2 id="h-regel-edit" class="text-lg font-semibold">{edit.id ? tr('Regel bearbeiten') : tr('Neue Regel')}</h2>
		<label class="grid gap-1.5 text-sm">{tr('Name')}<input class={FIELD} bind:value={edit.name} placeholder={tr('z. B. Flurlicht bei Bewegung')} maxlength="80" /></label>

		<fieldset class="grid gap-3 rounded-2xl border border-[var(--vc-line)] p-4">
			<legend class="px-1 text-sm font-semibold">{tr('Wenn')}</legend>
			<EntityPicker value={edit.wenn.entity} domains={[]} onpick={(id) => edit && (edit.wenn.entity = id)} />
			<div class="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
				<select class={SELECT} bind:value={edit.wenn.bed} aria-label={tr('Bedingung')}>{#each bedListe as b (b.value)}<option value={b.value}>{tr(b.label ?? '')}</option>{/each}</select>
				{#if mitWert}<input class={FIELD} bind:value={edit.wenn.wert} placeholder={edit.wenn.bed === 'gleich' ? tr('Zustand, z. B. on') : tr('Zahl, z. B. 25')} aria-label={tr('Wert')} />{/if}
			</div>
			{#if edit.wenn.bed === 'gleich'}<ZustandWahl entity={edit.wenn.entity} value={edit.wenn.wert} onpick={(v) => edit && (edit.wenn.wert = v)} />{/if}
			{#if edit.wenn.bed !== 'aendert'}
				<label class="flex flex-wrap items-center gap-2 text-sm">
					{tr('erst auslösen, wenn das')}
					<input type="number" min="0" max="1440" class="{FIELD} w-24" bind:value={edit.wenn.fuerMin} aria-label={tr('Minuten')} />
					{tr('Minuten anhält')} <span class={HINT}>{tr('(0 = sofort; z. B. Tür 10 min offen)')}</span>
				</label>
			{/if}
			{#each edit.auch as z, i (i)}
				{@const zListe = bedingungen(z.entity, klassen[z.entity] ?? '').filter((b) => b.value !== 'aendert')}
				<div class="grid gap-2 border-t border-white/10 pt-3">
					<p class="text-sm font-semibold">{tr('und außerdem')}</p>
					<EntityPicker value={z.entity} domains={[]} onpick={(id) => (z.entity = id)} />
					<div class="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
						<select class={SELECT} bind:value={z.bed} aria-label={tr('Zusatzbedingung')}>{#each zListe as b (b.value)}<option value={b.value}>{tr(b.label ?? '')}</option>{/each}</select>
						{#if z.bed === 'ueber' || z.bed === 'unter' || z.bed === 'gleich'}<input class={FIELD} bind:value={z.wert} placeholder={z.bed === 'gleich' ? tr('Zustand, z. B. on') : tr('Zahl, z. B. 25')} aria-label={tr('Wert')} />{:else}<span></span>{/if}
						<button type="button" class={BTN_DANGER} onclick={() => edit && (edit.auch = edit.auch.filter((_, j) => j !== i))}>{tr('Entfernen')}</button>
					</div>
					{#if z.bed === 'gleich'}<ZustandWahl entity={z.entity} value={z.wert} onpick={(v) => (z.wert = v)} />{/if}
				</div>
			{/each}
			<div>
				<button type="button" class={BTN} onclick={() => edit && (edit.auch = [...edit.auch, { entity: '', bed: 'an', wert: '' }])}>{tr('+ und außerdem …')}</button>
				<span class="{HINT} ml-2">{tr('z. B. nur wenn die Tür offen ist und der Schalter an')}</span>
			</div>
			<div class="flex flex-wrap gap-x-6 gap-y-2 text-sm">
				<label class="flex min-h-11 items-center gap-3"><input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" bind:checked={edit.nurDunkel} /> {tr('nur wenn es dunkel ist')}</label>
				<label class="flex items-center gap-2">{tr('nur von')} <input type="time" class="{FIELD} w-32" bind:value={edit.von} /> {tr('bis')} <input type="time" class="{FIELD} w-32" bind:value={edit.bis} /></label>
			</div>
		</fieldset>

		<fieldset class="grid gap-3 rounded-2xl border border-[var(--vc-line)] p-4">
			<legend class="px-1 text-sm font-semibold">{tr('Dann')}</legend>
			{#each edit.dann as a, i (i)}
				<div class="grid gap-2 sm:grid-cols-[180px_minmax(0,1fr)_auto] sm:items-start">
					<select class={SELECT} bind:value={a.art} aria-label={tr('Aktion')}>{#each AKTIONEN as x (x.value)}<option value={x.value}>{tr(x.label ?? '')}</option>{/each}</select>
					{#if a.art === 'meldung'}
						<input class={FIELD} bind:value={a.text} placeholder={tr('z. B. {p0} steht offen', { p0: '{name}' })} maxlength="200" aria-label={tr('Text der Meldung')} />
					{:else}
						<EntityPicker value={a.entity} domains={['light', 'switch', 'fan', 'cover', 'input_boolean', 'scene', 'script', 'climate', 'media_player']} onpick={(id) => (a.entity = id)} />
					{/if}
					<button type="button" class={BTN_DANGER} onclick={() => edit && (edit.dann = edit.dann.filter((_, j) => j !== i))}>{tr('Entfernen')}</button>
				</div>
			{/each}
			<div><button type="button" class={BTN} onclick={() => edit && (edit.dann = [...edit.dann, { art: 'an', entity: '', text: '' }])}>{tr('+ Aktion')}</button></div>
		</fieldset>

		<fieldset class="grid gap-3 rounded-2xl border border-[var(--vc-line)] p-4">
			<legend class="px-1 text-sm font-semibold">{tr('Danach wieder aus')}</legend>
			<label class="flex flex-wrap items-center gap-2 text-sm">
				{tr('nach')}
				<input type="number" min="0" max="1440" class="{FIELD} w-24" bind:value={edit.nachlaufMin} aria-label={tr('Minuten bis aus')} />
				{tr('Minuten ausschalten')} <span class={HINT}>{tr('(0 = nicht)')}</span>
			</label>
			{#if edit.nachlaufMin > 0}
				<div class="flex flex-wrap gap-2">
					<button type="button" class="min-h-11 rounded-xl px-4 text-sm {edit.nachlaufAb === 'ende' ? 'bg-glow text-night' : 'bg-white/10'}" onclick={() => edit && (edit.nachlaufAb = 'ende')}>{tr('ab Ende des Auslösers (z. B. letzte Bewegung)')}</button>
					<button type="button" class="min-h-11 rounded-xl px-4 text-sm {edit.nachlaufAb === 'start' ? 'bg-glow text-night' : 'bg-white/10'}" onclick={() => edit && (edit.nachlaufAb = 'start')}>{tr('ab dem Einschalten')}</button>
				</div>
				<p class={HINT}>{tr('Ausgeschaltet werden die Geräte, die oben eingeschaltet werden. Ohne Aktion (z. B. „Schalter an → nach 30 min aus“) wird der Auslöser selbst wieder ausgeschaltet. Neue Bewegung verlängert die Zeit.')}</p>
			{/if}
		</fieldset>

		<label class="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" bind:checked={edit.aktiv} /> {tr('Regel aktiv')}</label>
		<div class="flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
			<button class={BTN_PRIMARY} disabled={busy} onclick={speichern}>{tr('Speichern')}</button>
			<button class={BTN} onclick={() => (edit = null)}>{tr('Abbrechen')}</button>
			{#if edit.id}<button class="{BTN_DANGER} ml-auto" disabled={busy} onclick={async () => edit && confirm(tr('Regel „{name}“ löschen?', { name: edit.name })) && (await post('regelLoeschen', { id: edit.id })) && (edit = null)}>{tr('Löschen')}</button>{/if}
		</div>
	</section>
{/if}
