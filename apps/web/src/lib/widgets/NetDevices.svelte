<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Netzwerkgeräte aus dem Hausmodell: online/offline, Clients, Temperatur, Neustart mit Bestätigung
	import { onMount } from 'svelte';
	import { useLive } from '#lib/live.svelte.ts';
	import { isOnline, KINDS, VENDOR_COLOR, VENDORS, type HouseModel, type NetDevice } from '#lib/house/model.ts';
	import { since } from './util';

	let { title = tr('Netzwerk'), restart = 'ja' }: { title?: string; restart?: string } = $props();
	const live = useLive();
	let model = $state<HouseModel | null>(null);
	let clients = $state<Record<string, { clients: number }>>({});
	async function load() {
		try {
			const [a, b] = await Promise.all([fetch('/api/house'), fetch('/api/house/net')]);
			if (a.ok) model = await a.json();
			if (b.ok) clients = await b.json();
		} catch {}
	}
	onMount(() => {
		load();
		const t = setInterval(load, 30_000);
		return () => clearInterval(t);
	});

	let rows = $derived(
		(model?.floors ?? []).flatMap((f) =>
			f.net.map((d) => {
				const st = d.statusEntity ? live.get(d.statusEntity) : undefined;
				const on = d.statusEntity ? isOnline(st?.state, d.statusEntity) : null;
				const cl = d.clientsEntity ? Number(live.get(d.clientsEntity)?.state) : clients[d.id]?.clients;
				const temp = d.tempEntity ? Number(live.get(d.tempEntity)?.state) : NaN;
				return { d, floor: f.name, on, since: st ? since(st.last_changed) : '', clients: Number.isFinite(cl) ? cl : null, temp: Number.isFinite(temp) ? temp : null };
			})
		)
	);
	let off = $derived(rows.filter((r) => r.on === false).length);

	let armed = $state('');
	let tm: ReturnType<typeof setTimeout> | undefined;
	async function reboot(d: NetDevice) {
		if (armed !== d.id) {
			armed = d.id;
			clearTimeout(tm);
			tm = setTimeout(() => (armed = ''), 3000);
			return;
		}
		armed = '';
		await live.call('button', 'press', { entity_id: d.restartEntity }).catch(() => {});
	}
	const kind = (k: string) => KINDS.find((x) => x.value === k)?.label ?? k;
	const vendor = (v: string) => VENDORS.find((x) => x.value === v)?.label ?? v;
</script>

<div class="wd-card flex h-full w-full flex-col gap-3 overflow-hidden p-4">
	<div class="flex items-center justify-between">
		<div class="wd-eyebrow">{title}</div>
		{#if rows.length}
			<span class="wd-ink text-[13px] font-semibold {off ? 'text-[#FF8A9A]' : 'text-[#8FF0C4]'}">{off ? tr('{off} offline', { off }) : tr('Alles online')}</span>
		{/if}
	</div>
	<ul class="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto">
		{#each rows as r (r.d.id)}
			<li class="wd-well flex items-center gap-3 rounded-xl px-3 py-2">
				<span class="relative grid h-9 w-9 shrink-0 place-items-center rounded-lg" style="background:color-mix(in srgb, {VENDOR_COLOR[r.d.vendor]} 22%, transparent)">
					<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke={VENDOR_COLOR[r.d.vendor]} stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						{#if r.d.kind === 'router'}<rect x="3" y="13" width="18" height="7" rx="2" /><path d="M7 17h.01M11 17h.01M8 9a6 6 0 0 1 8 0M5.5 6.5a10 10 0 0 1 13 0" />{:else if r.d.kind === 'switch'}<rect x="2" y="8" width="20" height="8" rx="2" /><path d="M6 12h.01M10 12h.01M14 12h.01M18 12h.01" />{:else if r.d.kind === 'powerline'}<rect x="7" y="3" width="10" height="18" rx="3" /><path d="M10 8v2M14 8v2M9 15h6" />{:else}<circle cx="12" cy="14" r="2" /><path d="M8.5 10.5a5 5 0 0 1 7 0M5.5 7.5a9 9 0 0 1 13 0" />{/if}
					</svg>
					<i class="absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-[#12102a] {r.on === false ? 'bg-[#FF4D6A]' : r.on ? 'bg-[#5BE3A0]' : 'bg-white/40'}"></i>
				</span>
				<div class="min-w-0 flex-1">
					<div class="wd-label truncate text-[15px]">{r.d.name}</div>
					<div class="wd-sub truncate text-[12px]">{vendor(r.d.vendor)} · {kind(r.d.kind)} · {r.floor}{r.on === false ? ` · ${r.since}` : ''}</div>
				</div>
				{#if r.clients != null}<span class="wd-sub shrink-0 text-[12px]"><b class="wd-label font-mono text-[15px]">{r.clients}</b> {tr('Geräte')}</span>{/if}
				{#if r.temp != null}<span class="wd-sub shrink-0 font-mono text-[12px]">{Math.round(r.temp)}°</span>{/if}
				{#if restart === 'ja' && r.d.restartEntity}
					<button class="wd-btn shrink-0 rounded-lg px-2.5 py-1.5 text-[12px] {armed === r.d.id ? 'is-on' : ''}" style="--wd-c:#FFB878" onclick={() => reboot(r.d)} aria-label={tr('{p0} neu starten', { p0: r.d.name })}>{armed === r.d.id ? tr('Sicher?') : '↻'}</button>
				{/if}
			</li>
		{:else}
			<li class="wd-sub m-auto text-center text-sm">{tr('Noch keine Netzwerkgeräte.')}<br />{tr('Im Haus-Editor auf der Etage platzieren.')}</li>
		{/each}
	</ul>
</div>
