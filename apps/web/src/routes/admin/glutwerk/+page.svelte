<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Glutwerk: Speicher für Grill-Zeitpläne mit Rezept; der aktive erscheint in allen Glutwerk-Widgets
	import { applyAction, deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { PageProps } from './$types';
	import EntityPicker from '#lib/editor/EntityPicker.svelte';
	import Head from '#lib/admin/Head.svelte';
	import { PANEL, BTN, BTN_PRIMARY, BTN_DANGER, FIELD, SELECT, HINT } from '#lib/admin/ui.ts';
	import KiInterview from './KiInterview.svelte';
	import ManuellInterview from './ManuellInterview.svelte';
	import PlanListe from './PlanListe.svelte';
	import { VORLAGE, aufZiel, sollText, parseSoll, mitSpanne, kernZiel, SPANNE_MAX, KERN_SPANNE_MAX, FUEHLER_MAX, mitZeit, zielOk, type Glutwerk, type Schritt } from '#lib/glutwerk.ts';

	let { data, form }: PageProps = $props();
	let plan = $state<Glutwerk | null>(null);
	let editEl = $state<HTMLElement | null>(null);
	let busy = $state(false);
	let ungespeichert = $state(false); // Vorschlag der KI, noch nicht im Speicher
	let ziel = $state({ datum: '', zeit: '18:00' });
	let gewaehltId = $state('');
	let interview: KiInterview | undefined = $state();
	// svelte-ignore state_referenced_locally
	let warn = $state(structuredClone(data.warnung));
	let warnOffen = $state(false);
	// svelte-ignore state_referenced_locally
	let kammern = $state(structuredClone(data.kammern));
	let kammernOffen = $state(false);
	const KAMMER_A = ['a'] as const, KAMMER_AB = ['a', 'b'] as const;
	/** Anzahl der Kernfühler einer Kammer ändern: vorhandene behalten, neue leer anhängen */
	function setzeFuehler(ort: 'a' | 'b', n: number) {
		const hier = kammern.fuehler.filter((f) => f.ort === ort).slice(0, n);
		while (hier.length < n) hier.push({ ort, name: '', typ: 'kabel', entity: '', garraum: '', akku: '', ziel: 0, spanne: 0 });
		kammern.fuehler = [...kammern.fuehler.filter((f) => f.ort !== ort), ...hier];
	}
	let fuehler = $derived<('kammerA' | 'kammerB')[]>(data.kammern.anzahl === 1 ? ['kammerA'] : ['kammerA', 'kammerB']);
	let handys = $derived([...data.handys, ...warn.handys.filter((h) => !data.handys.some((x) => x.id === h)).map((id) => ({ id, name: id.slice(11).replaceAll('_', ' ') }))]);
	let kiOffen = $state(false);
	let kiLaeuft = $state(false);
	let kiFehler = $state('');
	let manuell: ManuellInterview | undefined = $state();
	let manuellOffen = $state(false);
	let manuellFehler = $state('');

	// nach dem Ende des Testlaufs den Knopf wieder freigeben
	$effect(() => {
		if (!data.test) return;
		const t = setTimeout(invalidateAll, data.test.dauer - data.test.vergangen + 500);
		return () => clearTimeout(t);
	});

	let kiFertig = $state.raw<Glutwerk | null>(null); // fertig, während ein anderer Plan bearbeitet wird
	const geaendert = () => !!plan && (ungespeichert || JSON.stringify(plan) !== stand);
	function zeigeVorschlag(p: Glutwerk) {
		kiFertig = null;
		open(p);
		ungespeichert = true;
	}
	async function kiFragen(frage: unknown) {
		kiLaeuft = true;
		kiFehler = '';
		try {
			const r = (await post('ki', frage)) as { vorschlag?: Glutwerk } | null;
			if (r?.vorschlag) {
				kiOffen = false;
				interview?.zuruecksetzen();
				if (geaendert() || manuellOffen) kiFertig = r.vorschlag;
				else zeigeVorschlag(r.vorschlag);
			} else kiFehler = form && 'error' in form && form.error ? String(form.error) : 'Die KI hat nicht geantwortet. Bitte noch einmal versuchen.';
		} catch {
			busy = false;
			kiFehler = 'Die KI hat nicht geantwortet. Bitte noch einmal versuchen.';
		} finally {
			kiLaeuft = false;
		}
	}
	function manuellStarten() {
		if (geaendert() && !confirm(tr('Änderungen verwerfen?'))) return;
		plan = null;
		ungespeichert = false;
		manuellFehler = '';
		manuellOffen = true;
	}
	async function manuellSpeichern(p: Glutwerk) {
		manuellFehler = '';
		let r: { id?: string } | null = null;
		try {
			r = await post('save', p);
		} catch {
			busy = false;
		}
		if (!r?.id) return void (manuellFehler = form && 'error' in form && form.error ? String(form.error) : 'Der Plan konnte nicht gespeichert werden. Bitte noch einmal versuchen.');
		gewaehltId = r.id;
		manuellOffen = false;
		manuell?.zuruecksetzen();
	}
	/** Angaben aus dem Interview oder das Beispiel ungespeichert im Editor öffnen */
	function imEditor(p: Glutwerk) {
		manuellOffen = false;
		open(p);
		stand = ''; // gilt als geändert, bis gespeichert ist
	}
	function umrechnen() {
		if (plan && zielOk(ziel.datum, ziel.zeit)) plan = { ...plan, ...aufZiel($state.snapshot(plan.schritte), ziel.datum, ziel.zeit) };
	}
	let tage = $derived(plan ? mitZeit({ ...plan, datum: plan.datum || '2026-01-01' }).map((s) => s.tag) : []);
	// links steht der gewählte Plan, sonst der aktive, sonst der zuletzt bearbeitete
	let wahl = $derived(
		data.plaene.find((p) => p.id === gewaehltId) ?? data.plaene.find((p) => p.id === data.aktiv) ?? data.plaene.toSorted((a, b) => (data.stat[b.id]?.geaendert ?? 0) - (data.stat[a.id]?.geaendert ?? 0))[0] ?? null
	);

	async function post(action: string, payload: unknown): Promise<{ id?: string } | null> {
		busy = action !== 'ki'; // die KI braucht Minuten, der Rest bleibt solange bedienbar
		const fd = new FormData();
		fd.set('json', JSON.stringify(payload));
		const res = await fetch('?/' + action, { method: 'POST', body: fd, headers: { 'x-sveltekit-action': 'true' } });
		const result = deserialize(await res.text());
		await applyAction(result);
		await invalidateAll();
		busy = false;
		return result.type === 'success' ? ((result.data ?? {}) as { id?: string }) : null;
	}
	let stand = ''; // zum Erkennen ungespeicherter Änderungen
	function zurueck() {
		if (geaendert() && !confirm(tr('Änderungen verwerfen?'))) return;
		plan = null;
		ungespeichert = false;
	}
	function open(p: Glutwerk) {
		plan = structuredClone(p);
		stand = JSON.stringify(p);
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
		if (p) {
			gewaehltId = p.id;
			open(p);
		}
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

<Head title={tr('Glutwerk')} desc="Speicher für lange Grilltage: jeder Plan mit Rezept, Uhrzeiten und Solltemperaturen für bis zu zwei Kammern. Der aktive Plan erscheint in den Glutwerk-Widgets.">
	{#snippet actions()}
		<button class={BTN_PRIMARY} aria-haspopup="dialog" onclick={() => (kiOffen = true)}>{kiLaeuft ? tr('Die KI plant …') : tr('KI-Plan')}</button>
		<button class={BTN} aria-haspopup="dialog" onclick={manuellStarten}>{tr('Manueller Plan')}</button>
		<button class={BTN} aria-expanded={kammernOffen} onclick={() => (kammernOffen = !kammernOffen)}>{tr('Grill einrichten')}</button>
		<button class={BTN} aria-expanded={warnOffen} onclick={() => (warnOffen = !warnOffen)}>{tr('Warnungen aufs Handy')}{data.warnung.an ? ' · ' + tr('an') : ''}</button>
	{/snippet}
</Head>

{#if form && 'error' in form && form.error}<p role="alert" class="mb-5 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr(String(form.error))}</p>{/if}
{#if form && 'ok' in form && form.ok}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr(String(form.ok))}</p>{/if}

<KiInterview bind:this={interview} bind:offen={kiOffen} ki={data.ki} aufgaben={data.kiAufgaben} laeuft={kiLaeuft} fehler={kiFehler} fragen={kiFragen} />

<ManuellInterview bind:this={manuell} bind:offen={manuellOffen} kammern={data.kammern} {busy} fehler={manuellFehler} speichern={manuellSpeichern} editor={(p) => (imEditor(p), manuell?.zuruecksetzen())} beispiel={() => imEditor({ ...VORLAGE, kammerA: data.kammern.kammerA, kammerB: data.kammern.kammerB })} />

{#if kiFertig}
	{@const v = kiFertig}
	<p role="status" class="mb-5 flex flex-wrap items-center gap-3 rounded-2xl bg-glow/15 px-4 py-3">{tr('Der KI-Plan „{name}“ ist fertig.', { name: v.name })}<button class={BTN} onclick={() => (!geaendert() || confirm(tr('Änderungen verwerfen?'))) && zeigeVorschlag(v)}>{tr('Öffnen')}</button></p>
{/if}
{#if data.manuell}
	<p class="mb-5 flex flex-wrap items-center gap-3 rounded-2xl bg-glow/15 px-4 py-3">{tr('Am Tablet läuft der manuelle Modus. Der aktive Plan ruht solange.')}<button class={BTN} disabled={busy} onclick={() => post('manuellende', null)}>{tr('Beenden')}</button></p>
{/if}
{#if kammernOffen}
	<form class="{PANEL} mb-6 grid gap-5 p-5 sm:grid-cols-2 sm:p-6" onsubmit={(e) => (e.preventDefault(), post('kammern', kammern))}>
		<div class="sm:col-span-2">
			<h2 class="text-lg font-semibold">{tr('Grill einrichten')}</h2>
			<p class={HINT}>{tr('Gilt für alle Pläne, den manuellen Modus, die Widgets und die Warnungen aufs Handy.')}</p>
		</div>
		<fieldset class="text-sm sm:col-span-2">
			<legend class="mb-1">{tr('Anzahl der Kammern')}</legend>
			<div class="flex flex-wrap gap-x-6">{#each [1, 2] as const as n (n)}<label class="flex min-h-11 items-center gap-2"><input type="radio" value={n} bind:group={kammern.anzahl} />{n === 1 ? tr('Eine Kammer') : tr('Zwei Kammern')}</label>{/each}</div>
		</fieldset>
		<label class="grid gap-1 text-sm">{kammern.anzahl === 1 ? tr('Name der Kammer') : tr('Name der Kammer 1')}<input class="{FIELD} w-full min-w-0" bind:value={kammern.kammerA} maxlength="30" required /></label>
		{#if kammern.anzahl === 2}<label class="grid gap-1 text-sm">{tr('Name der Kammer 2')}<input class="{FIELD} w-full min-w-0" bind:value={kammern.kammerB} maxlength="30" required /></label>{/if}
		<label class="grid gap-1 text-sm sm:col-start-1">{tr('Sollbereich {name} (± °C)', { name: kammern.kammerA })}<input type="number" min="0" max={SPANNE_MAX} class="{FIELD} w-full min-w-0" bind:value={kammern.spanneA} required /></label>
		{#if kammern.anzahl === 2}<label class="grid gap-1 text-sm">{tr('Sollbereich {name} (± °C)', { name: kammern.kammerB })}<input type="number" min="0" max={SPANNE_MAX} class="{FIELD} w-full min-w-0" bind:value={kammern.spanneB} required /></label>{/if}
		<p class="{HINT} sm:col-span-2">{tr('Aus 150 °C wird bei ± 10 der Bereich 140–160 °C. Eingetragene Bereiche wie 110-120 bleiben. 0 zeigt feste Werte.')}</p>
		<label class="flex min-h-11 items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" bind:checked={kammern.komma} />{tr('Temperaturen mit einer Kommastelle anzeigen')}</label>
		{#each kammern.anzahl === 1 ? KAMMER_A : KAMMER_AB as ort (ort)}
			{@const feld = ort === 'a' ? 'sensorA' : 'sensorB'}
			<div class="grid min-w-0 grid-cols-1 content-start gap-1 text-sm">{tr('Temperaturfühler {name}', { name: ort === 'a' ? kammern.kammerA : kammern.kammerB })}
				<EntityPicker value={kammern[feld]} domains={['sensor', 'input_number', 'number']} onpick={(id) => (kammern[feld] = id)} />
			</div>
		{/each}
		<p class="{HINT} sm:col-span-2">{tr('Damit kann ein Rezept am Tablet auf die Solltemperatur warten, und der Rand blinkt bei Überhitzung.')}</p>
		<fieldset class="grid gap-3 border-t border-[var(--vc-line)] pt-4 text-sm sm:col-span-2 sm:grid-cols-2">
			<legend class="sr-only">{tr('Roter Rand am Tablet')}</legend>
			<label class="flex min-h-11 items-center gap-2 font-medium sm:col-span-2"><input type="checkbox" bind:checked={kammern.rand} />{tr('Tablet blinkt am Rand rot, wenn eine Kammer zu heiß ist')}</label>
			{#if kammern.rand}
				<label class="grid gap-1">{tr('Ab so viel über dem Sollbereich (°C)')}<input type="number" min="0" max="80" class="{FIELD} w-full min-w-0" bind:value={kammern.randGrad} required /></label>
				<div class="self-end"><button type="button" class={BTN} disabled={busy} onclick={() => post('randtest', null)}>{tr('Am Tablet testen')}</button></div>
				<p class="{HINT} sm:col-span-2">{tr('Gilt für alle Tablets mit einer Glutwerk-Kachel, auf jeder Seite. Nach dem Senken der Temperatur bleiben 30 Minuten zum Abkühlen.')}</p>
			{/if}
		</fieldset>
		<div class="border-t border-[var(--vc-line)] pt-4 sm:col-span-2">
			<h3 class="font-medium">{tr('Kerntemperaturfühler')}</h3>
			<p class={HINT}>{tr('Kabellose Fühler messen oft zwei Bereiche: den Kern an der Spitze und den Garraum am Griff. Dann beide Sensoren wählen.')}</p>
			<p class={HINT}>{tr('Erscheinen in der Kachel ihrer Kammer. Mit Zieltemperatur meldet sich auch das Handy, sobald sie erreicht ist und die Warnungen eingeschaltet sind.')}</p>
			<p class={HINT}>{tr('Mit Bereich gilt der Kern ab der unteren Grenze als fertig und über der oberen als zu heiß.')}</p>
		</div>
		{#each kammern.anzahl === 1 ? KAMMER_A : KAMMER_AB as ort (ort)}
			{@const hier = kammern.fuehler.filter((f) => f.ort === ort)}
			{@const kammer = ort === 'a' ? kammern.kammerA : kammern.kammerB}
			<fieldset class="grid min-w-0 gap-3 text-sm sm:col-span-2">
				<legend class="mb-1 font-medium">{kammer}</legend>
				<label class="flex min-h-11 items-center gap-3">{tr('Anzahl der Fühler')}<select class={SELECT} aria-label="{kammer}: {tr('Anzahl der Fühler')}" value={hier.length} onchange={(e) => setzeFuehler(ort, Number(e.currentTarget.value))}>{#each Array(FUEHLER_MAX + 1) as _, n (n)}<option value={n}>{n}</option>{/each}</select></label>
				{#each hier as f, i (f)}
					<div class="grid gap-3 border-t border-[var(--vc-line)] pt-3 sm:grid-cols-2 items-start lg:grid-cols-[minmax(0,1fr)_11.5rem_minmax(0,1.6fr)_7rem]">
						<label class="grid gap-1">{tr('Name')}<input class="{FIELD} w-full min-w-0" bind:value={f.name} maxlength="30" placeholder={tr('Fühler {n}', { n: i + 1 })} /></label>
						<label class="grid gap-1">{tr('Typ')}<select class="{SELECT} w-full min-w-0" bind:value={f.typ}><option value="kabel">{tr('Kabelgebunden')}</option><option value="funk">{tr('Kabellos')}</option></select></label>
						<div class="grid min-w-0 grid-cols-1 gap-1">{tr('Sensor Kern (Spitze)')}<EntityPicker value={f.entity} domains={['sensor', 'input_number', 'number']} onpick={(id) => (f.entity = id)} /></div>
						<div class="grid grid-cols-2 gap-3 lg:grid-cols-1">
							<label class="grid gap-1">{tr('Ziel (°C)')}<input type="number" min="40" max="110" class="{FIELD} w-full min-w-0" value={f.ziel || ''} oninput={(e) => (f.ziel = Number(e.currentTarget.value))} placeholder="–" /></label>
							<label class="grid gap-1">{tr('Bereich (±)')}<input type="number" min="0" max={KERN_SPANNE_MAX} class="{FIELD} w-full min-w-0" value={f.spanne ?? 0} oninput={(e) => (f.spanne = Number(e.currentTarget.value))} /></label>
						</div>
						<div class="grid min-w-0 grid-cols-1 gap-1 sm:col-span-2 lg:col-span-1 lg:col-start-3">
							{tr('Sensor Garraum (Griff, optional)')}
							<EntityPicker value={f.garraum ?? ''} domains={['sensor', 'input_number', 'number']} onpick={(id) => (f.garraum = id)} />
						</div>
						{#if f.typ === 'funk'}
							<div class="grid min-w-0 grid-cols-1 gap-1 sm:col-span-2 lg:col-span-1 lg:col-start-3">
								{tr('Sensor Akku (%, optional)')}
								<EntityPicker value={f.akku ?? ''} domains={['sensor', 'input_number', 'number']} onpick={(id) => (f.akku = id)} />
								<p class={HINT}>{tr('Die Restlaufzeit wird nach etwa 35 Minuten Betrieb aus dem Verlauf geschätzt.')}</p>
							</div>
						{/if}
					</div>
				{/each}
			</fieldset>
		{/each}
		<div class="sm:col-span-2"><button class={BTN_PRIMARY} disabled={busy}>{tr('Speichern')}</button></div>
	</form>
{/if}
{#if warnOffen}
	<form class="{PANEL} mb-6 grid gap-5 p-5 sm:p-6 lg:grid-cols-2" onsubmit={(e) => (e.preventDefault(), post('warnung', warn))}>
		<div class="lg:col-span-2">
			<h2 class="text-lg font-semibold">{tr('Temperaturwarnungen aufs Handy')}</h2>
			<p class={HINT}>{tr('Kommt als Push über die Home-Assistant-App, auch unterwegs. Kammern werden nur überwacht, solange der aktive Plan einen Sollwert vorgibt. Nach jedem neuen Sollwert bleiben 30 Minuten zum Aufheizen.')}</p>
		</div>
		<fieldset class="grid content-start gap-2 text-sm lg:col-span-2">
			<legend class="mb-1 font-medium">{tr('Handys')}</legend>
			<div class="flex flex-wrap gap-x-6 gap-y-2">
				{#each handys as h (h.id)}<label class="flex min-h-11 items-center gap-2"><input type="checkbox" value={h.id} bind:group={warn.handys} />{h.name}</label>
				{:else}<p class={HINT}>{tr('Kein Handy gefunden. Bitte die Home-Assistant-App auf dem Handy anmelden und Benachrichtigungen erlauben.')}</p>{/each}
			</div>
		</fieldset>
		{#each fuehler as k (k)}
			<div class="grid content-start gap-1 text-sm">{tr('Temperatur {name}', { name: data.kammern[k] })}
				<EntityPicker value={warn[k]} domains={['sensor', 'input_number', 'number']} onpick={(id) => (warn[k] = id)} />
				{#if warn[k]}<div><button type="button" class={BTN} onclick={() => (warn[k] = '')}>{tr('Nicht überwachen')}</button></div>{/if}
			</div>
		{/each}
		<label class="grid gap-1 text-sm">{tr('Warnen ab Abweichung (°C)')}<input type="number" min="3" max="80" class="{FIELD} w-full min-w-0" bind:value={warn.grad} required /></label>
		<label class="grid gap-1 text-sm">{tr('Wenn sie so lange besteht (Minuten)')}<input type="number" min="1" max="60" class="{FIELD} w-full min-w-0" bind:value={warn.minuten} required /></label>
		<div class="grid gap-1 lg:col-span-2">
			<h3 class="text-sm font-medium">{tr('Kerntemperatur erreicht')}</h3>
			{#if data.warnung.kern.length}<ul class="text-sm">{#each data.warnung.kern as k (k.entity)}<li>{k.name}: {kernZiel(k)} °C</li>{/each}</ul>{/if}
			<p class={HINT}>{tr('Gemeldet wird jeder Kernfühler mit Sensor und Zieltemperatur. Beides stellst du unter „Grill einrichten“ ein.')}</p>
		</div>
		<label class="flex min-h-11 items-center gap-2 text-sm font-medium lg:col-span-2"><input type="checkbox" bind:checked={warn.an} />{tr('Warnungen eingeschaltet')}</label>
		<div class="flex flex-wrap items-center gap-2 lg:col-span-2">
			<button class={BTN_PRIMARY} disabled={busy}>{tr('Speichern')}</button>
			<button type="button" class={BTN} disabled={busy || !warn.handys.length} onclick={() => post('warntest', warn.handys)}>{tr('Testnachricht senden')}</button>
		</div>
	</form>
{/if}

{#if !plan}
<div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
<div class="grid gap-3">
	{#if wahl}
		{@const p = wahl}
		<article class="{PANEL} grid gap-5 p-5 sm:p-6">
			<div>
				<h2 class="text-xl font-semibold">{p.name}{#if p.id === data.aktiv}<span class="ml-2 rounded-full bg-mint/15 px-2.5 py-1 align-middle text-xs font-medium text-mint">{tr('Aktiv')}</span>{/if}</h2>
				<p class="text-sm text-muted">{p.datum ? tag(p.datum) : tr('Ohne Datum')} · {tr('{n} Schritte', { n: p.schritte.length })}{p.portionen ? ` · ${p.portionen}` : ''}</p>
			</div>
			<div class="flex flex-wrap gap-2">
				{#if p.id === data.aktiv}
					<button class={BTN} disabled={busy} onclick={() => post('aktiv', '')}>{tr('Deaktivieren')}</button>
				{:else}
					<button class={BTN_PRIMARY} disabled={busy} onclick={() => post('aktiv', p.id)}>{tr('Aktivieren')}</button>
				{/if}
				<button class={BTN} onclick={() => open(p)}>{tr('Bearbeiten')}</button>
				{#if p.zutaten}<button class={BTN} disabled={busy} onclick={() => post('einkauf', p.id)}>{tr('Auf den Einkaufszettel')}</button>{/if}
				<button class={BTN} disabled={busy} onclick={() => post('test', data.test?.id === p.id ? '' : p.id)}>{data.test?.id === p.id ? tr('Testlauf beenden') : tr('Testlauf')}</button>
			</div>
			<div class="grid gap-6 border-t border-[var(--vc-line)] pt-5 {p.zutaten ? 'md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]' : ''}">
				<section>
					<h3 class="mb-2 text-sm font-semibold">{tr('Ablauf')}</h3>
					<ol class="grid gap-2.5 text-sm">
						{#each p.schritte as s, i (i)}
							{@const soll = parseSoll(s.ort ? mitSpanne(s.soll, data.spannen[s.ort]) : s.soll)}
							<li class="grid grid-cols-[3rem_minmax(0,1fr)] gap-3">
								<span class="font-medium tabular-nums">{s.zeit}</span>
								<span>{s.text}<span class="block text-xs text-muted">{s.ort === 'a' ? p.kammerA : s.ort === 'b' ? p.kammerB : s.wo}{soll ? ` · ${sollText(soll)}` : soll === null ? ` · ${tr('aus')}` : ''}</span></span>
							</li>
						{:else}<li class="text-muted">{tr('Noch keine Schritte.')}</li>{/each}
					</ol>
				</section>
				{#if p.zutaten}
					<section>
						<h3 class="mb-2 text-sm font-semibold">{tr('Zutaten')}</h3>
						<ul class="grid gap-1.5 text-sm">{#each p.zutaten.split('\n') as z, i (i)}<li>{z}</li>{/each}</ul>
					</section>
				{/if}
			</div>
			<div class="flex flex-wrap gap-2 border-t border-[var(--vc-line)] pt-4">
				<button class={BTN} disabled={busy} onclick={() => mitPlan('kopie', p.id)}>{tr('Kopieren')}</button>
				<button class={BTN_DANGER} disabled={busy} onclick={() => loeschen(p)}>{tr('Löschen')}</button>
			</div>
		</article>
	{:else}
		<div class="{PANEL} grid justify-items-start gap-2 p-6">
			<h2 class="text-lg font-semibold">{tr('Noch kein Plan gespeichert')}</h2>
			<p class="text-sm text-muted">{tr('Beim KI-Plan beantwortest du ein paar Fragen und bekommst Rezept und Zeitplan. Beim manuellen Plan führt dich ein Fenster durch alle Angaben, und du trägst sie selbst ein.')}</p>
		</div>
	{/if}
	{#if data.test}<p class="rounded-2xl bg-glow/15 px-4 py-3 text-sm">{tr('Testlauf: Die Glutwerk-Widgets spielen den ganzen Plan in {n} Minuten mit erfundenen Temperaturen ab. Es wird nichts geschaltet, danach erscheinen wieder die echten Werte.', { n: data.test.dauer / 60_000 })}</p>{/if}
	{#if data.aktiv}
		{#if data.sichtbar.length}<p class={HINT}>{tr('Der aktive Plan ist zu sehen auf: {geraete}', { geraete: data.sichtbar.join(', ') })}</p>
		{:else}<p class="rounded-2xl bg-amber-300/15 px-4 py-3 text-sm">{tr('Der aktive Plan ist noch auf keinem Gerät zu sehen. Lege unter „Seiten“ ein Glutwerk-Widget auf eine Seite, die ein Gerät anzeigt.')}</p>{/if}
	{/if}
	{#if data.offen}<p class={HINT}>{tr('Einkaufszettel: {n} offen. Auf dem Handy über das Widget „Einkaufszettel“, in der Android-App auch ohne Verbindung.', { n: data.offen })}</p>{/if}
</div>
<div class="grid min-w-0 gap-4">
{#if data.grundFehlt.length}
	<section class="{PANEL} grid gap-2 p-4">
		<h2 class="text-sm font-semibold">{tr('Grundrezepte')}</h2>
		<p class={HINT}>{data.grundFehlt.join(', ')}</p>
		<div><button class={BTN} disabled={busy} onclick={() => post('grund', null)}>{tr('Hinzufügen')}</button></div>
	</section>
{/if}
<PlanListe plaene={data.plaene} stat={data.stat} aktiv={data.aktiv} gewaehlt={wahl?.id ?? ''} waehle={(p) => (gewaehltId = p.id)} favorit={(p) => post('favorit', { id: p.id, an: !data.stat[p.id]?.favorit })} />
</div>
</div>
{/if}

{#if plan}
	<div bind:this={editEl} class="grid scroll-mt-6 gap-6">
		<div class="flex flex-wrap items-center gap-3">
			<button class={BTN} onclick={zurueck}>{tr('← Zur Übersicht')}</button>
			<h2 class="text-lg font-semibold">{plan.id ? tr('Plan bearbeiten') : ungespeichert ? tr('KI-Plan') : tr('Manueller Plan')}</h2>
		</div>
		{#if ungespeichert}<p class="rounded-2xl bg-glow/15 px-4 py-3">{tr('Vorschlag der KI, noch nicht gespeichert. Bitte Mengen, Zeiten und Kerntemperaturen prüfen.')}</p>{/if}
		<section class="{PANEL} grid gap-4 p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
			<label class="grid gap-1 text-sm">{tr('Name')}<input class="{FIELD} w-full min-w-0" bind:value={plan.name} maxlength="60" placeholder={tr('z. B. Pulled Pork')} /></label>
			<label class="grid gap-1 text-sm">{tr('Datum')}<input type="date" class="{FIELD} w-full min-w-0" bind:value={plan.datum} /></label>
			<label class="grid gap-1 text-sm">{tr('Portionen')}<input class="{FIELD} w-full min-w-0" bind:value={plan.portionen} maxlength="40" placeholder={tr('z. B. 10 Personen')} /></label>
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
						<option value="a">{data.kammern.kammerA}</option>
						{#if data.kammern.anzahl === 2 || s.ort === 'b'}<option value="b">{data.kammern.kammerB}</option>{/if}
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
			<button class={BTN} onclick={zurueck}>{tr('Schließen')}</button>
		</div>
	</div>
{/if}
