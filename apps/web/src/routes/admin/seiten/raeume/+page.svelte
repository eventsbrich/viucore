<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Seiten aus den Räumen von Home Assistant erzeugen
	import { applyAction, deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import { PANEL, BTN, BTN_PRIMARY, HINT } from '#lib/admin/ui.ts';

	let { data, form }: PageProps = $props();
	let busy = $state(false);
	let chosen = $state<string[]>([]);
	let overwrite = $state(false);
	$effect(() => {
		// vorausgewählt: Räume mit Geräten, die noch keine Seite haben
		chosen = data.rooms.filter((r) => !r.exists && (r.counts.licht || r.counts.rollo || r.counts.heizung || r.counts.medien || r.counts.klima)).map((r) => r.id);
	});
	const toggle = (id: string) => (chosen = chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);

	async function create() {
		busy = true;
		const fd = new FormData();
		fd.set('json', JSON.stringify({ ids: chosen, overwrite }));
		const res = await fetch('?/create', { method: 'POST', body: fd, headers: { 'x-sveltekit-action': 'true' } });
		await applyAction(deserialize(await res.text()));
		await invalidateAll();
		busy = false;
	}
	let floors = $derived([...new Set(data.rooms.map((r) => r.floor))]);
	// Etagen, die in Home Assistant nur „0“, „1“ … heißen, lesbar machen
	const floorName = (fl: string) => (!fl ? tr('Ohne Etage') : /^-?\d+$/.test(fl) ? (fl === '0' ? tr('Erdgeschoss') : Number(fl) < 0 ? tr('Keller') : `${fl}. Etage`) : fl);
	const parts = (c: { licht: number; rollo: number; heizung: number; medien: number; klima: boolean }) =>
		[c.licht && tr('{licht} Licht/Schalter', { licht: c.licht }), c.rollo && tr('{rollo} Rollo{p1}', { rollo: c.rollo, p1: c.rollo > 1 ? 's' : '' }), c.heizung && tr('{heizung} Thermostat{p1}', { heizung: c.heizung, p1: c.heizung > 1 ? 'e' : '' }), c.medien && tr('{medien} Medien', { medien: c.medien }), c.klima && tr('Raumklima')].filter(Boolean).join(' · ');
</script>

<Head title={tr('Seiten aus Räumen')} desc="ViuCore liest die Räume und Etagen aus Home Assistant und legt je Raum eine fertige Seite an – mit Licht, Rollos, Heizung, Medien und Raumklima. Danach im Editor nach Geschmack anpassen.">
	{#snippet actions()}<a class={BTN} href="/admin/seiten">{tr('Zurück zu den Seiten')}</a>{/snippet}
</Head>

{#if form && 'error' in form && form.error}<p role="alert" class="mb-5 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr(form.error ?? '')}</p>{/if}
{#if form && 'ok' in form && form.ok}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr(String(form.ok))} <a href="/admin/seiten" class="underline">{tr('Zu den Seiten')}</a></p>{/if}
{#if data.error}<p role="alert" class="mb-5 rounded-2xl bg-amber-300/10 px-4 py-3 text-amber-100">{tr(data.error ?? '')}</p>{/if}

{#if data.rooms.length}
	<section class="{PANEL} grid gap-5 p-5 sm:p-6" aria-label={tr('Räume')}>
		{#each floors as fl (fl)}
			<div class="grid gap-2">
				<h2 class="text-sm font-semibold tracking-[2px] text-muted uppercase">{floorName(fl)}</h2>
				<ul class="grid gap-2 sm:grid-cols-2">
					{#each data.rooms.filter((r) => r.floor === fl) as r (r.id)}
						{@const sum = parts(r.counts)}
						<li>
							<label class="flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl bg-white/5 px-4 py-3 hover:bg-white/10 {sum ? '' : 'opacity-60'}">
								<input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" checked={chosen.includes(r.id)} onchange={() => toggle(r.id)} />
								<span class="min-w-0 flex-1">
									<span class="block font-medium">{r.name}{#if r.exists}<span class="ml-2 rounded-full bg-white/10 px-2 py-0.5 text-xs text-white/70">{tr('Seite vorhanden')}</span>{/if}</span>
									<span class="block text-xs text-muted">{sum || tr('keine passenden Geräte')}</span>
								</span>
							</label>
						</li>
					{/each}
				</ul>
			</div>
		{/each}
		<div class="flex flex-wrap items-center gap-4 border-t border-white/10 pt-4">
			<button class={BTN_PRIMARY} disabled={busy || !chosen.length} onclick={create}>{busy ? tr('Erzeuge …') : tr('{length} Seite{p1} erzeugen', { length: chosen.length, p1: chosen.length === 1 ? '' : 'n' })}</button>
			<label class="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" bind:checked={overwrite} /> {tr('Vorhandene Raum-Seiten überschreiben')}</label>
		</div>
		<p class={HINT}>{tr('Räume ohne Zuordnung in Home Assistant fehlen hier – Geräte unter Einstellungen → Bereiche einem Raum zuweisen. Technische Schalter (Firmware, LEDs, Kindersicherung …) werden weggelassen.')}</p>
	</section>
{/if}
