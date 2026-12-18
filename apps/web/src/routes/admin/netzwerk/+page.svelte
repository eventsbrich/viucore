<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Netzwerk (UniFi): Anbindung mit Lese-Schlüssel und Standard-Darstellung für das Widget „Netzwerkdiagramm“
	import { applyAction, deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import { PANEL, BTN, BTN_PRIMARY, BTN_DANGER, FIELD, HINT } from '#lib/admin/ui.ts';
	import Netzwerk from '#lib/widgets/Netzwerk.svelte';
	import { LAYOUTS, STILE, type NetAnsicht, type NetZone } from '#lib/netzwerk/typen.ts';

	let { data, form }: PageProps = $props();
	let busy = $state(false);
	let v = $state({ url: '', site: '', key: '' });
	let a = $state<NetAnsicht>({ ...data.ansicht });
	$effect(() => {
		v = { url: data.unifi.url, site: data.unifi.site, key: '' };
	});
	let zones = $state<NetZone[]>([]);
	onMount(async () => {
		try {
			zones = ((await (await fetch('/api/netzwerk')).json()) as { zones: NetZone[] }).zones;
		} catch {}
	});

	async function post(action: string, payload: unknown) {
		busy = true;
		const fd = new FormData();
		fd.set('json', JSON.stringify(payload));
		const res = await fetch('?/' + action, { method: 'POST', body: fd, headers: { 'x-sveltekit-action': 'true' } });
		await applyAction(deserialize(await res.text()));
		await invalidateAll();
		busy = false;
	}

	type Opt = [string, string];
	const SEG: { k: keyof NetAnsicht; l: string; o: Opt[] }[] = [
		{ k: 'layout', l: 'Layout', o: LAYOUTS },
		{ k: 'stil', l: 'Stil', o: STILE },
		{ k: 'fx', l: 'Effekte', o: [['aus', 'Aus'], ['dezent', 'Dezent'], ['lebendig', 'Lebendig']] }
	];
	const SEG2: { k: keyof NetAnsicht; l: string; o: Opt[] }[] = [
		{ k: 'clients', l: 'Clients anzeigen', o: [['alle', 'Alle'], ['aktiv', 'Nur aktive'], ['keine', 'Keine']] },
		{ k: 'labels', l: 'Beschriftung', o: [['namen', 'Namen'], ['symbole', 'Nur Symbole']] }
	];
	const SEG3: { k: keyof NetAnsicht; l: string; o: Opt[] }[] = [{ k: 'cam', l: 'Perspektive', o: [['iso', 'Isometrisch'], ['steil', 'Von oben'], ['flach', 'Flach']] }];
	const SEG4: { k: keyof NetAnsicht; l: string; o: Opt[] }[] = [{ k: 'rules', l: 'Regeln zeigen', o: [['alle', 'Alle'], ['block', 'Nur blockierte'], ['aus', 'Aus']] }];
	const set = (k: keyof NetAnsicht, val: string) => ((a as unknown as Record<string, unknown>)[k] = val);
	const SEGBTN = 'min-h-10 rounded-xl border px-3 py-1.5 text-sm';
	const toggleZone = (id: string, on: boolean) => (a.hidden = on ? a.hidden.filter((x) => x !== id) : [...a.hidden, id]);
</script>

{#snippet segs(list: { k: keyof NetAnsicht; l: string; o: Opt[] }[])}
	{#each list as s (s.k)}
		<div class="grid gap-1.5 text-sm">
			<span>{tr(s.l)}</span>
			<div class="flex flex-wrap gap-1.5">
				{#each s.o as [val, lab] (val)}
					<button type="button" class="{SEGBTN} {a[s.k] === val ? 'border-glow bg-glow/15 text-ink' : 'border-[var(--vc-line)] text-muted hover:bg-white/[.06]'}" aria-pressed={a[s.k] === val} onclick={() => set(s.k, val)}>{tr(lab)}</button>
				{/each}
			</div>
		</div>
	{/each}
{/snippet}
{#snippet chk(k: 'rot' | 'cov' | 'rl' | 'wanr' | 'sp' | 'tp' | 'wanw', l: string)}
	<label class="flex min-h-8 items-center gap-2.5 text-sm"><input type="checkbox" class="h-5 w-5 rounded" bind:checked={a[k]} />{tr(l)}</label>
{/snippet}

<Head title="Netzwerk (UniFi)" desc="Das Widget „Netzwerkdiagramm“ zeigt dein UniFi-Netz live: Geräte, Clients, VLANs, Firewall-Regeln, Switch-Ports und WLAN. ViuCore liest nur – es ändert nichts am Netzwerk." />

{#if form && 'error' in form && form.error}<p role="alert" class="mb-5 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr(form.error ?? '')}</p>{/if}
{#if form && 'ok' in form && form.ok}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr(String(form.ok))}</p>{/if}

<section class="{PANEL} mb-6 overflow-hidden p-3" aria-label={tr('Vorschau')}>
	<div class="aspect-[16/10] w-full overflow-hidden rounded-[22px]">
		<Netzwerk ansicht={a} />
	</div>
</section>

<section class="{PANEL} mb-6 grid gap-4 p-5 sm:p-6" aria-labelledby="h-anb">
	<div>
		<h2 id="h-anb" class="text-lg font-semibold">{tr('Anbindung')}</h2>
		<p class={HINT}>{tr('Lege in UniFi Network unter Einstellungen → Control Plane → Integrations einen API-Schlüssel an. Er bleibt verschlüsselt auf dem Server und wird nie an Tablets gegeben. Ohne Anbindung zeigt das Widget ein Beispielnetz.')}</p>
	</div>
	<div class="grid gap-3 sm:grid-cols-3">
		<label class="grid gap-1 text-sm">{tr('Adresse der UniFi-Konsole')}<input class={FIELD} bind:value={v.url} placeholder="192.168.1.1" autocomplete="off" /></label>
		<label class="grid gap-1 text-sm">{tr('Site (optional)')}<input class={FIELD} bind:value={v.site} placeholder="default" autocomplete="off" /></label>
		<label class="grid gap-1 text-sm">{tr('API-Schlüssel')}<input type="password" autocomplete="new-password" class={FIELD} bind:value={v.key} placeholder={data.hasKey ? tr('gespeichert – leer lassen zum Behalten') : ''} /></label>
	</div>
	<p class={HINT}>{tr('Die Konsole nutzt meist ein selbst ausgestelltes Zertifikat – ViuCore akzeptiert es nur für diese Adresse.')}</p>
	<div class="flex flex-wrap gap-2">
		<button class={BTN_PRIMARY} disabled={busy} onclick={() => post('verbindung', v)}>{tr('Speichern & testen')}</button>
		{#if data.unifi.url && data.hasKey}<button class={BTN} disabled={busy} onclick={() => post('testen', {})}>{tr('Verbindung testen')}</button>{/if}
		{#if data.hasKey}<button class={BTN_DANGER} disabled={busy} onclick={() => post('loeschen', {})}>{tr('Schlüssel löschen')}</button>{/if}
	</div>
</section>

<section class="{PANEL} grid gap-5 p-5 sm:p-6" aria-labelledby="h-dar">
	<div>
		<h2 id="h-dar" class="text-lg font-semibold">{tr('Darstellung')}</h2>
		<p class={HINT}>{tr('Standard für alle Netzwerkdiagramme. Layout, Stil und Effekte lassen sich pro Widget im Seiten-Editor überschreiben. Die Vorschau oben zeigt die Änderungen sofort.')}</p>
	</div>
	<div class="grid gap-6 lg:grid-cols-3">
		<div class="grid content-start gap-4">
			<h3 class="font-semibold">{tr('Allgemein')}</h3>
			{@render segs(SEG)}
		</div>
		<div class="grid content-start gap-4">
			<h3 class="font-semibold">{tr('Clients & Netze')}</h3>
			{@render segs(SEG2)}
			{#if zones.length}
				<div class="grid gap-1 text-sm">
					<span>{tr('Netze')}</span>
					{#each zones as z (z.id)}
						<label class="flex min-h-8 items-center gap-2.5"><input type="checkbox" class="h-5 w-5 rounded" checked={!a.hidden.includes(z.id)} onchange={(e) => toggleZone(z.id, e.currentTarget.checked)} />{z.name} <span class={HINT}>VLAN {z.vlan}</span></label>
					{/each}
				</div>
			{/if}
		</div>
		<div class="grid content-start gap-4">
			<h3 class="font-semibold">{tr('Etagen 3D')}</h3>
			{@render segs(SEG3)}
			{@render chk('rot', 'Langsam drehen')}
			{@render chk('cov', 'WLAN-Abdeckung zeigen')}
			{@render chk('rl', 'Räume beschriften')}
			<label class="grid gap-1 text-sm">{tr('Etagen auseinanderziehen')}<input type="range" min="1" max="1.8" step="0.1" bind:value={a.exp} class="accent-[var(--color-glow)]" /></label>
			<p class={HINT}>{tr('Etagen, Wände und AP-Positionen kommen aus dem Haus-Editor (Haus & Netzwerk). Access Points werden über ap_mac=… oder den gleichen Namen zugeordnet.')}</p>
		</div>
		<div class="grid content-start gap-4">
			<h3 class="font-semibold">{tr('Segmente & Firewall')}</h3>
			{@render segs(SEG4)}
			{@render chk('wanr', 'Regeln ins Internet zeigen')}
		</div>
		<div class="grid content-start gap-4">
			<h3 class="font-semibold">{tr('Statistik & Hinweise')}</h3>
			{@render chk('sp', '24-Std-Verlauf in der Kopfzeile')}
			{@render chk('tp', 'Top-Verbraucher')}
			{@render chk('wanw', 'Internet-Ausfall groß anzeigen')}
		</div>
	</div>
	<div><button class={BTN_PRIMARY} disabled={busy} onclick={() => post('ansicht', a)}>{tr('Darstellung speichern')}</button></div>
</section>
