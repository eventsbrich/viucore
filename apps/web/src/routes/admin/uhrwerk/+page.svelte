<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Uhrwerk: zeitgesteuerte Abläufe für Licht, Geräte und Szenen – mit Urlaubsmodus
	import { applyAction, deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import EntityPicker from '#lib/editor/EntityPicker.svelte';
	import { PANEL, BTN, BTN_PRIMARY, BTN_DANGER, FIELD, SELECT, HINT } from '#lib/admin/ui.ts';
	import { DOMAINS, SUN, WEEKDAYS, WEEKDAYS_LONG, actionText, dayKey, nextRun, repeatText, timeLabel, vacationActive, type Rule } from '#lib/uhrwerk.ts';
	import TimeField from './TimeField.svelte';
	import { priceAt, type PriceConfig } from '#lib/strompreis.ts';

	let { data, form }: PageProps = $props();
	let busy = $state(false);

	async function post(action: string, payload: unknown) {
		busy = true;
		const fd = new FormData();
		fd.set('json', typeof payload === 'string' ? payload : JSON.stringify(payload));
		const res = await fetch('?/' + action, { method: 'POST', body: fd, headers: { 'x-sveltekit-action': 'true' } });
		const result = deserialize(await res.text());
		await applyAction(result);
		await invalidateAll();
		busy = false;
		return result.type === 'success';
	}

	// ---------- Vorlagen ----------
	const today = dayKey(new Date());
	const ALL = [0, 1, 2, 3, 4, 5, 6];
	const blank = (): Rule => ({ id: '', name: '', enabled: true, entities: [], action: { kind: 'an' }, start: '19:00', end: '22:00', repeat: { kind: 'tage', days: ALL }, urlaub: 'immer', zufall: 0 });
	const TEMPLATES: { label: string; hint: string; make: () => Rule }[] = [
		{ label: tr('Abendlicht'), hint: tr('ab Sonnenuntergang bis 22 Uhr gedimmt'), make: () => ({ ...blank(), name: tr('Abendlicht'), start: tr('@unter+0'), action: { kind: 'licht', brightness: 40 } }) },
		{ label: tr('Rasensprenger'), hint: tr('jeden 4. Samstag im Monat'), make: () => ({ ...blank(), name: tr('Rasensprenger'), start: '06:00', end: '06:30', repeat: { kind: 'monat', nth: 4, weekday: 6 } }) },
		{ label: tr('Anwesenheit simulieren'), hint: tr('nur im Urlaub, Zeiten zufällig'), make: () => ({ ...blank(), name: tr('Anwesenheit simulieren'), action: { kind: 'licht', brightness: 70 }, start: '18:30', end: '23:00', urlaub: 'nur', zufall: 25 }) },
		{ label: tr('Szene am Morgen'), hint: tr('Szene oder Skript starten'), make: () => ({ ...blank(), name: tr('Guten Morgen'), action: { kind: 'start' }, start: '06:45', end: undefined, repeat: { kind: 'tage', days: [1, 2, 3, 4, 5] } }) }
	];

	// ---------- Bearbeiten ----------
	let edit = $state<Rule | null>(null);
	let editEl = $state<HTMLElement | null>(null);
	function open(r: Rule) {
		edit = structuredClone($state.snapshot(r) as Rule);
		queueMicrotask(() => editEl?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
	}
	async function save() {
		if (edit && (await post('save', edit))) edit = null;
	}
	const setRepeat = (kind: Rule['repeat']['kind']) => {
		if (!edit) return;
		edit.repeat = kind === 'tage' ? { kind, days: ALL } : kind === 'monat' ? { kind, nth: 1, weekday: 6 } : kind === 'intervall' ? { kind, every: 2, from: today } : { kind, date: today };
	};
	const toggleDay = (d: number) => {
		if (edit?.repeat.kind !== 'tage') return;
		const s = new Set(edit.repeat.days);
		if (s.has(d)) s.delete(d);
		else s.add(d);
		edit.repeat.days = [...s];
	};
	let onlyScenes = $derived(!!edit && edit.entities.length > 0 && edit.entities.every((id) => /^(scene|script)\./.test(id)));
	let hasLights = $derived(!!edit && edit.entities.some((id) => id.startsWith('light.') || id.startsWith('tablet:')));
	let hasTablets = $derived(!!edit && edit.entities.some((id) => id.startsWith('tablet:')));

	// ---------- Anzeige ----------
	const name = (id: string) => data.names[id] ?? id;
	const fmtNext = (d: Date | null) => {
		if (!d) return tr('kein weiterer Termin');
		const t = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
		const k = dayKey(d);
		const tomorrow = dayKey(new Date(Date.now() + 86_400_000));
		return k === today ? tr('heute {t} Uhr', { t }) : k === tomorrow ? tr('morgen {t} Uhr', { t }) : tr('{p0}, {t} Uhr', { p0: d.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' }), t });
	};
	const timeText = (r: Rule) => (r.end && r.action.kind !== 'start' ? `${timeLabel(r.start).replace(/ Uhr$/, '')} bis ${timeLabel(r.end)}` : timeLabel(r.start));
	const URLAUB = { immer: tr('Läuft immer'), pause: tr('Im Urlaub pausiert'), nur: tr('Nur im Urlaub') } as const;

	// ---------- Strompreis ----------
	let pc = $state<PriceConfig>({ quelle: 'aus', entity: '', aufschlag: 0, mwst: false });
	$effect(() => {
		pc = { ...data.preis.config };
	});
	let curPrice = $derived(priceAt(data.preis.slots, Date.now()));

	// ---------- Urlaubsmodus ----------
	let vac = $state<{ on: boolean; from?: string; to?: string }>({ on: false });
	$effect(() => {
		vac = { ...data.data.urlaub };
	});
	let vacNow = $derived(vacationActive(data.data.urlaub, new Date()));
</script>

<Head title={tr('Uhrwerk')} desc="Zeitpläne für Licht, Geräte und Szenen: z. B. Lampen abends gedimmt, Rasensprenger jeden 4. Samstag, Anwesenheit simulieren im Urlaub.">
	{#snippet actions()}
		<button class={BTN_PRIMARY} onclick={() => open(blank())}>{tr('Neuer Zeitplan')}</button>
	{/snippet}
</Head>

{#if form && 'error' in form && form.error}<p role="alert" class="mb-5 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr(form.error ?? '')}</p>{/if}
{#if form && 'ok' in form && form.ok}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr(String(form.ok))}</p>{/if}
{#if !data.haOk}<p role="status" class="mb-5 rounded-2xl bg-amber-300/10 px-4 py-3 text-amber-100">{tr('Home Assistant ist gerade nicht verbunden – fällige Zeitpläne werden nachgeholt, sobald die Verbindung steht (solange ihr Zeitfenster noch läuft).')}</p>{/if}

<!-- Urlaubsmodus -->
<section class="{PANEL} mb-6 grid gap-4 p-5 sm:p-6" aria-labelledby="h-urlaub">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<div>
			<h2 id="h-urlaub" class="flex items-center gap-2 text-lg font-semibold">
				{tr('Urlaubsmodus')}
				<span class="rounded-full px-2.5 py-0.5 text-xs font-medium {vacNow ? 'bg-glow/20 text-glow' : data.data.urlaub.on ? 'bg-white/10 text-white/80' : 'bg-white/10 text-muted'}">{tr(vacNow ? 'aktiv' : data.data.urlaub.on ? 'geplant' : 'aus')}</span>
			</h2>
			<p class={HINT}>{tr('Zeitpläne mit „Im Urlaub pausiert“ ruhen, „Nur im Urlaub“ laufen – auf Wunsch mit zufälligen Zeiten, damit das Haus bewohnt wirkt.')}</p>
		</div>
		<label class="flex min-h-11 items-center gap-3 text-sm font-medium">
			<input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" bind:checked={vac.on} onchange={() => post('urlaub', vac)} disabled={busy} />
			{tr('Urlaubsmodus an')}
		</label>
	</div>
	<div class="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
		<label class="grid gap-1 text-sm">{tr('Von (leer = sofort)')}<input type="date" class={FIELD} bind:value={vac.from} /></label>
		<label class="grid gap-1 text-sm">{tr('Bis (leer = bis ausgeschaltet)')}<input type="date" class={FIELD} bind:value={vac.to} /></label>
		<button class={BTN} disabled={busy} onclick={() => post('urlaub', vac)}>{tr('Zeitraum speichern')}</button>
	</div>
</section>

<!-- Liste -->
<section class="mb-6 grid gap-3" aria-label={tr('Zeitpläne')}>
	{#each data.data.rules as r (r.id)}
		{@const st = data.state[r.id]}
		<article class="{PANEL} flex flex-wrap items-center gap-4 p-4 sm:p-5 {r.enabled ? '' : 'opacity-60'}">
			<div class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/5 font-mono text-sm text-glow" aria-hidden="true">{r.start === "@billig" ? "€↓" : SUN.test(r.start) ? (r.start.startsWith("@auf") ? "☀↑" : "☀↓") : r.start}</div>
			<div class="min-w-0 flex-1">
				<h3 class="font-semibold">{r.name}</h3>
				<p class="text-sm text-white/80">{repeatText(r.repeat)} · {timeText(r)} · {r.entities.length === 1 ? name(r.entities[0]) : tr('{length} Geräte', { length: r.entities.length })} {actionText(r.action)}</p>
				<p class={HINT}>
					{r.enabled ? tr('Nächster Start: ') + fmtNext(nextRun(r, data.data.urlaub, new Date(), data.ort, data.preis.slots)) : tr('Pausiert')}
					{#if r.urlaub !== 'immer'} · {URLAUB[r.urlaub]}{/if}{#if r.zufall} · ±{r.zufall} {tr('min im Urlaub')}{/if}
					{#if st?.error}<span class="text-red-200"> {tr('· Letzter Fehler:')} {tr(st.error ?? '')}</span>{/if}
				</p>
			</div>
			<div class="flex flex-wrap gap-2">
				<label class="flex min-h-11 items-center gap-2 px-2 text-sm"><input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" checked={r.enabled} disabled={busy} onchange={(e) => post('toggle', { id: r.id, enabled: e.currentTarget.checked })} /> {tr('Aktiv')}</label>
				<button class={BTN} onclick={() => open(r)}>{tr('Bearbeiten')}</button>
			</div>
		</article>
	{:else}
		<div class="{PANEL} grid gap-4 p-6">
			<p class="text-white/80">{tr('Noch keine Zeitpläne. Starte mit einer Vorlage:')}</p>
			<div class="grid gap-2 sm:grid-cols-2">
				{#each TEMPLATES as t (t.label)}
					<button class="flex min-h-11 flex-col items-start rounded-2xl bg-white/5 px-4 py-3 text-left hover:bg-white/10" onclick={() => open(t.make())}>
						<span class="font-medium">{tr(t.label ?? '')}</span><span class={HINT}>{tr(t.hint ?? '')}</span>
					</button>
				{/each}
			</div>
		</div>
	{/each}
	{#if data.data.rules.length}
		<div class="flex flex-wrap gap-2 text-sm">
			<span class="self-center text-muted">{tr('Vorlagen:')}</span>
			{#each TEMPLATES as t (t.label)}<button class={BTN} title={tr(t.hint ?? '')} onclick={() => open(t.make())}>{tr(t.label ?? '')}</button>{/each}
		</div>
	{/if}
</section>

<!-- Bearbeiten -->
<!-- Strompreis -->
<section class="{PANEL} mb-6 grid gap-4 p-5 sm:p-6" aria-labelledby="h-preis">
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div>
			<h2 id="h-preis" class="text-lg font-semibold">{tr('Strompreis')}</h2>
			<p class={HINT}>{tr('Für „zur günstigsten Zeit“ und das Widget „Strompreis“. aWATTar liefert den Börsenpreis ohne Konto; mit Aufschlag und MwSt. kommst du nah an deinen echten Preis.')}</p>
		</div>
		{#if curPrice !== null}<div class="rounded-xl bg-white/5 px-3 py-2 text-right"><div class="text-xs text-muted">{tr('jetzt')}</div><div class="text-lg font-semibold tabular-nums">{curPrice.toLocaleString('de-DE', { maximumFractionDigits: 1 })} ct/kWh</div></div>{/if}
	</div>
	<div class="grid gap-3 sm:grid-cols-2">
		<label class="grid gap-1 text-sm">
			{tr('Quelle')}
			<select class={SELECT} bind:value={pc.quelle}>
				<option value="aus">{tr('Aus')}</option>
				<option value="awattar-de">{tr('Börsenpreis Deutschland (aWATTar)')}</option>
				<option value="awattar-at">{tr('Börsenpreis Österreich (aWATTar)')}</option>
				<option value="entity">{tr('Entität aus Home Assistant (Tibber, Nordpool, EPEX Spot …)')}</option>
			</select>
		</label>
		{#if pc.quelle === 'entity'}
			<div class="grid gap-1 text-sm">{tr('Preis-Entität (mit Preisliste in den Attributen)')}<EntityPicker value={pc.entity} domains={['sensor']} onpick={(id) => (pc.entity = id)} /></div>
		{/if}
	</div>
	{#if pc.quelle !== 'aus'}
		<div class="flex flex-wrap items-end gap-4">
			<label class="grid gap-1 text-sm">{tr('Aufschlag ct/kWh')}<input type="number" step="0.1" class="{FIELD} w-32" bind:value={pc.aufschlag} /></label>
			<label class="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" bind:checked={pc.mwst} /> {tr('19 % MwSt. dazurechnen')}</label>
		</div>
		<p class={HINT}>{tr('Bei Tibber und Nordpool stecken Aufschlag und Steuern meist schon im Preis – dann 0 und ohne MwSt. Beim reinen Börsenpreis typisch ca. 15–20 ct Aufschlag + MwSt.')}</p>
	{/if}
	{#if data.preis.error}<p class="text-sm text-amber-100">{tr(data.preis.error ?? '')}</p>{/if}
	<div><button class={BTN} disabled={busy} onclick={() => post('strompreis', pc)}>{tr('Strompreis speichern')}</button></div>
</section>

{#if edit}
	<section bind:this={editEl} class="{PANEL} grid scroll-mt-6 gap-5 p-5 sm:p-6" aria-labelledby="h-edit">
		<h2 id="h-edit" class="text-lg font-semibold">{edit.id ? tr('Zeitplan bearbeiten') : tr('Neuer Zeitplan')}</h2>

		<label class="grid gap-1 text-sm">{tr('Name')}<input class={FIELD} bind:value={edit.name} placeholder={tr('z. B. Abendlicht Wohnzimmer')} /></label>

		<div class="grid gap-2">
			<span class="text-sm">{tr('Geräte')}</span>
			{#if edit.entities.length}
				<ul class="flex flex-wrap gap-2">
					{#each edit.entities as id (id)}
						<li class="flex min-h-11 items-center gap-2 rounded-xl bg-white/10 py-1 pr-1 pl-3 text-sm">
							{name(id)}
							<button type="button" class="grid h-9 w-9 place-items-center rounded-lg hover:bg-white/10" aria-label="{name(id)} entfernen" onclick={() => edit && (edit.entities = edit.entities.filter((x) => x !== id))}>×</button>
						</li>
					{/each}
				</ul>
			{/if}
			<EntityPicker domains={DOMAINS} onpick={(id) => edit && id && !edit.entities.includes(id) && (edit.entities = [...edit.entities, id])} />
			{#if data.tablets.length}
				<div class="flex flex-wrap items-center gap-2">
					<span class="text-xs text-muted">{tr('Tablets:')}</span>
					{#each [{ id: 'alle', name: tr('Alle') }, ...data.tablets] as t (t.id)}
						{@const key = 'tablet:' + t.id}
						<button type="button" class="min-h-11 rounded-xl px-3 text-sm {edit.entities.includes(key) ? 'bg-glow text-night' : 'bg-white/10'}" aria-pressed={edit.entities.includes(key)} onclick={() => edit && (edit.entities = edit.entities.includes(key) ? edit.entities.filter((x) => x !== key) : [...edit.entities, key])}>{t.name}</button>
					{/each}
				</div>
			{/if}
			<p class={HINT}>{tr('Lampen, Schalter, Steckdosen, Ventile, Rollos, Szenen und Skripte – oder Tablets (Bildschirm an/aus, Helligkeit, Seite zeigen, Nachricht). Mehrere möglich.')}</p>
		</div>

		<div class="grid gap-3 sm:grid-cols-2">
			<label class="grid gap-1 text-sm">
				{tr('Was passiert?')}
				<select class={SELECT} value={edit.action.kind} onchange={(e) => { if (!edit) return; const v = e.currentTarget.value; edit.action = v === 'licht' ? { kind: 'licht', brightness: 50 } : v === 'seite' ? { kind: 'seite', page: data.pages[0]?.slug ?? '' } : v === 'nachricht' ? { kind: 'nachricht', text: '' } : { kind: v as 'an' }; }}>
					<option value="an">{tr('Einschalten – am Ende aus')}</option>
					<option value="licht">{tr('Licht auf Helligkeit – am Ende aus')}</option>
					<option value="aus">{tr('Ausschalten – am Ende wieder an')}</option>
					<option value="start">{tr('Szene/Skript starten (kein Ende)')}</option>
					{#if hasTablets}<option value="seite">{tr('Tablet: Seite zeigen – am Ende zurück')}</option><option value="nachricht">{tr('Tablet: Nachricht einblenden')}</option>{/if}
				</select>
			</label>
			{#if edit.action.kind === 'seite'}
				<label class="grid gap-1 text-sm">{tr('Seite')}<select class={SELECT} bind:value={edit.action.page}>{#each data.pages as p (p.slug)}<option value={p.slug}>{p.title}</option>{/each}</select></label>
			{:else if edit.action.kind === 'nachricht'}
				<label class="grid gap-1 text-sm">{tr('Text')}<input class={FIELD} bind:value={edit.action.text} maxlength="200" placeholder={tr('z. B. Zeit fürs Bett!')} /></label>
			{/if}
			{#if edit.action.kind === 'licht'}
				<label class="grid gap-1 text-sm">{tr('Helligkeit')} {edit.action.brightness} %<input type="range" min="1" max="100" step="1" bind:value={edit.action.brightness} class="min-h-11" /></label>
			{/if}
		</div>
		{#if edit.action.kind === 'licht' && edit.entities.length && !hasLights}<p class="text-sm text-amber-100">{tr('Helligkeit wirkt nur bei Lampen – die übrigen Geräte werden einfach eingeschaltet.')}</p>{/if}
		{#if onlyScenes && edit.action.kind !== 'start'}<p class="text-sm text-amber-100">{tr('Szenen und Skripte werden nur gestartet – wähle „Szene/Skript starten“.')}</p>{/if}

		<label class="flex min-h-11 items-center gap-3 text-sm">
			<input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" checked={edit.start === '@billig'} onchange={(e) => edit && (e.currentTarget.checked ? ((edit.start = tr('@billig')), (edit.billig ??= { dauer: 120, von: '10:00', bis: '18:00' })) : (edit.start = '19:00'))} />
			{tr('Zur günstigsten Strompreis-Zeit laufen lassen')}
		</label>
		{#if edit.start === '@billig' && edit.billig}
			<div class="grid gap-3 sm:grid-cols-3">
				<label class="grid gap-1 text-sm">
					{tr('Dauer')}
					<select class={SELECT} bind:value={edit.billig.dauer}>
						{#each [[30, tr('30 Minuten')], [60, tr('1 Stunde')], [90, tr('1½ Stunden')], [120, tr('2 Stunden')], [180, tr('3 Stunden')], [240, tr('4 Stunden')], [360, tr('6 Stunden')]] as [v, l] (v)}<option value={v}>{l}</option>{/each}
					</select>
				</label>
				<label class="grid gap-1 text-sm">{tr('Frühestens')}<input type="time" class={FIELD} bind:value={edit.billig.von} /></label>
				<label class="grid gap-1 text-sm">{tr('Spätestens fertig')}<input type="time" class={FIELD} bind:value={edit.billig.bis} /></label>
			</div>
			<p class={HINT}>
				{tr('ViuCore sucht in diesem Zeitraum die billigsten')} {edit.billig.dauer} {tr('Minuten (über Mitternacht möglich, z. B. 22:00–06:00). Sind die Preise noch nicht bekannt (für morgen meist erst ab 13 Uhr), startet es am Anfang des Zeitraums.')}
				{#if data.preis.config.quelle === 'aus'}<b class="text-amber-100"> {tr('Unten erst eine Strompreis-Quelle einrichten.')}</b>{/if}
			</p>
		{:else}
			<div class="grid gap-3 sm:grid-cols-2">
				<TimeField label={tr('Beginn')} bind:value={edit.start} />
				{#if edit.action.kind !== 'start'}
					<TimeField label={tr('Ende')} optional bind:value={edit.end} />
				{/if}
			</div>
		{/if}

		<fieldset class="grid gap-3">
			<legend class="mb-2 text-sm">{tr('Wiederholen')}</legend>
			<div class="grid grid-cols-2 gap-1 rounded-xl bg-black/20 p-1 text-sm sm:grid-cols-4" role="group" aria-label={tr('Art der Wiederholung')}>
				{#each [['tage', tr('Wochentage')], ['monat', tr('Im Monat')], ['intervall', tr('Alle n Tage')], ['einmal', tr('Einmalig')]] as [k, l] (k)}
					<button type="button" class="min-h-11 rounded-lg {edit.repeat.kind === k ? 'bg-white/15 font-medium' : 'text-white/70'}" aria-pressed={edit.repeat.kind === k} onclick={() => setRepeat(k as 'tage')}>{l}</button>
				{/each}
			</div>
			{#if edit.repeat.kind === 'tage'}
				<div class="flex flex-wrap gap-2" role="group" aria-label={tr('Wochentage')}>
					{#each [1, 2, 3, 4, 5, 6, 0] as d (d)}
						<button type="button" class="h-11 w-11 rounded-xl text-sm font-medium {edit.repeat.days.includes(d) ? 'bg-glow text-night' : 'bg-white/10 text-white/80'}" aria-pressed={edit.repeat.days.includes(d)} aria-label={WEEKDAYS_LONG[d]} onclick={() => toggleDay(d)}>{WEEKDAYS[d]}</button>
					{/each}
				</div>
			{:else if edit.repeat.kind === 'monat'}
				<div class="flex flex-wrap items-center gap-2 text-sm">
					{tr('Jeden')}
					<select class={SELECT} bind:value={edit.repeat.nth}>
						{#each [[1, '1.'], [2, '2.'], [3, '3.'], [4, '4.'], [5, '5.'], [-1, 'letzten']] as [v, l] (v)}<option value={v}>{l}</option>{/each}
					</select>
					<select class={SELECT} bind:value={edit.repeat.weekday}>
						{#each [1, 2, 3, 4, 5, 6, 0] as d (d)}<option value={d}>{WEEKDAYS_LONG[d]}</option>{/each}
					</select>
					{tr('im Monat')}
				</div>
			{:else if edit.repeat.kind === 'intervall'}
				<div class="flex flex-wrap items-center gap-2 text-sm">
					{tr('Alle')} <input type="number" min="1" max="365" class="{FIELD} w-24" bind:value={edit.repeat.every} /> {tr('Tage, ab')}
					<input type="date" class={FIELD} bind:value={edit.repeat.from} />
				</div>
			{:else}
				<label class="flex flex-wrap items-center gap-2 text-sm">{tr('Am')} <input type="date" class={FIELD} bind:value={edit.repeat.date} /></label>
			{/if}
		</fieldset>

		<fieldset class="grid gap-3">
			<legend class="mb-2 text-sm">{tr('Im Urlaub')}</legend>
			<div class="grid grid-cols-1 gap-1 rounded-xl bg-black/20 p-1 text-sm sm:grid-cols-3" role="group" aria-label={tr('Verhalten im Urlaub')}>
				{#each Object.entries(URLAUB) as [k, l] (k)}
					<button type="button" class="min-h-11 rounded-lg {edit.urlaub === k ? 'bg-white/15 font-medium' : 'text-white/70'}" aria-pressed={edit.urlaub === k} onclick={() => edit && (edit.urlaub = k as 'immer')}>{l}</button>
				{/each}
			</div>
			{#if edit.urlaub !== 'pause'}
				<label class="flex flex-wrap items-center gap-2 text-sm">
					{tr('Im Urlaub Zeiten zufällig verschieben um ±')}
					<select class={SELECT} bind:value={edit.zufall}>
						{#each [0, 10, 20, 30, 45] as m (m)}<option value={m}>{m === 0 ? 'nicht' : m + ' min'}</option>{/each}
					</select>
				</label>
			{/if}
		</fieldset>

		<label class="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" bind:checked={edit.enabled} /> {tr('Zeitplan aktiv')}</label>

		<div class="flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
			<button class={BTN_PRIMARY} disabled={busy} onclick={save}>{tr('Speichern')}</button>
			<button class={BTN} onclick={() => (edit = null)}>{tr('Abbrechen')}</button>
			{#if edit.id}
				<span class="mx-2 h-6 w-px bg-white/10" aria-hidden="true"></span>
				<button class={BTN} disabled={busy} title={tr('Schaltet die Geräte jetzt wirklich')} onclick={() => edit && post('probe', { id: edit.id, phase: 'start' })}>{tr('Beginn jetzt ausprobieren')}</button>
				{#if edit.end && edit.action.kind !== 'start'}<button class={BTN} disabled={busy} onclick={() => edit && post('probe', { id: edit.id, phase: 'end' })}>{tr('Ende jetzt ausprobieren')}</button>{/if}
				<button class="{BTN_DANGER} ml-auto" disabled={busy} onclick={async () => edit && confirm(tr('„{name}“ löschen?', { name: edit.name })) && (await post('del', edit.id)) && (edit = null)}>{tr('Löschen')}</button>
			{/if}
		</div>
	</section>
{/if}
