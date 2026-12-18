<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Kleine Netzwerk-Widgets (UniFi) aus den Bausteinen des Netzwerkdiagramms:
	// Switch-Ports, Access Points, Firewall & VLANs, Clients, Internet/WAN, Ereignisse. Nur lesend.
	import { onMount } from 'svelte';
	import { CARD } from './util';
	import { netz, netzAbo } from '#lib/netzwerk/daten.svelte.ts';
	import { ansichtSauber, type NetNode } from '#lib/netzwerk/typen.ts';
	import { PAL, ICON, dp, nodeIcon, sceneSeg, zahl, zoneFarbe, type Sel } from './netzwerk/szenen.ts';
	import { fwDaten, fwSankey, fwRing, fwBurg, fwHeat, fwMauer } from './netzwerk/firewall.ts';

	let {
		art = 'switch',
		title = '',
		geraet = '',
		stil = '',
		clients = 'ja',
		ansicht = 'grafik',
		filter = 'alle',
		anzahl = '8'
	}: { art?: string; title?: string; geraet?: string; stil?: string; clients?: string; ansicht?: string; filter?: string; anzahl?: string } = $props();

	onMount(() => netzAbo());
	let d = $derived(netz.d);
	let S = $derived(ansichtSauber(d?.ansicht));
	let p = $derived(PAL[(stil || S.stil) as keyof typeof PAL] ?? PAL.neon);
	let zf = $derived(d ? zoneFarbe(d) : () => 'line' as const);
	const ic = (k: string) => ICON[k] ?? ICON.pi;
	const passt = (n: NetNode) => !geraet.trim() || geraet.split(',').some((g) => g.trim() && n.name.toLowerCase().includes(g.trim().toLowerCase()));
	const STD: Record<string, string> = { switch: 'Switches', ap: 'WLAN', firewall: 'Firewall & VLANs', clients: 'Clients', wan: 'Internet', events: 'Netzwerk-Ereignisse' };
	let kopf = $derived(title || tr(STD[art] ?? 'Netzwerk'));
	const speedTxt = (s: number) => (s >= 1000 ? zahl(s / 1000, 1) + ' Gbit/s' : s + ' Mbit/s');
	const kurzSpeed = (s: number) => (s >= 10000 ? '10G' : s >= 5000 ? '5G' : s >= 2500 ? '2.5G' : s >= 1000 ? '1G' : s >= 100 ? '100M' : s > 0 ? '10M' : '');
	const speedCol = (s: number) => (s >= 2500 ? p.vio : s >= 1000 ? p.line : s > 0 ? p.amb : p.idle);
	const hm = (t: number) => new Date(t).toLocaleTimeString(gebiet(), { hour: '2-digit', minute: '2-digit' });
	const evTxt = (s: string) => {
		const [a, ...r] = s.split(' · ');
		return [tr(a), ...r].join(' · ');
	};
	const nodeName = (id: string) => d?.nodes.find((n) => n.id === id)?.name ?? '';

	// ---------- Switch ----------
	let switches = $derived(d?.nodes.filter((n) => (n.kind === 'sw' || n.kind === 'gw') && n.ports?.length && passt(n)) ?? []);
	let port = $state<{ d: string; i: number } | null>(null);
	let portInfo = $derived.by(() => {
		if (!port || !d) return '';
		const n = d.nodes.find((x) => x.id === port!.d);
		const pt = n?.ports?.[port.i];
		if (!n || !pt) return '';
		return [`${n.name} · ${tr('Port')} ${pt.name}`, pt.speed ? pt.peer || '–' : tr('frei'), pt.speed ? speedTxt(pt.speed) : '', pt.poe ? `PoE ${zahl(pt.poe, 1)} W` : '', pt.uplink ? tr('Uplink') : ''].filter(Boolean).join(' · ');
	});

	// ---------- AP ----------
	let aps = $derived(d?.nodes.filter((n) => n.kind === 'ap' && passt(n)) ?? []);

	// ---------- Firewall ----------
	let fsel = $state<Sel>({ k: 'n', id: '' });
	let zsel = $state<string | null>(null);
	let fwSvg = $derived(d && art === 'firewall' && ansicht === 'grafik' ? sceneSeg({ m: d, S: { ...S, layout: 'segmente', fx: 'aus' }, p, sel: fsel, zsel, ang: 0, tt: 0, floor: 'alle' }).svg : '');
	const DEFS = '<defs><radialGradient id="nzCore" cx="35%" cy="30%"><stop offset="0" stop-color="#2a3a63"/><stop offset="1" stop-color="#0d1426"/></radialGradient><radialGradient id="nzCore2" cx="35%" cy="30%"><stop offset="0" stop-color="#1d4a47"/><stop offset="1" stop-color="#08191b"/></radialGradient></defs>';
	function fwPick(e: MouseEvent) {
		const ds = ((e.target as Element).closest('[data-z],[data-r]') as HTMLElement | null)?.dataset;
		if (ds?.z) zsel = zsel === ds.z ? null : ds.z;
		else if (ds?.r) fsel = { k: 'r', i: +ds.r };
	}
	let fd = $derived(d && art === 'firewall' ? fwDaten(d, p, S.hidden) : null);
	let reduziert = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	let fwAlt = $derived.by(() => {
		if (!fd || !fd.rules.length) return '';
		if (ansicht === 'sankey') return fwSankey(fd);
		if (ansicht === 'ring') return fwRing(fd);
		if (ansicht === 'burg') return fwBurg(fd);
		if (ansicht === 'heatmap') return fwHeat(fd);
		if (ansicht === 'mauer') return fwMauer(fd, p, S.fx !== 'aus' && !reduziert);
		return '';
	});
	let karten = $derived(fd ? fd.rules.slice().sort((a, b) => ({ block: 0, limit: 1, allow: 2 })[a.action] - ({ block: 0, limit: 1, allow: 2 })[b.action] || b.hits - a.hits) : []);
	let kMax = $derived(Math.max(1, ...karten.map((r) => r.hits)));
	const zFarbe = (id: string) => fd?.zones.find((z) => z.id === id)?.c ?? 'currentColor';
	let fwRule = $derived(fsel.k === 'r' && d ? d.rules[fsel.i] : null);
	let zonen = $derived(d?.zones.filter((z) => !S.hidden.includes(z.id)) ?? []);
	const zn = (id: string) => (id === 'wan' ? tr('Internet') : (d?.zones.find((z) => z.id === id)?.name ?? id));
	function zelle(a: string, b: string) {
		if (a === b) return { t: '·', c: 'currentColor', o: 0.4 };
		const r = d?.rules.find((r) => r.from === a && r.to === b);
		const v = r ? r.action : d?.zones.find((z) => z.id === a)?.isolated && b !== 'wan' ? 'block' : 'allow';
		return { t: v === 'allow' ? '✓' : v === 'limit' ? '◐' : '✕', c: v === 'allow' ? p.mint : v === 'limit' ? p.amb : p.red, o: 1 };
	}

	// ---------- Clients ----------
	let cls = $derived.by(() => {
		if (!d) return [];
		return d.clients.filter((c) => !S.hidden.includes(c.zone) && (filter !== 'aktiv' || c.active) && (!geraet.trim() || passt({ name: nodeName(c.parent) } as NetNode))).sort((a, b) => b.gb - a.gb || a.name.localeCompare(b.name));
	});
	let proZone = $derived(zonen.map((z) => ({ z, n: cls.filter((c) => c.zone === z.id).length })).filter((x) => x.n));

	// ---------- WAN ----------
	let wans = $derived(d?.nodes.filter((n) => n.kind === 'wan') ?? []);
	let spark = $derived.by(() => {
		const v = d?.verlauf ?? [];
		if (!v.some((x) => x > 0)) return null;
		const mx = Math.max(...v),
			pts = v.map((x, i) => [(i * 200) / (v.length - 1), 46 - (x / mx) * 42] as [number, number]);
		return { line: dp(pts), area: dp(pts) + 'L200,48L0,48Z' };
	});
	let wanDown = $derived(!!d && (d.wanDown || (wans[0] && !wans[0].online)));
</script>

{#snippet icon(k: string, col: string, sz = 22)}
	<svg width={sz} height={sz} viewBox="-12 -12 24 24" aria-hidden="true" class="shrink-0"><path d={ic(k)} fill="none" stroke={col} stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" /></svg>
{/snippet}

<div class="nk flex h-full w-full flex-col gap-2 overflow-hidden p-4 {CARD}">
	<div class="flex items-baseline justify-between gap-3">
		<div class="wd-eyebrow truncate">{kopf}</div>
		{#if d?.quelle === 'demo'}<span class="wd-sub text-[12px]">{tr('Beispielnetz')}</span>{/if}
	</div>
	{#if !d}
		<div class="wd-sub text-sm">{netz.fehler ? tr(netz.fehler) : tr('Lädt …')}</div>
	{:else if art === 'switch'}
		<div class="nk-scroll grid min-h-0 flex-1 content-start gap-3">
			{#each switches as n (n.id)}
				{@const ports = n.ports ?? []}
				{@const poe = ports.reduce((s, q) => s + (q.poe ?? 0), 0)}
				<div class="grid gap-2">
					<div class="flex items-center gap-2">
						{@render icon(nodeIcon(n), n.online ? (n.kind === 'gw' ? p.vio : p.line) : p.red)}
						<span class="wd-ink truncate text-[15px] font-medium">{n.name}</span>
						<span class="wd-sub ml-auto shrink-0 text-[12px]">{ports.filter((q) => q.speed).length}/{ports.length} {tr('aktiv')}{poe ? ` · PoE ${zahl(poe, 1)} W` : ''}</span>
					</div>
					<div class="nk-ports">
						{#each ports as pt, i (i)}
							{@const col = speedCol(pt.speed)}
							{@const on = port?.d === n.id && port.i === i}
							<button type="button" class="nk-port" title={pt.peer} onclick={() => (port = on ? null : { d: n.id, i })}>
								<span class="nk-pn">{pt.name}</span>
								<span class="nk-pb" style="border-color:{col};background:{pt.speed ? col + '26' : 'transparent'};opacity:{pt.speed ? 1 : 0.55};outline:{on ? `2px solid ${col}` : 'none'}">
									{#if pt.speed}<span style="color:{col}">{kurzSpeed(pt.speed)}</span><i class="nk-led" style="background:{p.mint};animation-delay:-{((i * 0.37) % 1).toFixed(2)}s"></i>{/if}
									{#if pt.poe}<svg class="nk-poe" width="10" height="10" viewBox="-7 -7 14 14"><path d={ICON.bolt} fill="none" stroke={p.amb} stroke-width="1.6" stroke-linejoin="round" /></svg>{/if}
								</span>
								<span class="nk-peer">{pt.peer || (pt.speed ? '' : tr('frei'))}</span>
							</button>
						{/each}
					</div>
				</div>
			{:else}
				<div class="wd-sub text-sm">{tr('Keine Switches mit Port-Daten gefunden')}</div>
			{/each}
		</div>
		<div class="wd-sub min-h-[1.2em] truncate text-[12px]">{portInfo || tr('Port antippen für Details')}</div>
	{:else if art === 'ap'}
		<div class="nk-scroll grid min-h-0 flex-1 content-start gap-3">
			{#each aps as n (n.id)}
				{@const cl = d.clients.filter((c) => c.parent === n.id)}
				<div class="wd-well grid gap-2 rounded-xl p-3">
					<div class="flex items-center gap-2">
						{@render icon('ap', n.online ? p.line : p.red)}
						<span class="wd-ink truncate text-[15px] font-medium">{n.name}</span>
						<span class="wd-sub ml-auto shrink-0 text-[12px]">{n.online ? `${cl.length} ${tr('Clients')}` : tr('offline')}</span>
					</div>
					{#each n.radios ?? [] as r, j (j)}
						{@const col = r.util > 60 ? p.red : r.util > 35 ? p.amb : p.line}
						<div class="grid gap-1">
							<div class="wd-sub flex justify-between text-[12px]"><span>{r.band} · {tr('Kanal')} {r.channel}</span><span class="tabular-nums">{r.util} %</span></div>
							<div class="nk-bar"><i style="width:{Math.max(2, r.util)}%;background:{col}"></i></div>
						</div>
					{/each}
					{#if clients === 'ja' && cl.length}
						<div class="flex flex-wrap gap-1">
							{#each cl.slice(0, 16) as c (c.id)}
								<span class="nk-chip" style="border-color:{p[zf(c.zone)]}66">{@render icon(c.type, p[zf(c.zone)], 15)}{c.name}</span>
							{/each}
							{#if cl.length > 16}<span class="nk-chip">+{cl.length - 16}</span>{/if}
						</div>
					{/if}
				</div>
			{:else}
				<div class="wd-sub text-sm">{tr('Keine Access Points gefunden')}</div>
			{/each}
		</div>
	{:else if art === 'firewall'}
		{#if ansicht === 'grafik'}
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
			<svg class="nk-svg min-h-0 w-full flex-1" viewBox="0 0 940 704" preserveAspectRatio="xMidYMid meet" onclick={fwPick}>{@html DEFS + fwSvg}</svg>
			<div class="wd-sub min-h-[1.2em] truncate text-[12px]">
				{#if fwRule}{zn(fwRule.from)} → {zn(fwRule.to)}: {tr(fwRule.name)} · {fwRule.action === 'allow' ? tr('erlaubt') : fwRule.action === 'limit' ? tr('eingeschränkt') : tr('blockiert')}{:else if !d.rules.length}{tr('Regeln nicht lesbar')}{:else}{tr('Zone oder Regel antippen')}{/if}
			</div>
		{:else if ansicht === 'karten'}
			<div class="nk-scroll grid min-h-0 flex-1 content-start gap-1.5">
				{#each karten as r (r.i)}
					{@const col = fd!.ac[r.action]}
					<div class="nk-rule" style="border-left-color:{col}">
						<span class="nk-ri" style="background:{col}22;color:{col}">{r.action === 'allow' ? '✓' : r.action === 'limit' ? '◐' : '✕'}</span>
						<b class="truncate"><span style="color:{zFarbe(r.from)}">{zn(r.from)}</span> → <span style="color:{zFarbe(r.to)}">{zn(r.to)}</span></b>
						<span class="nk-rn">{r.hits ? zahl(r.hits) : ''}</span>
						<small class="truncate">{tr(r.name)}{r.ports && r.ports !== '–' ? ' · ' + tr('Ports') + ' ' + tr(r.ports) : ''}</small>
						{#if r.hits}<em><i style="width:{Math.max(3, Math.sqrt(r.hits / kMax) * 100)}%;background:{col}"></i></em>{/if}
					</div>
				{:else}
					<div class="wd-sub text-sm">{tr('Regeln nicht lesbar')}</div>
				{/each}
			</div>
		{:else if ansicht !== 'matrix'}
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
			<div class="nk-fw min-h-0 flex-1" onclick={fwPick}>{@html fwAlt}</div>
			{#if fwAlt && ansicht !== 'heatmap'}
				<div class="wd-sub flex flex-wrap gap-x-3 text-[12px]"><span><i class="nk-dot" style="background:{p.mint}"></i>{tr('erlaubt')}</span><span><i class="nk-dot" style="background:{p.amb}"></i>{tr('eingeschränkt')}</span><span><i class="nk-dot" style="background:{p.red}"></i>{tr('blockiert')}</span></div>
			{/if}
			<div class="wd-sub min-h-[1.2em] truncate text-[12px]">
				{#if fwRule}{zn(fwRule.from)} → {zn(fwRule.to)}: {tr(fwRule.name)} · {fwRule.action === 'allow' ? tr('erlaubt') : fwRule.action === 'limit' ? tr('eingeschränkt') : tr('blockiert')}{fwRule.hits ? ' · ' + zahl(fwRule.hits) : ''}{:else if !d.rules.length}{tr('Regeln nicht lesbar')}{:else}{tr('Regel antippen für Details')}{/if}
			</div>
		{:else}
			<div class="nk-scroll grid min-h-0 flex-1 content-start gap-3">
				<table class="nk-mx">
					<tbody>
						<tr><th></th>{#each zonen as z (z.id)}<th>{z.name.slice(0, 6)}</th>{/each}<th>{tr('Internet').slice(0, 6)}</th></tr>
						{#each zonen as a (a.id)}
							<tr>
								<th style="text-align:left;color:{p[zf(a.id)]}">{a.name.slice(0, 10)}</th>
								{#each [...zonen.map((z) => z.id), 'wan'] as b (b)}
									{@const c = zelle(a.id, b)}
									<td style="color:{c.c};opacity:{c.o}">{c.t}</td>
								{/each}
							</tr>
						{/each}
					</tbody>
				</table>
				<div class="grid gap-1.5">
					{#each zonen as z (z.id)}
						<div class="flex items-center gap-2 text-[13px]">
							<i class="nk-dot" style="background:{p[zf(z.id)]}"></i><span class="wd-ink">{z.name}</span>
							<span class="wd-sub ml-auto">VLAN {z.vlan}{z.subnet ? ' · ' + z.subnet : ''}{z.isolated ? ' · ' + tr('isoliert') : ''}</span>
						</div>
					{/each}
				</div>
				{#if !d.rules.length}<div class="wd-sub text-[12px]">{tr('Regeln nicht lesbar')}</div>{/if}
			</div>
		{/if}
	{:else if art === 'clients'}
		<div class="flex items-baseline gap-2"><span class="wd-ink text-[34px] leading-none font-semibold tabular-nums">{cls.length}</span><span class="wd-sub text-[13px]">{filter === 'aktiv' ? tr('aktive Clients') : tr('Clients verbunden')}</span></div>
		{#if proZone.length}
			<div class="nk-stack">{#each proZone as x (x.z.id)}<i style="flex:{x.n};background:{p[zf(x.z.id)]}" title="{x.z.name}: {x.n}"></i>{/each}</div>
			<div class="wd-sub flex flex-wrap gap-x-3 text-[12px]">{#each proZone as x (x.z.id)}<span><i class="nk-dot" style="background:{p[zf(x.z.id)]}"></i>{x.z.name} {x.n}</span>{/each}</div>
		{/if}
		<div class="nk-scroll grid min-h-0 flex-1 content-start gap-1">
			{#each cls.slice(0, Math.max(1, Number(anzahl) || 8)) as c (c.id)}
				<div class="flex items-center gap-2 border-t border-white/5 py-1 text-[13px]">
					{@render icon(c.type, p[zf(c.zone)], 18)}
					<span class="wd-ink min-w-0 flex-1 truncate">{c.name}</span>
					<span class="nk-mid wd-sub max-w-[42%] min-w-0 shrink truncate text-[12px]">{nodeName(c.parent)}{c.signal != null ? ` · ${c.signal} dBm` : ''}</span>
					<span class="wd-sub w-14 shrink-0 text-right text-[12px] tabular-nums">{c.gb ? zahl(c.gb, 1) + ' GB' : ''}</span>
				</div>
			{/each}
		</div>
	{:else if art === 'wan'}
		{#if wanDown}<div class="rounded-lg px-3 py-1.5 text-[13px]" style="background:{p.red}22;color:{p.red}">{tr('Internet-Ausfall')}: {wans[0]?.name ?? ''} offline</div>{/if}
		<div class="flex items-end gap-5">
			<div><div class="wd-ink text-[30px] leading-none font-semibold tabular-nums">{zahl(d.down)}<span class="wd-sub ml-1 text-[14px]">Mbit/s</span></div><div class="wd-sub text-[12px]">{tr('Download')}</div></div>
			<div><div class="wd-ink text-[30px] leading-none font-semibold tabular-nums">{zahl(d.up)}<span class="wd-sub ml-1 text-[14px]">Mbit/s</span></div><div class="wd-sub text-[12px]">{tr('Upload')}</div></div>
		</div>
		{#if spark}<svg class="w-full shrink-0" height="48" viewBox="0 0 200 48" preserveAspectRatio="none" aria-hidden="true"><path d={spark.area} fill={p.line} fill-opacity=".15" /><path d={spark.line} fill="none" stroke={p.line} stroke-width="1.6" vector-effect="non-scaling-stroke" /></svg>{/if}
		<div class="grid gap-1.5">
			{#each wans as w (w.id)}
				{@const col = !w.online ? p.red : w.standby ? p.idle : p.mint}
				<div class="flex items-center gap-2 text-[14px]">
					{@render icon(nodeIcon(w), col, 20)}
					<span class="wd-ink truncate">{w.name}</span>
					<span class="ml-auto shrink-0 rounded-full px-2 py-0.5 text-[12px]" style="color:{col};border:1px solid {col}66">{tr(!w.online ? 'offline' : w.standby ? 'Bereitschaft' : 'aktiv')}</span>
				</div>
			{/each}
		</div>
	{:else if art === 'events'}
		<div class="nk-scroll grid min-h-0 flex-1 content-start gap-1.5">
			{#each d.events.slice(0, Math.max(1, Number(anzahl) || 8)) as e, i (i)}
				<div class="flex gap-2 text-[13px]">
					<i class="nk-dot mt-1.5" style="background:{e.off ? p.red : p.mint}"></i>
					<time class="wd-sub shrink-0 tabular-nums">{hm(e.t)}</time>
					<span class="min-w-0"><b class="wd-ink font-medium">{e.name}</b> <span class="wd-sub">{evTxt(e.text)}</span></span>
				</div>
			{:else}
				<div class="wd-sub text-sm">{tr('Noch keine Ereignisse')}</div>
			{/each}
		</div>
	{/if}
</div>

<style>
	.nk {
		container-type: inline-size;
	}
	@container (max-width: 360px) {
		.nk-mid {
			display: none;
		}
	}
	.nk-scroll {
		grid-template-columns: minmax(0, 1fr);
		overflow-y: auto;
		scrollbar-width: none;
	}
	.nk-ports {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(46px, 1fr));
		gap: 6px;
	}
	.nk-port {
		display: grid;
		gap: 2px;
		justify-items: center;
		min-width: 0;
		background: none;
		border: 0;
		padding: 0;
		color: inherit;
	}
	.nk-pn,
	.nk-peer {
		font-size: 10px;
		opacity: 0.65;
		max-width: 100%;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.nk-pb {
		position: relative;
		width: 100%;
		height: 30px;
		border: 1.4px solid;
		border-radius: 6px;
		display: grid;
		place-items: center;
		font: 600 11px ui-monospace, monospace;
	}
	.nk-led {
		position: absolute;
		top: 3px;
		right: 3px;
		width: 5px;
		height: 5px;
		border-radius: 50%;
		animation: nkBlink 0.9s infinite;
	}
	.nk-poe {
		position: absolute;
		left: 2px;
		top: 2px;
	}
	.nk-bar {
		height: 7px;
		border-radius: 4px;
		background: rgba(127, 127, 127, 0.22);
	}
	.nk-bar i {
		display: block;
		height: 100%;
		border-radius: 4px;
		transition: width 0.6s;
	}
	.nk-chip {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: 11px;
		padding: 2px 7px 2px 3px;
		border-radius: 99px;
		border: 1px solid rgba(127, 127, 127, 0.3);
	}
	.nk-dot {
		display: inline-block;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		margin-right: 5px;
		flex: none;
	}
	.nk-stack {
		display: flex;
		height: 8px;
		border-radius: 4px;
		overflow: hidden;
		gap: 2px;
	}
	.nk-mx {
		width: 100%;
		border-collapse: collapse;
		font-size: 12px;
		text-align: center;
	}
	.nk-mx th {
		font-weight: 500;
		opacity: 0.7;
		padding: 3px 2px;
	}
	.nk-mx td {
		padding: 5px 2px;
		border-top: 1px solid rgba(127, 127, 127, 0.18);
		font-weight: 600;
	}
	.nk-fw {
		display: grid;
	}
	.nk-fw :global(svg) {
		width: 100%;
		height: 100%;
		min-height: 0;
	}
	.nk-rule {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		gap: 1px 10px;
		align-items: center;
		border: 1px solid rgba(127, 127, 127, 0.18);
		border-left-width: 4px;
		border-radius: 10px;
		padding: 6px 10px;
		font-size: 13px;
	}
	.nk-rule b {
		font-weight: 500;
	}
	.nk-rule small {
		grid-column: 2;
		opacity: 0.65;
		font-size: 11px;
	}
	.nk-ri {
		grid-row: span 2;
		width: 26px;
		height: 26px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		font-weight: 600;
	}
	.nk-rn {
		font: 500 12px ui-monospace, monospace;
		opacity: 0.65;
	}
	.nk-rule em {
		grid-column: 2 / 4;
		height: 3px;
		border-radius: 2px;
		background: rgba(127, 127, 127, 0.15);
	}
	.nk-rule em i {
		display: block;
		height: 100%;
		border-radius: 2px;
	}
	.nk-svg {
		--nz-ink: currentColor;
	}
	.nk :global(.nz-node) {
		cursor: pointer;
	}
	.nk :global(.nz-lbl) {
		fill: currentColor;
		font-size: 14px;
		font-weight: 500;
	}
	.nk :global(.nz-lbl2),
	.nk :global(.nz-cn),
	.nk :global(.nz-fl) {
		fill: currentColor;
		opacity: 0.65;
		font-size: 12px;
	}
	.nk :global(.nz-cn) {
		font-size: 11px;
	}
	.nk :global(.nz-zt) {
		fill: currentColor;
		font-size: 16px;
		font-weight: 500;
	}
	.nk :global(.nz-mono) {
		font-family: ui-monospace, monospace;
	}
	@keyframes nkBlink {
		0%,
		100% {
			opacity: 1;
		}
		50% {
			opacity: 0.25;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.nk-led {
			animation: none;
		}
	}
</style>
