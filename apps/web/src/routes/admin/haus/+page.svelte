<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Haus & Netzwerk: Übersicht + Foto-Assistent (Fotos/Luftbilder → KI-Vorschlag → Rückfragen → 3D-Vorschau → Übernehmen)
	import { goto } from '$app/navigation';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import { PANEL, BTN, BTN_PRIMARY, FIELD, SELECT, HINT } from '#lib/admin/ui.ts';
	import View3D from '#lib/house/View3D.svelte';
	import { asRoof, buildModel, defaultOpenings, SIDES, SIDE_LABEL, type Facts, type AerialHints, type Openings, type Side } from '#lib/house/build.ts';
	import type { HouseModel } from '#lib/house/model.ts';

	let { data }: PageProps = $props();

	type Survey = {
		housePhotos: string[];
		aerials: string[];
		floors: number;
		basement: boolean;
		attic: boolean;
		roof: string;
		street: string;
		houseW: number | null;
		houseD: number | null;
		plotW: number | null;
		plotD: number | null;
		pv: boolean;
		pvModules: number | null;
		notes: string;
	};
	const blank: Survey = { housePhotos: [], aerials: [], floors: 2, basement: false, attic: false, roof: '', street: 'S', houseW: null, houseD: null, plotW: null, plotD: null, pv: false, pvModules: null, notes: '' };
	// svelte-ignore state_referenced_locally
	let survey = $state<Survey>({ ...blank, ...((data.draft?.survey as Partial<Survey>) ?? {}) });
	let step = $state(0);
	let busy = $state(false);
	let error = $state('');
	// svelte-ignore state_referenced_locally
	let ai = $state(data.ai[0]?.id ?? '');

	// ---------- Bilder ----------
	async function shrink(file: File, max = 2000): Promise<Blob> {
		const img = await createImageBitmap(file);
		const k = Math.min(1, max / Math.max(img.width, img.height));
		const c = document.createElement('canvas');
		c.width = Math.round(img.width * k);
		c.height = Math.round(img.height * k);
		c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
		return new Promise((res) => c.toBlob((b) => res(b!), 'image/jpeg', 0.85));
	}
	async function add(e: Event, kind: 'housePhotos' | 'aerials') {
		const input = e.currentTarget as HTMLInputElement;
		const files = [...(input.files ?? [])].slice(0, 4);
		busy = true;
		error = '';
		try {
			for (const f of files) {
				const r = await fetch('/api/house/upload', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: await shrink(f) });
				if (!r.ok) throw new Error(await r.text());
				survey[kind] = [...survey[kind], (await r.json()).file];
			}
			saveDraft();
		} catch (err) {
			error = tr('Hochladen fehlgeschlagen: ') + (err as Error).message;
		} finally {
			busy = false;
			input.value = '';
		}
	}
	const saveDraft = () => fetch('/api/house/draft', { method: tr('PUT'), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ survey: $state.snapshot(survey) }) });

	// ---------- Auswertung ----------
	let facts = $state<Facts | null>(null);
	let conf = $state<Record<string, number>>({});
	let questions = $state<{ key: string; question: string }[]>([]);
	let notes = $state('');
	let hints = $state<AerialHints | null>(null);

	function fromForm(): Facts {
		const w = survey.houseW ?? 11;
		const d = survey.houseD ?? 9;
		const pw = survey.plotW ?? Math.round(w + 14);
		const pd = survey.plotD ?? Math.round(d + 22);
		const n = survey.pvModules ?? 0;
		return {
			width: w,
			depth: d,
			floors: survey.floors,
			floorHeight: 2.8,
			basement: survey.basement,
			attic: survey.attic,
			roofType: asRoof(survey.roof || 'sattel'),
			pitch: 38,
			ridge: 'x',
			plotW: pw,
			plotD: pd,
			houseX: Math.round((pw - w) / 2),
			houseZ: 6,
			pv: survey.pv,
			pvSide: 0,
			pvRows: n ? Math.min(3, Math.ceil(n / 8)) : 2,
			pvCols: n ? Math.ceil(n / Math.min(3, Math.ceil(n / 8))) : 6,
			openings: defaultOpenings(w, d, survey.floors)
		};
	}
	/** Fenster-Angaben der KI auf die Formularstruktur bringen (fehlende Seiten = Schätzung) */
	function aiOpenings(p: { windows?: { side: string; perFloor: number[]; w?: number; h?: number }[] | null; frontDoor?: string | null; terrace?: { side: string; count: number } | null }, f: Facts): Openings {
		const o = defaultOpenings(f.width, f.depth, f.floors);
		const isSide = (s: unknown): s is Side => SIDES.includes(s as Side);
		for (const w of p.windows ?? []) {
			const t = o.windows.find((x) => x.side === w.side);
			if (!t || !Array.isArray(w.perFloor)) continue;
			t.perFloor = t.perFloor.map((v, i) => (Number.isFinite(w.perFloor[i]) ? Math.max(0, Math.round(w.perFloor[i])) : v));
			if (w.w && w.w > 0.3) t.w = Math.round(w.w * 100) / 100;
			if (w.h && w.h > 0.3) t.h = Math.round(w.h * 100) / 100;
		}
		if (p.frontDoor === null) o.frontDoor = '';
		else if (isSide(p.frontDoor)) o.frontDoor = p.frontDoor;
		if (p.terrace === null) o.terrace = { side: '', count: 0, w: 2 };
		else if (p.terrace && isSide(p.terrace.side)) o.terrace = { side: p.terrace.side, count: Math.max(0, Math.round(p.terrace.count || 1)), w: 2 };
		return o;
	}
	/** Anzahl Geschosse geändert → Fenster-Spalten anpassen */
	$effect(() => {
		const f = facts;
		if (!f?.openings) return;
		const n = Math.max(1, Math.round(f.floors));
		for (const w of f.openings.windows) if (w.perFloor.length !== n) w.perFloor = Array.from({ length: n }, (_, i) => w.perFloor[i] ?? w.perFloor.at(-1) ?? 0);
	});
	const FLOOR_SHORT = ['EG', 'OG', tr('2. OG'), tr('3. OG')];
	function withoutAi() {
		facts = fromForm();
		conf = {};
		questions = [];
		hints = null;
		notes = tr('Ohne KI: Werte aus deinen Angaben, Rest geschätzt. Bitte prüfen.');
		step = 3;
	}
	async function analyze() {
		busy = true;
		error = '';
		try {
			const r = await fetch('/api/house/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ survey: $state.snapshot(survey), entity: ai }) });
			if (!r.ok) throw new Error((await r.text()).replace(/^.*"message":"([^"]+)".*$/, '$1'));
			const p = await r.json();
			const base = fromForm();
			const n = (v: unknown, fb: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : fb);
			facts = {
				width: survey.houseW ?? n(p.house?.width, base.width),
				depth: survey.houseD ?? n(p.house?.depth, base.depth),
				floors: Math.round(n(p.house?.floors, base.floors)),
				floorHeight: n(p.house?.floorHeight, 2.8),
				basement: p.house?.basement ?? base.basement,
				attic: p.house?.attic ?? base.attic,
				roofType: asRoof(survey.roof || p.house?.roof?.type),
				pitch: n(p.house?.roof?.pitch, 38),
				ridge: p.house?.roof?.ridge === 'z' ? 'z' : 'x',
				plotW: survey.plotW ?? n(p.plot?.width, base.plotW),
				plotD: survey.plotD ?? n(p.plot?.depth, base.plotD),
				houseX: n(p.plot?.houseX, base.houseX),
				houseZ: n(p.plot?.houseZ, base.houseZ),
				pv: !!p.pv || survey.pv,
				pvSide: Number(p.pv?.side ?? 0) || 0,
				pvRows: Math.round(n(p.pv?.rows, base.pvRows)),
				pvCols: Math.round(n(p.pv?.cols, base.pvCols))
			};
			facts.openings = aiOpenings(p, facts);
			if (['links', 'rechts', 'beide'].includes(p.attached)) facts.attached = p.attached;
			conf = p.confidence ?? {};
			// vom Besitzer angegebene Maße sind sicher
			for (const [k, v] of [['house.width', survey.houseW], ['house.depth', survey.houseD], ['plot.width', survey.plotW], ['plot.depth', survey.plotD]] as const) if (v) conf[k] = 1;
			questions = (p.questions ?? []).filter((q: { key: string }) => (conf[q.key] ?? 0) < 1);
			hints = p.aerial ?? null;
			notes = p.notes ?? '';
			step = 3;
		} catch (err) {
			error = (err as Error).message;
		} finally {
			busy = false;
		}
	}

	// Frage-Schlüssel → Feld
	const KEYS: Record<string, keyof Facts> = { 'house.width': 'width', 'house.depth': 'depth', 'house.floors': 'floors', 'house.floorHeight': 'floorHeight', 'house.roof.pitch': 'pitch', 'plot.width': 'plotW', 'plot.depth': 'plotD', 'plot.houseX': 'houseX', 'plot.houseZ': 'houseZ' };
	const LABEL: [keyof Facts, string, string][] = [
		['width', tr('Hausbreite (m)'), 'house.width'],
		['depth', tr('Haustiefe (m)'), 'house.depth'],
		['floors', tr('Vollgeschosse'), 'house.floors'],
		['floorHeight', tr('Geschosshöhe (m)'), tr('house.floorHeight')],
		['pitch', tr('Dachneigung (°)'), 'house.roof.pitch'],
		['plotW', tr('Grundstück Breite (m)'), 'plot.width'],
		['plotD', tr('Grundstück Tiefe (m)'), 'plot.depth'],
		['houseX', tr('Abstand Haus links (m)'), tr('plot.houseX')],
		['houseZ', tr('Abstand Haus vorne (m)'), tr('plot.houseZ')]
	];

	// ---------- Vorschau ----------
	let aerialSize = $state<[number, number] | null>(null);
	$effect(() => {
		const f = survey.aerials[0];
		if (!f) return void (aerialSize = null);
		const i = new Image();
		i.onload = () => (aerialSize = [i.naturalWidth, i.naturalHeight]);
		i.src = `/api/house/file/${f}`;
	});
	let preview = $derived.by((): HouseModel | null => {
		if (!facts) return null;
		const f = $state.snapshot(facts) as Facts;
		const a = survey.aerials[0] && aerialSize ? { url: `/api/house/file/${survey.aerials[0]}`, w: aerialSize[0], h: aerialSize[1], hints: $state.snapshot(hints) as AerialHints | null } : undefined;
		return buildModel(f, a);
	});

	async function apply() {
		if (!preview) return;
		if (data.summary && !confirm(tr('Das vorhandene Hausmodell (mit Wänden, Lampen und Netzwerkgeräten) wird ersetzt. Fortfahren?'))) return;
		busy = true;
		try {
			const r = await fetch('/api/house', { method: tr('PUT'), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(preview) });
			if (!r.ok) throw new Error(await r.text());
			goto('/haus');
		} catch (err) {
			error = tr('Speichern fehlgeschlagen: ') + (err as Error).message;
			busy = false;
		}
	}
	const STEPS = [tr('Bilder'), tr('Angaben'), tr('Auswerten'), tr('Maße prüfen'), tr('Vorschau')];
	const date = (t: number) => new Date(t).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
</script>

<Head title={tr('Haus & Netzwerk')} desc="Dein Haus in 3D: Etagen, Wände, Dach, Garten, PV, Lampen und das WLAN-Mesh – für die Widgets „Haus 3D“, „WLAN-Mesh 3D“ und „Netzwerkgeräte“." />

<section class="{PANEL} mb-6 flex flex-wrap items-center gap-4 p-5 sm:p-6">
	<div class="min-w-0 flex-1">
		{#if data.summary}
			<h2 class="text-lg font-semibold">{data.summary.name}</h2>
			<p class={HINT}>{data.summary.floors} {tr('Etagen ·')} {data.summary.walls} {tr('Innenwände ·')} {data.summary.lamps} {tr('Lampen ·')} {data.summary.net} {tr('Netzwerkgeräte ·')} {data.summary.pv} {tr('PV-Module · geändert')} {date(data.summary.updated)}</p>
		{:else}
			<h2 class="text-lg font-semibold">{tr('Noch kein Hausmodell')}</h2>
			<p class={HINT}>{tr('Starte mit dem Foto-Assistenten unten oder zeichne direkt im Editor.')}</p>
		{/if}
	</div>
	<a href="/haus" class={BTN_PRIMARY}>{tr('Editor öffnen')}</a>
</section>

<section class="{PANEL} grid gap-5 p-5 sm:p-6" aria-labelledby="h-as">
	<div>
		<h2 id="h-as" class="text-lg font-semibold">{tr('Foto-Assistent')}</h2>
		<p class={HINT}>{tr('Lade Fotos vom Haus und ein Luftbild vom Grundstück hoch (z. B. Screenshot aus einem Kartendienst). Eine KI in Home Assistant schätzt daraus Maße, Etagen, Dach und PV. Was sie nicht sicher erkennt, fragen wir dich – danach siehst du den Vorschlag in 3D.')}</p>
	</div>
	<ol class="flex flex-wrap gap-2 text-sm" aria-label={tr('Schritte')}>
		{#each STEPS as s, i (s)}
			<li><button class="rounded-full px-3 py-1 {step === i ? 'bg-glow font-semibold text-night' : i < step ? 'bg-white/15' : 'bg-white/5 text-white/60'}" onclick={() => i <= step && (step = i)} disabled={i > step}>{i + 1}. {s}</button></li>
		{/each}
	</ol>
	{#if error}<p role="alert" class="rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{error}</p>{/if}

	{#if step === 0}
		<div class="grid gap-5 md:grid-cols-2">
			{#each [['aerials', tr('Luftbild vom Grundstück'), tr('Möglichst senkrecht von oben, Norden oben, ganzes Grundstück sichtbar.')], ['housePhotos', tr('Fotos vom Haus'), tr('Von vorne und von der Seite, ganzes Haus mit Dach im Bild.')]] as [k, l, h] (k)}
				{@const kind = k as 'aerials' | 'housePhotos'}
				<div class="grid content-start gap-2">
					<h3 class="font-medium">{l}</h3>
					<p class={HINT}>{h}</p>
					<div class="flex flex-wrap gap-2">
						{#each survey[kind] as f (f)}
							<div class="relative">
								<img src="/api/house/file/{f}" alt="" class="h-28 w-36 rounded-xl object-cover" />
								<button class="absolute top-1 right-1 grid h-7 w-7 place-items-center rounded-full bg-black/70 text-sm" aria-label={tr('Bild entfernen')} onclick={() => ((survey[kind] = survey[kind].filter((x) => x !== f)), saveDraft())}>✕</button>
							</div>
						{/each}
						<label class="grid h-28 w-36 cursor-pointer place-items-center rounded-xl border border-dashed border-white/25 text-center text-sm text-white/70 hover:bg-white/5">
							{busy ? tr('Lädt …') : tr('+ Bild')}
							<input type="file" accept="image/*" multiple class="sr-only" onchange={(e) => add(e, kind)} disabled={busy} />
						</label>
					</div>
				</div>
			{/each}
		</div>
		<div class="flex gap-2"><button class={BTN_PRIMARY} onclick={() => (step = 1)}>{tr('Weiter')}</button></div>
	{:else if step === 1}
		<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			<label class="grid gap-1.5 text-sm">{tr('Vollgeschosse (ohne Keller/Dach)')}<input class={FIELD} type="number" min="1" max="6" bind:value={survey.floors} /></label>
			<label class="grid gap-1.5 text-sm">{tr('Dachform')}
				<select class={SELECT} bind:value={survey.roof}><option value="">{tr('Weiß nicht – KI schätzt')}</option><option value="sattel">{tr('Satteldach')}</option><option value="walm">{tr('Walmdach')}</option><option value="pult">{tr('Pultdach')}</option><option value="flach">{tr('Flachdach')}</option></select>
			</label>
			<label class="grid gap-1.5 text-sm">{tr('Straße liegt im')}
				<select class={SELECT} bind:value={survey.street}><option value="N">{tr('Norden')}</option><option value="O">{tr('Osten')}</option><option value="S">{tr('Süden')}</option><option value="W">{tr('Westen')}</option></select>
			</label>
			<label class="flex items-center gap-2 text-sm"><input type="checkbox" class="rounded" bind:checked={survey.basement} /> {tr('Keller vorhanden')}</label>
			<label class="flex items-center gap-2 text-sm"><input type="checkbox" class="rounded" bind:checked={survey.attic} /> {tr('Ausgebautes Dachgeschoss')}</label>
			<label class="flex items-center gap-2 text-sm"><input type="checkbox" class="rounded" bind:checked={survey.pv} /> {tr('PV-Anlage auf dem Dach')}</label>
			{#if survey.pv}<label class="grid gap-1.5 text-sm">{tr('Anzahl Module (falls bekannt)')}<input class={FIELD} type="number" min="1" bind:value={survey.pvModules} /></label>{/if}
		</div>
		<fieldset class="grid gap-3">
			<legend class="mb-2 text-sm font-medium">{tr('Bekannte Maße (optional, machen den Vorschlag genauer)')}</legend>
			<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
				<label class="grid gap-1.5 text-sm">{tr('Hausbreite (m)')}<input class={FIELD} type="number" step="0.01" bind:value={survey.houseW} placeholder="z. B. 11,5" /></label>
				<label class="grid gap-1.5 text-sm">{tr('Haustiefe (m)')}<input class={FIELD} type="number" step="0.01" bind:value={survey.houseD} /></label>
				<label class="grid gap-1.5 text-sm">{tr('Grundstück Breite (m)')}<input class={FIELD} type="number" step="0.1" bind:value={survey.plotW} /></label>
				<label class="grid gap-1.5 text-sm">{tr('Grundstück Tiefe (m)')}<input class={FIELD} type="number" step="0.1" bind:value={survey.plotD} /></label>
			</div>
		</fieldset>
		<label class="grid gap-1.5 text-sm">{tr('Hinweise für die KI')}<textarea class={FIELD} rows="2" bind:value={survey.notes} placeholder={tr('z. B. Garage links angebaut, Haus auf dem Luftbild ist das mit dem roten Dach')}></textarea></label>
		<div class="flex gap-2"><button class={BTN} onclick={() => (step = 0)}>{tr('Zurück')}</button><button class={BTN_PRIMARY} onclick={() => (saveDraft(), (step = 2))}>{tr('Weiter')}</button></div>
	{:else if step === 2}
		{#if data.ai.length}
			<label class="grid max-w-md gap-1.5 text-sm">{tr('KI in Home Assistant')}
				<select class={SELECT} bind:value={ai}>{#each data.ai as a (a.id)}<option value={a.id}>{a.name}</option>{/each}</select>
			</label>
			<p class={HINT}>{survey.aerials.length + survey.housePhotos.length} {tr('Bilder werden kurz in den Medienordner von Home Assistant gelegt, an die KI geschickt und danach wieder gelöscht. Das kann eine Minute dauern.')}</p>
			<div class="flex flex-wrap gap-2">
				<button class={BTN} onclick={() => (step = 1)}>{tr('Zurück')}</button>
				<button class={BTN_PRIMARY} onclick={analyze} disabled={busy || !(survey.aerials.length + survey.housePhotos.length)}>{busy ? tr('KI wertet aus …') : tr('Vorschlag erstellen')}</button>
				<button class={BTN} onclick={withoutAi} disabled={busy}>{tr('Ohne KI weiter')}</button>
			</div>
		{:else}
			<div class="rounded-2xl bg-white/5 p-4 text-sm">
				<p class="font-medium">{tr('In Home Assistant ist noch keine KI für Bilder eingerichtet.')}</p>
				<p class="mt-1 text-white/70">Einstellungen → Geräte &amp; Dienste → Integration hinzufügen → „Anthropic“ (Claude), „OpenAI“ oder „Google Generative AI“. Beim Einrichten „AI Task“ aktivieren. Danach diese Seite neu laden.</p>
			</div>
			<div class="flex gap-2"><button class={BTN} onclick={() => (step = 1)}>{tr('Zurück')}</button><button class={BTN_PRIMARY} onclick={withoutAi}>{tr('Ohne KI weiter (aus deinen Angaben)')}</button></div>
		{/if}
	{:else if step === 3 && facts}
		{#if notes}<p class="rounded-2xl bg-white/5 px-4 py-3 text-sm text-white/80">{notes}</p>{/if}
		{#if questions.length}
			<div class="grid gap-3 rounded-2xl border border-[#FFB878]/40 bg-[#FFB878]/5 p-4">
				<h3 class="font-medium text-[#FFB878]">{tr('Bitte kurz nachmessen')}</h3>
				{#each questions as q (q.key + q.question)}
					{@const k = KEYS[q.key]}
					<label class="grid gap-1.5 text-sm sm:grid-cols-[1fr_10rem] sm:items-center">
						<span>{q.question}</span>
						{#if k}<input class={FIELD} type="number" step="0.01" bind:value={facts[k] as number} onchange={() => (conf[q.key] = 1)} />{/if}
					</label>
				{/each}
			</div>
		{/if}
		<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{#each LABEL as [k, l, ck] (k)}
				{@const c = conf[ck]}
				<label class="grid gap-1.5 text-sm">
					<span class="flex items-center gap-2">{l}{#if c != null}<span class="rounded-full px-2 text-[11px] {c >= 0.8 ? 'bg-mint/15 text-mint' : c >= 0.6 ? 'bg-white/10' : 'bg-[#FFB878]/15 text-[#FFB878]'}">{c >= 1 ? 'gemessen' : c >= 0.8 ? 'sicher' : c >= 0.6 ? tr('ungefähr') : 'unsicher'}</span>{/if}</span>
					<input class={FIELD} type="number" step="0.01" bind:value={facts[k] as number} onchange={() => (conf[ck] = 1)} />
				</label>
			{/each}
			<label class="grid gap-1.5 text-sm">{tr('Dachform')}
				<select class={SELECT} bind:value={facts.roofType}><option value="sattel">{tr('Satteldach')}</option><option value="walm">{tr('Walmdach')}</option><option value="pult">{tr('Pultdach')}</option><option value="flach">{tr('Flachdach')}</option></select>
			</label>
			<label class="grid gap-1.5 text-sm">{tr('Haustyp')}
				<select class={SELECT} bind:value={facts.attached}>
					<option value="">{tr('Freistehend')}</option><option value="links">{tr('Doppelhaushälfte – links angebaut')}</option><option value="rechts">{tr('Doppelhaushälfte – rechts angebaut')}</option><option value="beide">{tr('Reihenmittelhaus')}</option>
				</select>
			</label>
			<label class="grid gap-1.5 text-sm">{tr('First verläuft')}
				<select class={SELECT} bind:value={facts.ridge}><option value="x">{tr('quer (links–rechts)')}</option><option value="z">{tr('längs (vorne–hinten)')}</option></select>
			</label>
			<div class="flex flex-wrap items-center gap-4 text-sm">
				<label class="flex items-center gap-2"><input type="checkbox" class="rounded" bind:checked={facts.basement} /> {tr('Keller')}</label>
				<label class="flex items-center gap-2"><input type="checkbox" class="rounded" bind:checked={facts.attic} /> {tr('Dachgeschoss')}</label>
				<label class="flex items-center gap-2"><input type="checkbox" class="rounded" bind:checked={facts.pv} /> PV</label>
			</div>
			{#if facts.pv}
				<label class="grid gap-1.5 text-sm">{tr('PV Reihen × Spalten')}
					<span class="flex gap-2"><input class="{FIELD} w-20" type="number" min="1" bind:value={facts.pvRows} /><input class="{FIELD} w-20" type="number" min="1" bind:value={facts.pvCols} /></span>
				</label>
			{/if}
		</div>
		<div class="grid gap-3 rounded-2xl bg-white/5 p-4">
			<h3 class="flex items-center gap-2 font-medium">Fenster & Türen{#if conf['windows'] != null}<span class="rounded-full px-2 text-[11px] {conf['windows'] >= 0.8 ? 'bg-mint/15 text-mint' : conf['windows'] >= 0.6 ? 'bg-white/10' : 'bg-[#FFB878]/15 text-[#FFB878]'}">{conf['windows'] >= 1 ? tr('geprüft') : conf['windows'] >= 0.8 ? tr('sicher gezählt') : conf['windows'] >= 0.6 ? tr('ungefähr') : 'unsicher'}</span>{/if}</h3>
			{#if facts.openings}
				{@const op = facts.openings}
				<div class="overflow-x-auto">
					<table class="w-full min-w-[520px] text-sm">
						<thead>
							<tr class="text-left text-xs text-white/60">
								<th class="py-1 pr-2 font-normal">{tr('Hausseite')}</th>
								{#each op.windows[0].perFloor as _, i (i)}<th class="px-1 font-normal">{tr('Fenster')} {FLOOR_SHORT[i] ?? i + '. Stock'}</th>{/each}
								<th class="px-1 font-normal">{tr('Breite (m)')}</th>
								<th class="px-1 font-normal">{tr('Höhe (m)')}</th>
							</tr>
						</thead>
						<tbody>
							{#each op.windows as w (w.side)}
								<tr>
									<td class="py-1 pr-2">{SIDE_LABEL[w.side]}</td>
									{#each w.perFloor as _, i (i)}<td class="px-1"><input class="{FIELD} w-16" type="number" min="0" step="1" bind:value={w.perFloor[i]} onchange={() => (conf['windows'] = 1)} /></td>{/each}
									<td class="px-1"><input class="{FIELD} w-20" type="number" min="0.3" step="0.05" bind:value={w.w} /></td>
									<td class="px-1"><input class="{FIELD} w-20" type="number" min="0.3" step="0.05" bind:value={w.h} /></td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
				<div class="grid gap-3 sm:grid-cols-3">
					<label class="grid gap-1.5 text-sm">{tr('Haustür')}
						<select class={SELECT} bind:value={op.frontDoor}><option value="">{tr('keine / nicht sichtbar')}</option>{#each SIDES as sd (sd)}<option value={sd}>{SIDE_LABEL[sd]}</option>{/each}</select>
					</label>
					<label class="grid gap-1.5 text-sm">{tr('Terrassentüren (EG)')}
						<select class={SELECT} bind:value={op.terrace.side}><option value="">{tr('keine')}</option>{#each SIDES as sd (sd)}<option value={sd}>{SIDE_LABEL[sd]}</option>{/each}</select>
					</label>
					<div class="grid grid-cols-2 gap-2">
						<label class="grid gap-1.5 text-sm">{tr('Anzahl')}<input class={FIELD} type="number" min="0" step="1" bind:value={op.terrace.count} disabled={!op.terrace.side} /></label>
						<label class="grid gap-1.5 text-sm">{tr('Breite (m)')}<input class={FIELD} type="number" min="0.8" step="0.1" bind:value={op.terrace.w} disabled={!op.terrace.side} /></label>
					</div>
				</div>
				<p class={HINT}>{tr('„Vorne“ ist die Straßenseite (im Plan unten). Türen kommen in die Mitte der Wand, die Fenster verteilen sich gleichmäßig daneben. Im Editor kannst du jedes Fenster danach einzeln verschieben und anpassen.')}</p>
			{/if}
		</div>
		<div class="flex gap-2"><button class={BTN} onclick={() => (step = 2)}>{tr('Zurück')}</button><button class={BTN_PRIMARY} onclick={() => (step = 4)}>{tr('Vorschau ansehen')}</button></div>
	{:else if step === 4 && preview}
		<div class="h-[420px] overflow-hidden rounded-2xl bg-black/30">
			<View3D model={preview} opts={{ mode: 'haus', interactive: true, autoRotate: true, fit: 'grundstueck' }} />
		</div>
		<p class={HINT}>{tr('Das ist ein vereinfachter Vorschlag: rechteckiges Haus, Grundstück')}{survey.aerials.length ? tr(' und Rasen aus dem Luftbild') : ''}{tr('. Innenwände, Lampen, Router und Access Points setzt du danach im Editor – das Luftbild liegt dort als Vorlage unter dem Plan.')}</p>
		<div class="flex gap-2"><button class={BTN} onclick={() => (step = 3)}>{tr('Maße ändern')}</button><button class={BTN_PRIMARY} onclick={apply} disabled={busy}>{tr('Übernehmen und im Editor öffnen')}</button></div>
	{/if}
</section>
