<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Ereignisse: Türklingel, Waschmaschine, Garage … als Popup oder ruhiger Hinweis auf den Tablets
	import { applyAction, deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import EntityPicker from '#lib/editor/EntityPicker.svelte';
	import ZustandWahl from '#lib/editor/ZustandWahl.svelte';
	import { PANEL, BTN, BTN_PRIMARY, BTN_DANGER, FIELD, SELECT, HINT } from '#lib/admin/ui.ts';
	import { OPS, TEMPLATES, blankRule, effektVon, stateHints, type EventRule } from '#lib/ereignisse.ts';
	import { ACCENTS, SCHACHBRETT } from '#lib/widgets/util.ts';
	import EreignisFlaeche from '#lib/EreignisFlaeche.svelte';
	import type { EffektArt } from '#lib/effekt.ts';
	const EFFEKTE: [EffektArt, string][] = [['', 'Keiner'], ['blinken', 'Blinken'], ['verlauf', 'Farbverlauf']];
	const FARBEN: [string, string][] = [['', 'Standard'], ['rot', 'Rot'], ['orange', 'Orange'], ['bernstein', 'Bernstein'], ['gelb', 'Gelb'], ['gruen', 'Grün'], ['tuerkis', 'Türkis'], ['blau', 'Blau'], ['lila', 'Lila']];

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

	let edit = $state<EventRule | null>(null);
	let editEl = $state<HTMLElement | null>(null);
	function open(r: EventRule) {
		const k = structuredClone($state.snapshot(r) as EventRule);
		// ältere Regeln kennen nur „blinken“
		edit = { ...k, effekt: effektVon(k), farbeVerlauf: k.farbeVerlauf || 'tuerkis', effektDauer: k.effektDauer ?? 3, effektPause: k.effektPause ?? 4, verlaufStaerke: k.verlaufStaerke ?? 42, verlaufBreite: k.verlaufBreite ?? 150, verlaufRichtung: k.verlaufRichtung ?? 'quer', farbRand: k.farbRand !== false, verlaufWeich: k.verlaufWeich ?? 40, rahmen: k.rahmen !== false, schliessText: k.schliessText ?? '' };
		queueMicrotask(() => editEl?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
	}
	async function save() {
		if (edit && (await post('save', edit))) edit = null;
	}
	const name = (id: string) => data.names[id] ?? id;
	const opText = (r: EventRule) => (r.op === 'aendert' ? tr('ändert sich') : `${OPS.find((o) => o.value === r.op)?.label} ${r.value}`);
	const targets = (r: EventRule) => (r.tablets.length ? r.tablets.map((id) => data.tablets.find((t) => t.id === id)?.name ?? tr('Tablet')).join(', ') : tr('alle Tablets'));
	const toggleSeite = (slug: string) => {
		if (!edit) return;
		const s = edit.seiten ?? [];
		edit.seiten = s.includes(slug) ? s.filter((x) => x !== slug) : [...s, slug];
	};
	const toggleTablet = (id: string) => {
		if (!edit) return;
		edit.tablets = edit.tablets.includes(id) ? edit.tablets.filter((x) => x !== id) : [...edit.tablets, id];
	};
	let hints = $derived(edit ? stateHints(edit.entity) : []);
	let untilHints = $derived(edit ? stateHints(edit.untilEntity || edit.entity) : []);
</script>

<Head title={tr('Ereignisse')} desc="Wenn zu Hause etwas passiert, zeigen es die Tablets: dringend als großes Popup – z. B. Türklingel mit Kamerabild –, sonst als ruhiger Hinweis am Rand.">
	{#snippet actions()}
		<button class={BTN_PRIMARY} onclick={() => open(blankRule())}>{tr('Neues Ereignis')}</button>
	{/snippet}
</Head>

{#if form && 'error' in form && form.error}<p role="alert" class="mb-5 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr(form.error ?? '')}</p>{/if}
{#if form && 'ok' in form && form.ok}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr(String(form.ok))}</p>{/if}

<section class="mb-6 grid gap-3" aria-label={tr('Ereignisse')}>
	{#each data.rules as r (r.id)}
		<article class="{PANEL} flex flex-wrap items-center gap-4 p-4 sm:p-5 {r.enabled ? '' : 'opacity-60'}">
			<div class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl {r.level === 'popup' ? 'bg-glow/20 text-glow' : 'bg-white/5 text-white/80'}" aria-hidden="true">
				<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
					{#if r.level === 'popup'}<rect x="3" y="4" width="18" height="14" rx="2" /><path d="M8 21h8" />{:else}<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21a2 2 0 0 0 4 0" />{/if}
				</svg>
			</div>
			<div class="min-w-0 flex-1">
				<h3 class="font-semibold">{r.name}</h3>
				<p class="text-sm text-white/80">{tr('Wenn')} {name(r.entity)} {opText(r)} → {r.level === 'popup' ? tr('Popup') : tr('Hinweis')}{r.camera ? tr(' mit Kamera') : ''} {tr('auf')} {targets(r)}{r.seiten?.length ? tr(' · nur auf: {seiten}', { seiten: r.seiten.map((x) => data.pages.find((p) => p.slug === x)?.title ?? x).join(', ') }) : ''}</p>
				<p class={HINT}>
					{r.seconds ? tr('{seconds} s sichtbar', { seconds: r.seconds }) : tr('bis zum Antippen')}{r.untilState ? tr(' · weg bei {zustand}', { zustand: r.untilState }) : ''}{r.sound ? tr(' · mit Ton') : ''}{r.wake ? tr(' · weckt den Bildschirm') : ''}{r.quietFrom && r.quietTo ? tr(' · still {quietFrom}–{quietTo}', { quietFrom: r.quietFrom, quietTo: r.quietTo }) : ''}
					{#if data.states[r.entity] !== undefined} {tr('· jetzt:')} {data.states[r.entity]}{/if}
				</p>
			</div>
			<div class="flex flex-wrap gap-2">
				<label class="flex min-h-11 items-center gap-2 px-2 text-sm"><input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" checked={r.enabled} disabled={busy} onchange={(e) => post('toggle', { id: r.id, enabled: e.currentTarget.checked })} /> {tr('Aktiv')}</label>
				<button class={BTN} disabled={busy} title={tr('Jetzt auf den Tablets zeigen')} onclick={() => post('test', r.id)}>{tr('Testen')}</button>
				<button class={BTN} onclick={() => open(r)}>{tr('Bearbeiten')}</button>
			</div>
		</article>
	{:else}
		<div class="{PANEL} grid gap-4 p-6">
			<p class="text-white/80">{tr('Noch keine Ereignisse. Starte mit einer Vorlage:')}</p>
			<div class="grid gap-2 sm:grid-cols-2">
				{#each TEMPLATES as t (t.label)}
					<button class="flex min-h-11 flex-col items-start rounded-2xl bg-white/5 px-4 py-3 text-left hover:bg-white/10" onclick={() => open(t.make())}><span class="font-medium">{tr(t.label ?? '')}</span><span class={HINT}>{tr(t.hint ?? '')}</span></button>
				{/each}
			</div>
		</div>
	{/each}
	{#if data.rules.length}
		<div class="flex flex-wrap gap-2 text-sm">
			<span class="self-center text-muted">{tr('Vorlagen:')}</span>
			{#each TEMPLATES as t (t.label)}<button class={BTN} title={tr(t.hint ?? '')} onclick={() => open(t.make())}>{tr(t.label ?? '')}</button>{/each}
		</div>
	{/if}
</section>

{#if edit}
	<section bind:this={editEl} class="{PANEL} grid scroll-mt-6 gap-5 p-5 sm:p-6" aria-labelledby="h-edit">
		<h2 id="h-edit" class="text-lg font-semibold">{edit.id ? tr('Ereignis bearbeiten') : tr('Neues Ereignis')}</h2>
		<label class="grid gap-1 text-sm">{tr('Name')}<input class={FIELD} bind:value={edit.name} placeholder={tr('z. B. Türklingel')} /></label>

		<fieldset class="grid gap-3">
			<legend class="mb-2 text-sm">{tr('Wenn …')}</legend>
			<EntityPicker value={edit.entity} domains={[]} onpick={(id) => edit && (edit.entity = id)} />
			<div class="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
				<select class={SELECT} bind:value={edit.op} aria-label={tr('Bedingung')}>
					{#each OPS as o (o.value)}<option value={o.value}>{tr(o.label ?? '')}</option>{/each}
				</select>
				{#if edit.op !== 'aendert'}
					<input class={FIELD} bind:value={edit.value} placeholder={edit.op === 'wird' ? tr('Zustand, z. B. on') : tr('Zahl, z. B. 5')} aria-label={tr('Wert')} inputmode={edit.op === 'wird' ? 'text' : 'decimal'} />
				{/if}
			</div>
			{#if edit.op === 'wird'}
				<ZustandWahl entity={edit.entity} value={edit.value} hinweise={hints} onpick={(v) => edit && (edit.value = v)} />
			{/if}
			<p class={HINT}>{tr('Klingel-Taster liefern oft ein „event.…“ oder „binary_sensor.…“ – dafür „ändert sich“ bzw. „wird zu on“. Für die Waschmaschine die Leistung nehmen: „fällt unter 5“ (Watt).')}</p>
		</fieldset>

		<fieldset class="grid gap-3">
			<legend class="mb-2 text-sm">{tr('… dann zeigen als')}</legend>
			<div class="grid grid-cols-2 gap-1 rounded-xl bg-black/20 p-1 text-sm" role="group" aria-label={tr('Art')}>
				{#each [['popup', tr('Großes Popup – dringend')], ['hinweis', tr('Hinweis am Rand – ruhig')]] as [k, l] (k)}
					<button type="button" class="min-h-11 rounded-lg {edit.level === k ? 'bg-white/15 font-medium' : 'text-white/70'}" aria-pressed={edit.level === k} onclick={() => edit && (edit.level = k as 'popup')}>{l}</button>
				{/each}
			</div>
			<div class="grid gap-2 text-sm">
				<span>{tr('Farbe')}</span>
				<div class="flex flex-wrap gap-2" role="group" aria-label={tr('Farbe')}>
					{#each FARBEN as [k, l] (k)}
						<button type="button" class="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm {(edit.farbe ?? '') === k ? 'bg-white/20 ring-2 ring-white/60' : 'bg-white/10'}" aria-pressed={(edit.farbe ?? '') === k} onclick={() => edit && (edit.farbe = k)}>
							<span class="h-4 w-4 rounded-full" style="background:{k ? ACCENTS[k] : 'var(--color-glow)'}"></span>{tr(l)}
						</button>
					{/each}
				</div>
				<span class="mt-2">{tr('Effekt, bis es weg ist')}</span>
				<div class="grid grid-cols-3 gap-1 rounded-xl bg-black/20 p-1" role="group" aria-label={tr('Effekt, bis es weg ist')}>
					{#each EFFEKTE as [k, l] (k)}
						<button type="button" class="min-h-11 rounded-lg {edit.effekt === k ? 'bg-white/15 font-medium' : 'text-white/70'}" aria-pressed={edit.effekt === k} onclick={() => edit && (edit.effekt = k)}>{tr(l)}</button>
					{/each}
				</div>
				{#if edit.effekt === 'verlauf'}
					<span class="mt-2">{tr('Zweite Farbe im Verlauf')}</span>
					<div class="flex flex-wrap gap-2" role="group" aria-label={tr('Zweite Farbe im Verlauf')}>
						{#each [['transparent', 'Transparent'], ...FARBEN.slice(1)] as [k, l] (k)}
							<button type="button" class="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm {edit.farbeVerlauf === k ? 'bg-white/20 ring-2 ring-white/60' : 'bg-white/10'}" aria-pressed={edit.farbeVerlauf === k} onclick={() => edit && (edit.farbeVerlauf = k)}>
								<span class="h-4 w-4 rounded-full" style="background:{k === 'transparent' ? SCHACHBRETT : ACCENTS[k]}"></span>{tr(l)}
							</button>
						{/each}
					</div>
					<span class="mt-2">{tr('Richtung des Verlaufs')}</span>
					<div class="grid grid-cols-3 gap-1 rounded-xl bg-black/20 p-1" role="group" aria-label={tr('Richtung des Verlaufs')}>
						{#each [['quer', 'Seitlich'], ['schraeg', 'Schräg'], ['hoch', 'Von oben']] as [k, l] (k)}
							<button type="button" class="min-h-11 rounded-lg {edit.verlaufRichtung === k ? 'bg-white/15 font-medium' : 'text-white/70'}" aria-pressed={edit.verlaufRichtung === k} onclick={() => edit && (edit.verlaufRichtung = k)}>{tr(l)}</button>
						{/each}
					</div>
					<div class="mt-2 grid gap-x-6 gap-y-3 sm:grid-cols-2">
						<label class="grid gap-1"><span class="flex justify-between"><span>{tr('Stärke des Verlaufs')}</span><span class="text-muted">{edit.verlaufStaerke} %</span></span><input type="range" min="10" max="100" step="2" class="accent-glow" bind:value={edit.verlaufStaerke} /></label>
						<label class="grid gap-1"><span class="flex justify-between"><span>{tr('Breite der Farbwelle')}</span><span class="text-muted">{edit.verlaufBreite} %</span></span><input type="range" min="50" max="300" step="10" class="accent-glow" bind:value={edit.verlaufBreite} /></label>
					</div>
				{/if}
				{#if edit.effekt}
					<div class="mt-2 grid gap-x-6 gap-y-3 sm:grid-cols-2">
						<label class="grid gap-1"><span class="flex justify-between"><span>{tr('Dauer eines Durchgangs')}</span><span class="text-muted">{edit.effektDauer} s</span></span><input type="range" min="1" max="20" step="0.5" class="accent-glow" bind:value={edit.effektDauer} /></label>
						<label class="grid gap-1"><span class="flex justify-between"><span>{tr('Pause danach')}</span><span class="text-muted">{edit.effektPause} s</span></span><input type="range" min="0" max="60" step="1" class="accent-glow" bind:value={edit.effektPause} /></label>
					</div>
				{/if}
				<label class="flex min-h-11 items-center gap-3"><input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" bind:checked={edit.farbRand} /> {tr('Farbiger Rand')}</label>
				<label class="flex min-h-11 items-center gap-3"><input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" bind:checked={edit.rahmen} /> {tr('Feine Linie und Schein um die Karte')}</label>
				{#if edit.farbRand === false}
					<label class="grid gap-1 sm:max-w-[380px]"><span class="flex justify-between"><span>{tr('Weiche Kanten')}</span><span class="text-muted">{edit.verlaufWeich} %</span></span><input type="range" min="0" max="100" step="5" class="accent-glow" bind:value={edit.verlaufWeich} /></label>
				{/if}
				<div class="relative isolate mt-2 w-full max-w-[380px] overflow-hidden rounded-2xl border {edit.rahmen === false ? 'border-transparent' : 'border-white/15'} bg-[#1c1938] px-5 py-4" aria-label={tr('Vorschau')} role="img">
					<EreignisFlaeche e={edit} />
					<span class="block truncate text-[18px] font-semibold" style="color:#fff">{edit.title || edit.name || tr('Vorschau')}</span>
					<span class="block text-[12px]" style="color:rgba(255,255,255,.65)">{edit.schliessText || (edit.level === 'popup' ? tr('Schließen') : tr('antippen zum Schließen'))}</span>
				</div>
			</div>
			<label class="grid gap-1 text-sm">{tr('Überschrift')}<input class={FIELD} bind:value={edit.title} placeholder={tr('z. B. Es klingelt')} /></label>
			<label class="grid gap-1 text-sm"><span>{tr('Text (optional ·')} <code>{tr('{{name}}')}</code> {tr('= Name des Geräts,')} <code>{tr('{{zustand}}')}</code> {tr('= neuer Zustand)')}</span><input class={FIELD} bind:value={edit.text} /></label>
			<label class="grid gap-1 text-sm">{edit.level === 'popup' ? tr('Text auf dem Schließen-Knopf (optional)') : tr('Text statt „antippen zum Schließen“ (optional)')}<input class={FIELD} maxlength="40" bind:value={edit.schliessText} placeholder={edit.level === 'popup' ? tr('Schließen') : tr('antippen zum Schließen')} /></label>
			{#if edit.level === 'popup'}
				<div class="grid gap-1 text-sm">{tr('Kamerabild (optional)')}<EntityPicker value={edit.camera} domains={['camera']} onpick={(id) => edit && (edit.camera = id)} /></div>
			{/if}
		</fieldset>

		<div class="grid gap-3 sm:grid-cols-2">
			<label class="grid gap-1 text-sm">
				{tr('Sichtbar')}
				<select class={SELECT} bind:value={edit.seconds}>
					{#each [[10, tr('10 Sekunden')], [20, tr('20 Sekunden')], [30, tr('30 Sekunden')], [45, tr('45 Sekunden')], [60, tr('1 Minute')], [180, tr('3 Minuten')], [0, tr('bis zum Antippen')]] as [v, l] (v)}<option value={v}>{l}</option>{/each}
				</select>
			</label>
			<label class="grid gap-1 text-sm">
				{tr('Höchstens alle')}
				<select class={SELECT} bind:value={edit.cooldown}>
					{#each [[0, tr('jedes Mal')], [30, tr('30 Sekunden')], [120, tr('2 Minuten')], [600, tr('10 Minuten')], [3600, tr('1 Stunde')]] as [v, l] (v)}<option value={v}>{l}</option>{/each}
				</select>
			</label>
		</div>
		<fieldset class="grid gap-3">
			<legend class="mb-1 text-sm">{tr('Ausblenden, sobald … (optional)')}</legend>
			<EntityPicker value={edit.untilEntity || edit.entity} domains={[]} onpick={(id) => edit && (edit.untilEntity = id === edit.entity ? '' : id)} />
			<input class={FIELD} bind:value={edit.untilState} placeholder={tr('Zustand, z. B. closed – leer = nicht an einen Zustand gebunden')} aria-label={tr('Zustand zum Ausblenden')} />
			<ZustandWahl entity={edit.untilEntity || edit.entity} value={edit.untilState ?? ''} hinweise={untilHints} abwaehlbar onpick={(v) => edit && (edit.untilState = v)} />
			<p class={HINT}>{tr('Zusätzlich zu Zeit und Antippen: Hat die Entität diesen Zustand, verschwindet das Ereignis auf den Tablets – z. B. „Garage offen“ bis das Tor „closed“ meldet. Mit „bis zum Antippen“ bleibt es sonst stehen.')}</p>
		</fieldset>
		<div class="flex flex-wrap gap-x-6 gap-y-1">
			<label class="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" bind:checked={edit.sound} /> {tr('Ton abspielen')}</label>
			<label class="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" bind:checked={edit.wake} /> {tr('Bildschirm einschalten')}</label>
			<label class="grid gap-1 text-sm">{tr('Dazu auf den Tablets diese Seite zeigen (optional)')}<select class={SELECT} bind:value={edit.page}><option value="">{tr('– nein –')}</option>{#each data.pages as p (p.slug)}<option value={p.slug}>{p.title}</option>{/each}</select></label>
		</div>

		<div class="grid gap-2 text-sm">
			{tr('Ruhezeit – in dieser Zeit nichts zeigen (optional)')}
			<div class="flex flex-wrap items-center gap-2"><input type="time" class={FIELD} bind:value={edit.quietFrom} aria-label={tr('Ruhezeit von')} /> {tr('bis')} <input type="time" class={FIELD} bind:value={edit.quietTo} aria-label={tr('Ruhezeit bis')} /></div>
		</div>

		<fieldset class="grid gap-2">
			<legend class="mb-1 text-sm">{tr('Auf welchen Tablets?')}</legend>
			<div class="flex flex-wrap gap-2">
				<button type="button" class="min-h-11 rounded-xl px-4 text-sm {edit.tablets.length === 0 ? 'bg-glow text-night' : 'bg-white/10'}" aria-pressed={edit.tablets.length === 0} onclick={() => edit && (edit.tablets = [])}>{tr('Alle')}</button>
				{#each data.tablets as t (t.id)}
					<button type="button" class="inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm {edit.tablets.includes(t.id) ? 'bg-glow text-night' : 'bg-white/10'}" aria-pressed={edit.tablets.includes(t.id)} onclick={() => toggleTablet(t.id)}><span class="h-2 w-2 rounded-full {t.online ? 'bg-mint' : 'bg-white/30'}"></span>{t.name}</button>
				{/each}
			</div>
		</fieldset>

		<fieldset class="grid gap-2">
			<legend class="mb-1 text-sm">{tr('Auf welchen Seiten?')}</legend>
			<div class="flex flex-wrap gap-2">
				<button type="button" class="min-h-11 rounded-xl px-4 text-sm {!edit.seiten?.length ? 'bg-glow text-night' : 'bg-white/10'}" aria-pressed={!edit.seiten?.length} onclick={() => edit && (edit.seiten = [])}>{tr('Alle Seiten')}</button>
				{#each data.pages as p (p.slug)}
					<button type="button" class="min-h-11 rounded-xl px-4 text-sm {edit.seiten?.includes(p.slug) ? 'bg-glow text-night' : 'bg-white/10'}" aria-pressed={!!edit.seiten?.includes(p.slug)} onclick={() => toggleSeite(p.slug)}>{p.title}</button>
				{/each}
			</div>
			<p class={HINT}>{tr('Mit Auswahl erscheint das Ereignis nur, während das Tablet eine dieser Seiten zeigt – z. B. nur auf dem Fotoalbum (Bildschirmschoner). „Bildschirm einschalten“ bleibt dann auf dieser Seite, statt zur Hauptseite zu springen.')}</p>
		</fieldset>

		<label class="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" bind:checked={edit.enabled} /> {tr('Ereignis aktiv')}</label>

		<div class="flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
			<button class={BTN_PRIMARY} disabled={busy} onclick={save}>{tr('Speichern')}</button>
			<button class={BTN} onclick={() => (edit = null)}>{tr('Abbrechen')}</button>
			{#if edit.id}<button class="{BTN_DANGER} ml-auto" disabled={busy} onclick={async () => edit && confirm(tr('„{name}“ löschen?', { name: edit.name })) && (await post('del', edit.id)) && (edit = null)}>{tr('Löschen')}</button>{/if}
		</div>
	</section>
{/if}
