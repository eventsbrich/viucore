<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import type { PageProps } from './$types';
	import DeviceCard from './DeviceCard.svelte';
	import PendingCard from './PendingCard.svelte';
	import Head from '#lib/admin/Head.svelte';

	let { data, form }: PageProps = $props();
	// Per QR-Code vom Tablet: /tablets?code=1234 – dieses Tablet steht dann oben
	let wanted = $derived(page.url.searchParams.get('code') ?? '');
	let pending = $derived(
		data.devices.filter((d) => d.status === 'pending').sort((a, b) => Number(b.code === wanted) - Number(a.code === wanted))
	);
	let active = $derived(data.devices.filter((d) => d.status === 'active'));
	let paired = $derived(form && 'paired' in form ? String(form.paired) : '');
	let wantedMissing = $derived(!!wanted && !paired && !pending.some((d) => d.code === wanted));

	// Neue Tablets und Online-Status laufend nachladen
	onMount(() => {
		const t = setInterval(() => invalidate('viucore:tablets'), 4000);
		return () => clearInterval(t);
	});
</script>

<Head title={tr('Tablets & Handys')} desc="Jedes Tablet und Handy zeigt seine eigenen Seiten. Änderungen kommen sofort an." />

		{#if form?.error && !('id' in form)}<p role="alert" class="mb-6 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr(form.error ?? '')}</p>{/if}
		{#if paired}
			<p role="status" class="mb-6 rounded-2xl bg-mint/10 px-4 py-3 text-mint">„{paired}{tr('“ ist gekoppelt – das Tablet zeigt jetzt seine Seite.')}</p>
		{:else if wantedMissing}
			<p role="status" class="mb-6 rounded-2xl bg-white/[.06] px-4 py-3 text-muted">
				{tr('Code')} <b class="font-mono text-ink">{wanted}</b> {tr('wartet gerade nicht auf Kopplung – ist das Tablet schon gekoppelt? Sonst am Tablet neu laden.')}
			</p>
		{/if}

		{#if pending.length}
			<section class="mb-10" aria-labelledby="h-pending">
				<h2 id="h-pending" class="mb-3 flex items-center gap-2 text-lg font-semibold">
					<span class="h-2.5 w-2.5 animate-pulse rounded-full bg-glow"></span> {tr('Wartet auf Kopplung')}
				</h2>
				<p class="mb-4 text-sm text-muted">{tr('Prüfe, ob der Code mit dem auf dem Tablet übereinstimmt.')}</p>
				<div class="grid gap-3">
					{#each pending as d (d.id)}
						<PendingCard device={d} pages={data.pages} highlight={!!wanted && d.code === wanted} error={form && 'id' in form && form.id === d.id ? form.error : ''} />
					{/each}
				</div>
			</section>
		{/if}

		{#if active.length}
			<section class="grid gap-4" aria-label={tr('Gekoppelte Geräte')}>
				{#each active as d (d.id)}
					<DeviceCard device={d} pages={data.pages} latest={data.app} origin={data.origin} menus={data.menus} haEntities={data.haEntities[d.id] ?? null} pinGesetzt={data.pinGesetzt} />
				{/each}
			</section>
			<section class="mt-6 grid gap-3 rounded-3xl border border-white/10 bg-white/[.04] p-5" aria-labelledby="h-ha">
				<form method="POST" action="?/haSensors" use:enhance class="flex flex-wrap items-center gap-3">
					<input type="hidden" name="on" value={data.haSensors ? '0' : '1'} />
					<h2 id="h-ha" class="flex-1 text-base font-semibold">{tr('Zustand der Tablets an Home Assistant melden')}</h2>
					<button class="min-h-11 rounded-xl px-4 text-sm font-medium {data.haSensors ? 'bg-glow text-night' : 'bg-white/10'}" aria-pressed={data.haSensors}>{data.haSensors ? tr('An') : tr('Aus')}</button>
				</form>
				<p class="text-xs text-muted">{tr('Jede Minute: Akku, lädt, online, Modus (Seite/Bildschirmschoner/Nacht) und angezeigte Seite – für Automationen in HA (z. B. „Akku unter 15 %“). Die Sensoren entstehen direkt in HA und erscheinen nach einem HA-Neustart beim nächsten Melden wieder. Steuern lassen sich die Tablets über Uhrwerk und Ereignisse.')}</p>
				{#if data.haSensors}
					<ul class="grid gap-1 font-mono text-xs text-white/70">
						{#each active as d (d.id)}{@const e = data.haEntities[d.id]}{#if e}<li>{d.name}: {Object.values(e).join(' · ')}</li>{/if}{/each}
					</ul>
				{/if}
			</section>
		{/if}

		<section class="mt-10 flex flex-wrap-reverse gap-x-8 gap-y-6 rounded-3xl border border-white/10 bg-white/[.04] p-6" aria-labelledby="h-new">
			<div class="min-w-64 flex-1">
			<h2 id="h-new" class="text-xl font-semibold">{active.length ? tr('Weiteres Tablet hinzufügen') : tr('Erstes Tablet hinzufügen')}</h2>
			<ol class="mt-4 grid gap-3 text-[15px]">
				<li class="flex gap-3">
					<span class="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-glow/20 text-sm font-semibold text-glow">1</span>
					<span>
						{#if data.app}
							{tr('Am Tablet im Browser')} <b class="font-mono text-lg text-glow select-all">{data.origin}{tr('/app')}</b> {tr('öffnen und die ViuCore-App installieren – sie findet ViuCore selbst.')}
							<span class="block text-sm text-muted">{tr('Ohne App: im Browser')} <span class="font-mono select-all">{data.origin}/d</span> {tr('öffnen.')}</span>
						{:else}
							{tr('Am Tablet den Browser öffnen und diese Adresse eingeben:')}<br /><b class="font-mono text-lg text-glow select-all">{data.origin}/d</b>
						{/if}
					</span>
				</li>
				<li class="flex gap-3">
					<span class="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-glow/20 text-sm font-semibold text-glow">2</span>
					<span>{tr('Das Tablet zeigt einen 4-stelligen Code und einen QR-Code.')} <b>{tr('QR-Code mit dem Handy scannen')}</b> {tr('– oder hier oben beim Code Namen und Seite wählen,')} <b>{tr('Koppeln')}</b>.</span>
				</li>
				<li class="flex gap-3">
					<span class="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-glow/20 text-sm font-semibold text-glow">3</span>
					<span>{tr('Einmal aufs Tablet tippen – dann läuft es im Vollbild.')}</span>
				</li>
			</ol>
			<details class="mt-5 text-sm text-muted">
				<summary class="cursor-pointer font-medium text-ink">{tr('Tipps für Wandtablets')}</summary>
				<ul class="mt-3 grid list-disc gap-2 pl-5">
					<li>{tr('Im Browser-Menü „Zum Startbildschirm hinzufügen“ – dann startet ViuCore mit einem Tipp.')}</li>
					<li>{tr('Bildschirm an lassen: Android-Einstellungen → Entwickleroptionen → „Wach bleiben“ (bleibt an, solange das Ladekabel steckt).')}</li>
					<li>{tr('Gegen Wegtippen: Android „App fixieren“ (Einstellungen → Sicherheit) hält den Browser im Vordergrund.')}</li>
				</ul>
			</details>
			</div>
			<figure class="flex flex-col items-center gap-2 max-sm:w-full">
				<div class="h-44 w-44 overflow-hidden rounded-2xl bg-white p-2">
					<!-- eigenes SVG vom Server (uqr), keine fremden Inhalte -->
					<!-- eslint-disable-next-line svelte/no-at-html-tags -->
					{@html data.qrNew.svg}
				</div>
				<figcaption class="max-w-48 text-center text-xs text-muted">
					{tr('Mit der Tablet-Kamera scannen öffnet')} {data.app ? tr('den App-Download') : tr('die Tablet-Seite')}{tr('. Fire-Tablets haben keinen Scanner – dort eintippen.')}
				</figcaption>
			</figure>
		</section>
