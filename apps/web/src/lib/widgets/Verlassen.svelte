<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Haus verlassen: zeigt, was noch offen oder an ist. Ein Tipp öffnet die Liste; „Ausschalten & los“ schaltet die
	// gewählten Lichter/Geräte aus, startet auf Wunsch ein Skript/eine Szene und schärft die Alarmanlage.
	// Fenster, Türen, Tore und Schlösser werden nur angezeigt – ViuCore schließt oder verriegelt nichts selbst.
	import { fade } from 'svelte/transition';
	import { useLive } from '#lib/live.svelte.ts';
	import { ausschluss, ausgeschlossen, istLicht, istOffenKandidat } from '#lib/topliste.ts';
	import type { HaState } from '#lib/types.ts';
	import { ICONS, nameOf, since } from './util';

	let props: Record<string, unknown> & { title?: string; auto?: string; lichter?: string; exclude?: string; alarmEntity?: string; aktionEntity?: string } = $props();
	const live = useLive();

	const EXTRA = [1, 2, 3, 4, 5, 6, 7, 8];
	const AUS: Record<string, string> = { light: 'turn_off', switch: 'turn_off', fan: 'turn_off', input_boolean: 'turn_off', media_player: 'media_pause' };
	const OFFEN = ['on', 'open', 'opening', 'closing', 'unlocked', 'unlocking', 'jammed', 'tilted', 'offen'];

	let weg = $derived(ausschluss(props.exclude));
	let extra = $derived(EXTRA.map((i) => String(props[`extra${i}Entity`] ?? '')).filter(Boolean));
	let kandidaten = $derived.by(() => {
		const ids = new Set(extra);
		for (const s of live.states.values()) {
			if (ausgeschlossen(weg, s.entity_id, nameOf(s))) continue;
			if (props.auto !== 'nein' && istOffenKandidat(s)) ids.add(s.entity_id);
			if (props.lichter === 'alle' && istLicht(s)) ids.add(s.entity_id);
		}
		return [...ids].map((id) => live.get(id)).filter((s): s is HaState => !!s && !['unavailable', 'unknown'].includes(s.state));
	});

	type Zeile = { id: string; name: string; text: string; schaltbar: boolean };
	const istAn = (s: HaState) => (s.entity_id.startsWith('media_player.') ? s.state === 'playing' : s.state === 'on');
	let offen = $derived(
		kandidaten
			.filter((s) => !AUS[s.entity_id.split('.')[0]] && OFFEN.includes(s.state.toLowerCase()))
			.map((s): Zeile => {
				const schloss = s.entity_id.startsWith('lock.');
				return { id: s.entity_id, name: nameOf(s, s.entity_id.split('.')[1]), text: schloss ? tr('nicht abgeschlossen') : since(s.last_changed).replace(/^seit /, tr('offen seit ')), schaltbar: false };
			})
	);
	let an = $derived(
		kandidaten
			.filter((s) => AUS[s.entity_id.split('.')[0]] && istAn(s))
			.map((s): Zeile => ({ id: s.entity_id, name: nameOf(s, s.entity_id.split('.')[1]), text: s.entity_id.startsWith('media_player.') ? tr('spielt') : tr('an'), schaltbar: true }))
	);

	let alarm = $derived(props.alarmEntity ? live.get(String(props.alarmEntity)) : undefined);
	let alarmScharf = $derived(!!alarm && alarm.state.startsWith('armed'));
	let aktion = $derived(props.aktionEntity ? live.get(String(props.aktionEntity)) : undefined);
	let titel = $derived(props.title || tr('Haus verlassen'));
	let bereit = $derived(!offen.length && !an.length);

	let dialog = $state(false);
	let abwahl = $state<Record<string, boolean>>({});
	let alarmAn = $state(true);
	let aktionAn = $state(true);
	let busy = $state(false);
	let ergebnis = $state<{ ok: boolean; text: string } | null>(null);

	function oeffnen() {
		abwahl = {};
		alarmAn = true;
		aktionAn = true;
		ergebnis = null;
		dialog = true;
	}

	let auszuschalten = $derived(an.filter((z) => !abwahl[z.id]));
	let tutWas = $derived(auszuschalten.length > 0 || (!!alarm && !alarmScharf && alarmAn) || (!!aktion && aktionAn));

	async function los() {
		busy = true;
		const fehler: string[] = [];
		const ruf = async (domain: string, service: string, id: string, name: string) => {
			try {
				await live.call(domain, service, { entity_id: id });
			} catch (e) {
				const m = (e as Error).message;
				if (m !== 'Abgebrochen') fehler.push(`${name}: ${m}`);
				else fehler.push(tr('{name}: abgebrochen', { name }));
			}
		};
		for (const z of auszuschalten) {
			const dom = z.id.split('.')[0];
			await ruf(dom, AUS[dom], z.id, z.name);
		}
		if (aktion && aktionAn) {
			const dom = aktion.entity_id.split('.')[0];
			await ruf(dom, dom === 'button' || dom === 'input_button' ? 'press' : 'turn_on', aktion.entity_id, nameOf(aktion));
		}
		if (alarm && !alarmScharf && alarmAn) await ruf('alarm_control_panel', 'alarm_arm_away', alarm.entity_id, nameOf(alarm));
		busy = false;
		ergebnis = fehler.length ? { ok: false, text: fehler.join(' · ') } : { ok: true, text: tr('Alles erledigt – bis später!') };
		if (!fehler.length) setTimeout(() => (dialog = false), 2500);
	}
</script>

<button type="button" class="wd-card flex h-full w-full flex-col gap-3 overflow-hidden p-4 text-left" style="--s:{bereit ? '#8FF0C4' : '#FFB878'}" onclick={oeffnen}>
	<div class="flex items-center gap-3">
		<span class="wd-orb is-on grid h-12 w-12 shrink-0 place-items-center" style="--wd-c:var(--s)">
			<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="rgba(15,12,25,.8)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={ICONS.tuer} /></svg>
		</span>
		<div class="min-w-0 flex-1">
			<div class="wd-sub truncate text-[13px]">{titel}</div>
			<div class="wd-ink text-[22px] leading-tight font-semibold" style="color:var(--s)">
				{#if bereit}{tr('Alles bereit')}{:else}{[offen.length ? tr('{n} offen', { n: offen.length }) : '', an.length ? tr('{n} an', { n: an.length }) : ''].filter(Boolean).join(' · ')}{/if}
			</div>
		</div>
	</div>
	<ul class="flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden">
		{#each [...offen, ...an] as z (z.id)}
			<li class="wd-well flex items-center gap-3 rounded-xl px-3 py-2" class:hot={!z.schaltbar}>
				<span class="wd-label min-w-0 flex-1 truncate text-[15px]">{z.name}</span>
				<span class="shrink-0 text-[12px] {z.schaltbar ? 'wd-sub' : 'wd-ink text-[#FFB878]'}">{z.text}</span>
			</li>
		{/each}
	</ul>
	<div class="wd-btn is-on w-full rounded-xl py-2.5 text-center text-[15px] font-semibold" style="--wd-c:var(--s)">{tr('Los geht’s')}</div>
</button>

{#if dialog}
	<!-- fixed: deckt die ganze Seite ab (Bezug ist die skalierte Bühne) -->
	<div transition:fade={{ duration: 150 }} class="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4" role="dialog" aria-modal="true" aria-labelledby="verlassen-titel">
		<div class="karte wd-card flex max-h-full w-full max-w-lg flex-col gap-4 overflow-y-auto p-6">
			<p id="verlassen-titel" class="wd-ink text-xl font-semibold">{titel}</p>

			{#if ergebnis}
				<p class="text-[15px] {ergebnis.ok ? 'text-[#8FF0C4]' : 'text-[#FF8A8A]'}" role="status">{ergebnis.text}</p>
			{:else}
				{#if offen.length}
					<section class="flex flex-col gap-1.5">
						<p class="wd-sub text-[13px]">{tr('Noch offen – bitte selbst prüfen')}</p>
						{#each offen as z (z.id)}
							<div class="wd-well hot flex items-center gap-3 rounded-xl px-3 py-2">
								<span class="wd-label min-w-0 flex-1 truncate text-[15px]">{z.name}</span>
								<span class="shrink-0 text-[12px] text-[#FFB878]">{z.text}</span>
							</div>
						{/each}
					</section>
				{/if}
				{#if an.length}
					<section class="flex flex-col gap-1.5">
						<p class="wd-sub text-[13px]">{tr('Wird ausgeschaltet')}</p>
						{#each an as z (z.id)}
							<label class="wd-well flex items-center gap-3 rounded-xl px-3 py-2">
								<input type="checkbox" class="h-5 w-5" style="accent-color:#8FF0C4" checked={!abwahl[z.id]} onchange={(e) => (abwahl = { ...abwahl, [z.id]: !e.currentTarget.checked })} />
								<span class="wd-label min-w-0 flex-1 truncate text-[15px]">{z.name}</span>
								<span class="wd-sub shrink-0 text-[12px]">{z.text}</span>
							</label>
						{/each}
					</section>
				{/if}
				{#if aktion || (alarm && !alarmScharf)}
					<section class="flex flex-col gap-1.5">
						{#if aktion}
							<label class="wd-well flex items-center gap-3 rounded-xl px-3 py-2">
								<input type="checkbox" class="h-5 w-5" style="accent-color:#8FF0C4" bind:checked={aktionAn} />
								<span class="wd-label min-w-0 flex-1 truncate text-[15px]">{tr('Starten: {name}', { name: nameOf(aktion) })}</span>
							</label>
						{/if}
						{#if alarm && !alarmScharf}
							<label class="wd-well flex items-center gap-3 rounded-xl px-3 py-2">
								<input type="checkbox" class="h-5 w-5" style="accent-color:#8FF0C4" bind:checked={alarmAn} />
								<span class="wd-label min-w-0 flex-1 truncate text-[15px]">{tr('Alarmanlage scharf schalten (abwesend)')}</span>
							</label>
						{/if}
					</section>
				{/if}
				{#if bereit && !aktion && !(alarm && !alarmScharf)}
					<p class="text-[15px] text-[#8FF0C4]">{tr('Alles zu und aus – schönen Tag!')}</p>
				{/if}
			{/if}

			<div class="flex gap-3">
				<button type="button" class="wd-btn flex-1 rounded-xl py-3 text-[15px]" onclick={() => (dialog = false)}>{ergebnis ? tr('Schließen') : tr('Abbrechen')}</button>
				{#if !ergebnis && tutWas}
					<button type="button" class="wd-btn is-on flex-[2] rounded-xl py-3 text-[15px] font-semibold" style="--wd-c:#8FF0C4" disabled={busy} onclick={los}>
						{busy ? tr('Läuft …') : tr('Ausschalten & los')}
					</button>
				{/if}
			</div>
		</div>
	</div>
{/if}

<style>
	/* Glas-Karte auf deckendem Grund – sonst scheint die Seite durch */
	.karte {
		background: #14162c;
		box-shadow: 0 24px 60px rgba(0, 0, 0, 0.5);
	}
	:global(.wd-hell) .karte {
		background: #f3f4f9;
	}
	.hot {
		box-shadow: inset 3px 0 0 #ffb878;
	}
</style>
