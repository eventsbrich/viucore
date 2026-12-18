<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Netzwerkdiagramm (UniFi): sechs Layouts, fünf Stile, Effekte. Daten über /api/netzwerk (nur lesend).
	// Ohne UniFi-Anbindung zeigt es ein Beispielnetz. Einstellungen: Verwaltung → Netzwerk, einzelne Werte pro Widget.
	import { onMount } from 'svelte';
	import type { NetAnsicht, NetModell } from '#lib/netzwerk/typen.ts';
	import { ansichtSauber } from '#lib/netzwerk/typen.ts';
	import { PAL, ICON, TYN, at, dp, sceneEtagen, sceneFlat, sceneRack, sceneSeg, nodeFarbe, nodeIcon, sichtbar, zahl, zoneFarbe, type Ctx, type Sel, type Szene, type Farbe } from './netzwerk/szenen.ts';

	let {
		title = '',
		layout = '',
		stil = '',
		fx = '',
		seite = '',
		kachel = 'ja',
		ansicht = null
	}: { kachel?: string; title?: string; layout?: string; stil?: string; fx?: string; seite?: string; ansicht?: Partial<NetAnsicht> | null } = $props();

	type Daten = NetModell & { ansicht: NetAnsicht };
	let d = $state<Daten | null>(null);
	let fehler = $state('');
	let sim = $state(false);
	let cw = $state(0);
	let ch = $state(0);
	let sel = $state<Sel>({ k: 'n', id: '' });
	let zsel = $state<string | null>(null);
	let floor = $state('alle');
	let camL = $state<string | null>(null);
	let sceneEl = $state<SVGGElement>();
	let partsEl = $state<SVGGElement>();

	async function load() {
		try {
			const r = await fetch('/api/netzwerk' + (sim ? '?sim=1' : ''));
			if (!r.ok) throw new Error();
			d = (await r.json()) as Daten;
			fehler = d.fehler ? tr(d.fehler) : '';
		} catch {
			fehler = tr('Netzwerkdaten nicht erreichbar');
		}
	}

	let S = $derived.by((): NetAnsicht => {
		const base = ansichtSauber({ ...(d?.ansicht ?? {}), ...(ansicht ?? {}) });
		return ansichtSauber({ ...base, layout: (layout || base.layout) as NetAnsicht['layout'], stil: (stil || base.stil) as NetAnsicht['stil'], fx: (fx || base.fx) as NetAnsicht['fx'], cam: (camL ?? base.cam) as NetAnsicht['cam'] });
	});
	let p = $derived(PAL[S.stil]);
	let side = $derived(seite === 'ja' || (seite !== 'nein' && cw > 0 && ch > 0 && cw / ch >= 1.4));
	let SW = $derived(side ? 1280 : 940);
	let sc = $derived(cw && ch ? Math.min(cw / SW, ch / 800) : 0);
	let gw = $derived(d?.nodes.find((n) => n.kind === 'gw'));
	let wans = $derived(d?.nodes.filter((n) => n.kind === 'wan') ?? []);
	let wanDown = $derived(!!d && (d.wanDown || wans.some((w, i) => i === 0 && !w.online)));
	let wanText = $derived(wans.map((w) => `${w.name} ${tr(!w.online ? 'offline' : w.standby ? 'in Bereitschaft' : 'aktiv')}`).join(' · ') || (d?.quelle === 'demo' ? '' : tr('Internet')));
	let zf = $derived(d ? zoneFarbe(d) : () => 'line' as Farbe);
	let reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

	// ---------- Szene ----------
	let lay: Szene = { svg: '', links: [], pos: {}, cpos: {}, cl: false, h: 704 };
	let viewH = $state(704);
	let ang = 0.55;
	const t0 = performance.now();
	function ctx(): Ctx | null {
		if (!d) return null;
		return { m: d, S, p, sel, zsel, ang, tt: (performance.now() - t0) / 1000, floor };
	}
	function draw() {
		const c = ctx();
		if (!c || !sceneEl || S.layout === 'kacheln') return;
		lay = S.layout === 'etagen' ? sceneEtagen(c) : S.layout === 'segmente' ? sceneSeg(c) : S.layout === 'rack' ? sceneRack(c, performance.now()) : sceneFlat(c);
		sceneEl.innerHTML = lay.svg;
		if (viewH !== lay.h) viewH = lay.h;
	}
	type Part = { l?: number; c0?: string; t: number; v: number; rev: boolean; c?: Farbe };
	let parts: Part[] = [];
	const bursts: { id: string; t: number; off?: boolean }[] = [];
	function seed() {
		parts = [];
		if (S.fx === 'aus' || reduced) return;
		lay.links.forEach((l, i) => {
			if (!l.act) return;
			const n = S.fx === 'dezent' ? (l.g >= 2.4 ? 3 : 1) : l.g >= 2.4 ? 7 : 3;
			for (let k = 0; k < n; k++) parts.push({ l: i, t: k / n, v: (0.0018 + Math.random() * 0.0016) * (l.g >= 2.4 ? 1.4 : 1) * (S.fx === 'dezent' ? 0.6 : 1), rev: S.layout !== 'segmente' && Math.random() < 0.3, c: l.col || (k % 3 ? 'line' : 'vio') });
		});
		if (S.fx === 'lebendig' && lay.cl && d) for (const c of d.clients) if (c.active && lay.cpos[c.id]) parts.push({ c0: c.id, t: Math.random(), v: 0.004 + Math.random() * 0.004, rev: Math.random() < 0.5 });
	}

	// neu zeichnen, wenn sich Daten oder Einstellungen ändern
	$effect(() => {
		void [d, S, sel, zsel, floor, sceneEl, p];
		draw();
		seed();
	});

	// Auswahl gültig halten
	$effect(() => {
		if (!d) return;
		const s = sel;
		const ok = s.k === 'n' ? d.nodes.some((n) => n.id === s.id) : s.k === 'c' ? d.clients.some((c) => c.id === s.id) : s.k === 'p' ? S.layout === 'rack' : S.layout === 'segmente';
		if (!ok) sel = { k: 'n', id: gw?.id ?? d.nodes[0]?.id ?? '' };
		if (S.layout !== 'segmente' && zsel) zsel = null;
	});

	// neue Ereignisse → Ring um den Client
	let lastEv = Date.now();
	$effect(() => {
		if (!d) return;
		for (const e of d.events) if (e.t > lastEv && e.client) bursts.push({ id: e.client, t: performance.now(), off: e.off });
		lastEv = Math.max(lastEv, ...d.events.map((e) => e.t));
	});

	let drag: { x: number; a: number; tg: Element | null; moved: boolean } | null = null;
	let rackT = 0;
	function frame(now: number) {
		if (S.layout === 'etagen' && (S.rot || (S.cov && S.fx === 'lebendig'))) {
			if (S.rot && !drag && !reduced) ang += 0.0022;
			draw();
		} else if (S.layout === 'rack' && now - rackT > 1500 && S.fx !== 'aus') {
			rackT = now;
			draw();
		}
		if (partsEl && S.layout !== 'kacheln' && d) {
			let h = '';
			for (const q of parts) {
				q.t = (q.t + q.v) % 1;
				let pt: [number, number], col: string;
				if (q.c0 != null) {
					const c = d.clients.find((x) => x.id === q.c0);
					const a = c ? lay.pos[c.parent] : undefined,
						b = lay.cpos[q.c0];
					if (!c || !a || !b || !sichtbar(S, c)) continue;
					pt = at([a, b], q.rev ? 1 - q.t : q.t);
					col = p[zf(c.zone)];
				} else {
					const l = lay.links[q.l!];
					if (!l || !l.act) continue;
					pt = at(l.pts, q.rev ? 1 - q.t : q.t);
					col = p[q.c ?? 'line'];
				}
				h += `<circle cx="${pt[0].toFixed(1)}" cy="${pt[1].toFixed(1)}" r="${q.c0 != null ? 2 : 2.6}" fill="${col}"/>`;
				if (p.glow) h += `<circle cx="${pt[0].toFixed(1)}" cy="${pt[1].toFixed(1)}" r="7" fill="${col}" opacity=".16"/>`;
			}
			for (let i = bursts.length - 1; i >= 0; i--) {
				const b = bursts[i],
					k = (now - b.t) / 1400;
				if (k > 1) {
					bursts.splice(i, 1);
					continue;
				}
				const q = lay.cpos[b.id];
				const c = d.clients.find((x) => x.id === b.id);
				if (!q || S.fx === 'aus') continue;
				h += `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="${(10 + k * 34).toFixed(1)}" fill="none" stroke="${b.off || !c ? p.red : p[zf(c.zone)]}" stroke-width="2" opacity="${(1 - k).toFixed(2)}"/>`;
			}
			partsEl.innerHTML = h;
		}
		if (!reduced) raf = requestAnimationFrame(frame);
	}
	let raf = 0;
	onMount(() => {
		load();
		const iv = setInterval(load, 15_000);
		raf = requestAnimationFrame(frame);
		return () => (clearInterval(iv), cancelAnimationFrame(raf));
	});

	// ---------- Bedienung ----------
	function pick(tg: Element | null) {
		const ds = (tg as HTMLElement | null)?.dataset;
		if (!ds) return;
		if (ds.n) sel = { k: 'n', id: ds.n };
		else if (ds.c) sel = sel.k === 'c' && sel.id === ds.c ? { k: 'n', id: '' } : { k: 'c', id: ds.c }; // nochmal tippen = wieder alle Flüsse
		else if (ds.r) sel = { k: 'r', i: +ds.r };
		else if (ds.p) {
			const [a, b] = ds.p.split(':');
			sel = { k: 'p', d: a, i: +b };
		} else if (ds.z) {
			zsel = zsel === ds.z ? null : ds.z;
			sel = { k: 'z', z: ds.z };
		}
	}
	function down(e: PointerEvent) {
		drag = { x: e.clientX, a: ang, tg: (e.target as Element).closest('[data-n],[data-c],[data-r],[data-p],[data-z]'), moved: false };
		(e.currentTarget as Element).setPointerCapture(e.pointerId);
	}
	function move(e: PointerEvent) {
		if (!drag) return;
		const dx = (e.clientX - drag.x) / (sc || 1);
		if (Math.abs(dx) > 6) drag.moved = true;
		if (drag.moved && S.layout === 'etagen') {
			ang = drag.a + dx * 0.008;
			draw();
		}
	}
	function up() {
		if (drag && !drag.moved) pick(drag.tg);
		drag = null;
	}
	async function simulieren() {
		sim = !sim;
		await load();
		if (wans[0]) sel = { k: 'n', id: wans[0].id };
	}

	// ---------- Seitenleiste ----------
	const nodeName = (id: string) => d?.nodes.find((n) => n.id === id)?.name ?? '';
	const zoneName = (id: string) => (id === 'wan' ? tr('Internet') : (d?.zones.find((z) => z.id === id)?.name ?? id));
	const speedTxt = (s: number) => (s >= 1000 ? zahl(s / 1000, 1) + ' Gbit/s' : s + ' Mbit/s');
	const hm = (t: number) => new Date(t).toLocaleTimeString(gebiet(), { hour: '2-digit', minute: '2-digit' });
	const evTxt = (s: string) => {
		const [a, ...r] = s.split(' · ');
		return [tr(a), ...r].join(' · ');
	};
	let det = $derived.by(() => {
		if (!d) return null;
		const s = sel;
		if (s.k === 'c') {
			const c = d.clients.find((x) => x.id === s.id);
			if (!c) return null;
			const q = c.signal == null ? '' : c.signal > -55 ? tr('sehr gut') : c.signal > -67 ? tr('gut') : tr('schwach');
			return {
				icon: c.type,
				col: p[zf(c.zone)],
				h: c.name,
				sub: `${tr(TYN[c.type] ?? 'Gerät')} · ${tr('Netz')} ${zoneName(c.zone)}`,
				rows: [[tr('Verbunden mit'), nodeName(c.parent)], [tr('IP'), c.ip || '–'], ...(c.wired ? [[tr('Verbindung'), tr('Kabel')]] : [[tr('Signal'), c.signal != null ? `${c.signal} dBm · ${q}` : '–'], [tr('Band'), c.band ?? '–']]), [tr('Datenmenge'), zahl(c.gb, 1) + ' GB'], [tr('Aktivität'), c.active ? tr('überträgt') : tr('ruhig')]]
			};
		}
		if (s.k === 'r') {
			const r = d.rules[s.i];
			if (!r) return null;
			const col = r.action === 'allow' ? p.mint : r.action === 'limit' ? p.amb : p.red;
			return { icon: 'shield', col, h: `${zoneName(r.from)} → ${zoneName(r.to)}`, sub: tr(r.name), rows: [[tr('Aktion'), r.action === 'allow' ? tr('erlaubt') : r.action === 'limit' ? tr('eingeschränkt') : tr('blockiert')], [tr('Ports'), tr(r.ports)], ...(r.hits ? [[r.action === 'block' ? tr('Blockiert heute') : tr('Verbindungen heute'), zahl(r.hits)]] : [])] };
		}
		if (s.k === 'z') {
			if (s.z === 'wan') return { icon: 'globe', col: p.mint, h: tr('Internet'), sub: wanText, rows: d.blocked != null ? [[tr('Blockiert von außen'), zahl(d.blocked)]] : [] };
			const z = d.zones.find((x) => x.id === s.z);
			if (!z) return null;
			const out = d.rules.filter((r) => r.from === z.id);
			return {
				icon: 'shield',
				col: p[zf(z.id)],
				h: z.name,
				sub: `VLAN ${z.vlan}${z.subnet ? ' · ' + z.subnet : ''}`,
				rows: [[tr('Geräte'), String(d.clients.filter((c) => c.zone === z.id).length + d.nodes.filter((n) => n.zone === z.id).length)], [tr('Darf zu'), out.filter((r) => r.action !== 'block').map((r) => zoneName(r.to)).join(', ') || '–'], [tr('Gesperrt zu'), out.filter((r) => r.action === 'block').map((r) => zoneName(r.to)).join(', ') || '–'], [tr('Isoliert'), z.isolated ? tr('ja') : tr('nein')]]
			};
		}
		if (s.k === 'p') {
			const n = d.nodes.find((x) => x.id === s.d);
			const pt = n?.ports?.[s.i];
			if (!n || !pt) return null;
			return { icon: nodeIcon(n), col: nodeFarbe(ctx()!, n), h: `${tr('Port')} ${pt.name}`, sub: n.name, rows: pt.speed ? [[tr('Gerät'), pt.peer || '–'], [tr('Geschwindigkeit'), speedTxt(pt.speed)], [tr('PoE'), pt.poe ? zahl(pt.poe, 1) + ' W' : '–'], ...(pt.uplink ? [[tr('Uplink'), tr('ja')]] : [])] : [[tr('Status'), tr('frei')]] };
		}
		const n = d.nodes.find((x) => x.id === s.id) ?? gw;
		if (!n) return null;
		const cl = d.clients.filter((c) => c.parent === n.id).length;
		const fl = S.layout === 'etagen' ? d.etagen.find((e) => e.at[n.id])?.name : '';
		return { icon: nodeIcon(n), col: nodeFarbe(ctx()!, n), h: n.name, sub: tr(n.sub) + (fl ? ' · ' + tr(fl) : ''), rows: [...n.details.map(([a, b]) => [tr(a), tr(b)]), ...(!n.online && n.kind !== 'wan' ? [[tr('Status'), tr('offline')]] : []), ...(cl ? [[tr('Clients'), String(cl)]] : [])] };
	});
	let matrix = $derived.by(() => {
		if (!d || S.layout !== 'segmente' || !d.rules.length) return null;
		const ks = d.zones.filter((z) => !S.hidden.includes(z.id)).slice(0, 5);
		const cell = (a: string, b: string) => {
			if (a === b) return { t: '·', c: 'var(--nz-mut)' };
			const r = d!.rules.find((r) => r.from === a && r.to === b);
			const v = r ? r.action : d!.zones.find((z) => z.id === a)?.isolated && b !== 'wan' ? 'block' : 'allow';
			return { t: v === 'allow' ? '✓' : v === 'limit' ? '◐' : '✕', c: v === 'allow' ? p.mint : v === 'limit' ? p.amb : p.red };
		};
		return { ks, cell };
	});
	let top = $derived(d ? d.clients.filter((c) => c.gb > 0).sort((a, b) => b.gb - a.gb).slice(0, 5) : []);
	let spark = $derived.by(() => {
		const v = d?.verlauf ?? [];
		if (!v.some((x) => x > 0)) return null;
		const mx = Math.max(...v),
			pts = v.map((x, i) => [(i * 170) / (v.length - 1), 38 - (x / mx) * 34] as [number, number]);
		return { line: dp(pts), area: dp(pts) + 'L170,40L0,40Z' };
	});
	let legend = $derived.by((): [string, string][] => {
		if (!d || S.layout === 'kacheln') return [];
		if (S.layout === 'rack') return [[p.vio, '2,5 Gbit/s+'], [p.line, '1 Gbit/s'], [p.amb, '100 Mbit/s'], [p.idle, tr('frei')]];
		const z = d.zones.filter((q) => !S.hidden.includes(q.id)).map((q) => [p[zf(q.id)], q.name] as [string, string]);
		if (S.layout === 'segmente') z.push([p.mint, tr('erlaubt')], [p.amb, tr('eingeschränkt')], [p.red, tr('blockiert')]);
		return z;
	});
	let etagenBtns = $derived(d?.etagen.map((e, i) => [String(i), e.name] as [string, string]) ?? []);
	let tiles = $derived.by(() => {
		if (!d || S.layout !== 'kacheln') return [];
		return d.nodes
			.filter((n) => n.kind === 'ap' || n.kind === 'sw')
			.map((n) => {
				const cl = d!.clients.filter((c) => c.parent === n.id && sichtbar(S, c));
				const ex = d!.nodes.filter((x) => x.kind === 'dev' && x.parent === n.id);
				const u = n.radios?.[0]?.util ?? Math.min(90, cl.length * 9 + 8);
				return { n, cl, ex, u };
			});
	});
	const ic = (k: string) => ICON[k] ?? ICON.pi;
</script>

<div class="nz relative h-full w-full overflow-hidden" class:nz-frei={kachel === 'nein'} data-t={S.stil} bind:clientWidth={cw} bind:clientHeight={ch}>
	{#if sc}
		<div class="nz-stage" style="width:{SW}px;height:800px;transform:translate({(cw - SW * sc) / 2}px,{(ch - 800 * sc) / 2}px) scale({sc})">
			<div class="nz-top">
				<h2>{title || tr('Netzwerk')}<small>{fehler || wanText}{d?.quelle === 'demo' ? ' · ' + tr('Beispielnetz') : ''}</small></h2>
				{#if S.sp && spark}
					<div class="nz-spark"><svg width="170" height="40" viewBox="0 0 170 40" aria-hidden="true"><path d={spark.area} fill={p.line} fill-opacity=".14" /><path d={spark.line} fill="none" stroke={p.line} stroke-width="1.6" /></svg><span>{tr('Download 24 Std')}</span></div>
				{/if}
				{#if d}
					<div class="nz-kpi"><b>{zahl(d.down)}<i>Mbit/s</i></b><span>{tr('Download')}</span></div>
					<div class="nz-kpi"><b>{zahl(d.up)}<i>Mbit/s</i></b><span>{tr('Upload')}</span></div>
					<div class="nz-kpi"><b>{d.clients.length}</b><span>{tr('Clients')}</span></div>
					{#if d.blocked != null}<div class="nz-kpi"><b>{zahl(d.blocked)}</b><span>{tr('blockiert heute')}</span></div>{/if}
				{/if}
			</div>

			<svg class="nz-net" style:display={S.layout === 'kacheln' ? 'none' : 'block'} viewBox="0 0 940 {viewH}" role="img" aria-label={tr('Netzwerkdiagramm')} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={() => (drag = null)}>
				<defs>
					<filter id="nzGl" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4" /></filter>
					<radialGradient id="nzCore" cx="35%" cy="30%"><stop offset="0" stop-color="#2a3a63" /><stop offset="1" stop-color="#0d1426" /></radialGradient>
					<radialGradient id="nzCore2" cx="35%" cy="30%"><stop offset="0" stop-color="#1d4a47" /><stop offset="1" stop-color="#08191b" /></radialGradient>
				</defs>
				<g bind:this={sceneEl}></g>
				<g bind:this={partsEl} pointer-events="none"></g>
			</svg>

			{#if S.layout === 'kacheln'}
				<div class="nz-tiles">
					{#each tiles as t (t.n.id)}
						<div class="nz-tile" role="button" tabindex="0" onclick={() => (sel = { k: 'n', id: t.n.id })} onkeydown={(e) => e.key === 'Enter' && (sel = { k: 'n', id: t.n.id })}>
							<header>
								<svg width="26" height="26" viewBox="-12 -12 24 24" aria-hidden="true"><path d={ic(nodeIcon(t.n))} fill="none" stroke={nodeFarbe(ctx()!, t.n)} stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" /></svg>
								<b>{t.n.name}</b><span>{t.n.sub} · {t.cl.length + t.ex.length} {tr('Geräte')}</span>
							</header>
							<div class="nz-bar"><i style="width:{t.u}%;background:{t.u > 35 ? p.amb : p.line}"></i></div>
							<div class="nz-chips">
								{#each t.ex as e (e.id)}
									<button type="button" class="nz-chip" onclick={(ev) => (ev.stopPropagation(), (sel = { k: 'n', id: e.id }))}><svg width="18" height="18" viewBox="-12 -12 24 24" aria-hidden="true"><path d={ic(nodeIcon(e))} fill="none" stroke={p.vio} stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" /></svg>{e.name}</button>
								{/each}
								{#each t.cl.slice(0, 40) as c (c.id)}
									<button type="button" class="nz-chip" style="border-color:{p[zf(c.zone)]}66" onclick={(ev) => (ev.stopPropagation(), (sel = { k: 'c', id: c.id }))}><svg width="18" height="18" viewBox="-12 -12 24 24" aria-hidden="true"><path d={ic(c.type)} fill="none" stroke={p[zf(c.zone)]} stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" /></svg>{S.labels === 'namen' ? c.name : ''}</button>
								{/each}
								{#if t.cl.length > 40}<span class="nz-chip">+{t.cl.length - 40}</span>{/if}
							</div>
						</div>
					{/each}
				</div>
			{/if}

			{#if S.layout === 'etagen'}
				<div class="nz-ov">
					{#each [['alle', tr('Alle')], ...etagenBtns] as [v, l] (v)}
						<button type="button" aria-pressed={floor === v} onclick={() => (floor = v)}>{l}</button>
					{/each}
					<i></i>
					{#each [['iso', tr('Iso')], ['steil', tr('Von oben')], ['flach', tr('Flach')]] as [v, l] (v)}
						<button type="button" aria-pressed={S.cam === v} onclick={() => (camL = v)}>{l}</button>
					{/each}
				</div>
			{/if}

			{#if wanDown && S.wanw}<div class="nz-alarm">{tr('Internet-Ausfall')}: {wans[0]?.name ?? ''} offline{wans[1]?.online ? ' – ' + tr('Umschaltung auf') + ' ' + wans[1].name : ''}</div>{/if}

			{#if legend.length}
				<div class="nz-leg">
					{#each legend as [c, l], i (i)}<span><i style="background:{c}"></i>{l}</span>{/each}
				</div>
			{/if}

			{#if side}
				<div class="nz-side">
					{#if det}
						<div class="nz-card">
							<h3><svg width="26" height="26" viewBox="-12 -12 24 24" aria-hidden="true"><path d={ic(det.icon)} fill="none" stroke={det.col} stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" /></svg>{det.h}</h3>
							<div class="nz-sub">{det.sub}</div>
							{#each det.rows as [a, b], i (i)}<div class="nz-row"><span>{a}</span><span>{b}</span></div>{/each}
						</div>
					{/if}
					{#if matrix}
						<div class="nz-card">
							<div class="nz-sub">{tr('Firewall-Matrix (Zeile darf zu Spalte)')}</div>
							<table class="nz-mx">
								<tbody>
									<tr><th></th>{#each matrix.ks as k (k.id)}<th>{k.name.slice(0, 5)}</th>{/each}<th>{tr('Netz')}</th></tr>
									{#each matrix.ks as a (a.id)}
										<tr>
											<th style="text-align:left">{a.name.slice(0, 5)}</th>
											{#each [...matrix.ks.map((k) => k.id), 'wan'] as b (b)}
												{@const c = matrix.cell(a.id, b)}
												<td style="color:{c.c}">{c.t}</td>
											{/each}
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
					{:else if d && d.events.length && S.layout !== 'segmente'}
						<div class="nz-card">
							<div class="nz-sub">{tr('Ereignisse')}</div>
							<div class="nz-ev">
								{#each d.events.slice(0, 4) as e, i (i)}<div><time>{hm(e.t)}</time><span><b>{e.name}</b> {evTxt(e.text)}</span></div>{/each}
							</div>
						</div>
					{/if}
					{#if S.tp && top.length}
						<div class="nz-card">
							<div class="nz-sub">{tr('Top-Verbraucher')}</div>
							<div class="nz-top5">
								{#each top as c (c.id)}<div><span>{c.name}</span><span>{zahl(c.gb, 1)} GB</span><em><i style="width:{Math.round((c.gb / top[0].gb) * 100)}%;background:{p[zf(c.zone)]}"></i></em></div>{/each}
							</div>
						</div>
					{/if}
					{#if d?.quelle === 'demo' && wans.length > 1}
						<button type="button" class="nz-sbtn" class:on={sim} onclick={simulieren}>{sim ? tr('Internet wiederherstellen') : tr('Internet-Ausfall simulieren')}</button>
					{/if}
				</div>
			{/if}
		</div>
	{/if}
</div>

<style>
	.nz {
		--nz-ink: #e8eef8;
		--nz-mut: #8a97b0;
		--nz-cb: rgba(255, 255, 255, 0.05);
		--nz-cl: rgba(255, 255, 255, 0.09);
		color: var(--nz-ink);
		border-radius: 28px;
		background: radial-gradient(1200px 700px at 30% 40%, #0d1a33 0%, #070b16 60%);
	}
	.nz[data-t='graphit'] {
		background: #121418;
		--nz-mut: #8b919c;
	}
	.nz[data-t='aurora'] {
		background: radial-gradient(900px 600px at 70% 20%, #123a3a 0%, #071417 55%, #05090f 100%);
	}
	.nz[data-t='hell'] {
		--nz-ink: #1c2536;
		--nz-mut: #5d6a80;
		--nz-cb: #ffffff;
		--nz-cl: #e2e8f0;
		background: linear-gradient(160deg, #f6f9fc, #e9eff6);
	}
	.nz[data-t='papier'] {
		--nz-ink: #2d2a26;
		--nz-mut: #776e62;
		--nz-cb: #fffdf8;
		--nz-cl: #e6dccb;
		background: #f3eee4;
	}
	/* Ohne Kachel: frei auf dem Seitenhintergrund (Stil bestimmt nur noch Schrift- und Linienfarben) */
	.nz.nz-frei {
		background: none;
		border-radius: 0;
	}
	.nz-stage {
		position: absolute;
		left: 0;
		top: 0;
		transform-origin: 0 0;
		touch-action: none;
		font-size: 16px;
		line-height: 1.5;
	}
	.nz-top {
		position: absolute;
		left: 36px;
		right: 36px;
		top: 24px;
		display: flex;
		align-items: flex-end;
		gap: 30px;
	}
	.nz-top h2 {
		font-weight: 500;
		font-size: 34px;
		margin: 0;
		letter-spacing: -0.5px;
		flex: 1;
		min-width: 0;
		line-height: 1.2;
	}
	.nz-top h2 small {
		display: block;
		font-size: 14px;
		color: var(--nz-mut);
		font-weight: 400;
		letter-spacing: 0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.nz-spark {
		display: grid;
		justify-items: end;
	}
	.nz-spark span,
	.nz-kpi span {
		font-size: 13px;
		color: var(--nz-mut);
	}
	.nz-kpi {
		text-align: right;
	}
	.nz-kpi b {
		display: block;
		font: 500 28px 'Geist Mono', ui-monospace, monospace;
		letter-spacing: -1px;
	}
	.nz-kpi b i {
		font-style: normal;
		font-size: 15px;
		color: var(--nz-mut);
		margin-left: 3px;
	}
	.nz-net {
		position: absolute;
		left: 0;
		top: 96px;
		width: 940px;
		height: 704px;
		cursor: grab;
	}
	.nz-tiles {
		position: absolute;
		left: 28px;
		top: 110px;
		width: 890px;
		bottom: 56px;
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 12px;
		align-content: start;
		overflow: hidden;
	}
	.nz-tile {
		background: var(--nz-cb);
		border: 1px solid var(--nz-cl);
		border-radius: 18px;
		padding: 14px 16px;
		cursor: pointer;
	}
	.nz-tile header {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.nz-tile header b {
		font-weight: 500;
		font-size: 16px;
		flex: 1;
	}
	.nz-tile header span {
		font-size: 13px;
		color: var(--nz-mut);
	}
	.nz-bar {
		height: 6px;
		border-radius: 3px;
		background: var(--nz-cl);
		margin: 10px 0;
	}
	.nz-bar i {
		display: block;
		height: 100%;
		border-radius: 3px;
	}
	.nz-chips {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.nz-chip {
		display: flex;
		align-items: center;
		gap: 5px;
		font-size: 12px;
		padding: 3px 8px 3px 4px;
		border-radius: 99px;
		border: 1px solid var(--nz-cl);
		color: var(--nz-ink);
		background: none;
	}
	.nz-side {
		position: absolute;
		right: 28px;
		top: 112px;
		width: 300px;
		bottom: 24px;
		display: flex;
		flex-direction: column;
		gap: 10px;
		overflow: hidden;
	}
	.nz-card {
		background: var(--nz-cb);
		border: 1px solid var(--nz-cl);
		border-radius: 18px;
		padding: 14px 16px;
	}
	.nz-card h3 {
		margin: 0 0 2px;
		font-size: 19px;
		font-weight: 500;
		display: flex;
		align-items: center;
		gap: 10px;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.nz-sub {
		color: var(--nz-mut);
		font-size: 13px;
		margin-bottom: 8px;
	}
	.nz-row {
		display: flex;
		justify-content: space-between;
		gap: 10px;
		font-size: 14px;
		padding: 3px 0;
		border-top: 1px solid var(--nz-cl);
	}
	.nz-row span:first-child {
		color: var(--nz-mut);
		flex: none;
	}
	.nz-row span:last-child {
		font-family: 'Geist Mono', ui-monospace, monospace;
		text-align: right;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.nz-ev {
		font-size: 13px;
		color: var(--nz-mut);
		display: grid;
		gap: 4px;
	}
	.nz-ev div {
		display: flex;
		gap: 8px;
	}
	.nz-ev b {
		font-weight: 500;
		color: var(--nz-ink);
	}
	.nz-ev time {
		font-family: 'Geist Mono', ui-monospace, monospace;
		flex: none;
	}
	.nz-top5 {
		display: grid;
		gap: 5px;
		font-size: 13px;
	}
	.nz-top5 div {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 2px 8px;
	}
	.nz-top5 em {
		grid-column: 1/3;
		height: 4px;
		border-radius: 2px;
		background: var(--nz-cl);
	}
	.nz-top5 em i {
		display: block;
		height: 100%;
		border-radius: 2px;
	}
	.nz-top5 span:last-of-type {
		font-family: 'Geist Mono', ui-monospace, monospace;
		color: var(--nz-mut);
	}
	.nz-mx {
		width: 100%;
		border-collapse: collapse;
		font-size: 12px;
		text-align: center;
	}
	.nz-mx th {
		font-weight: 500;
		color: var(--nz-mut);
		padding: 3px 2px;
	}
	.nz-mx td {
		padding: 4px 2px;
		border-top: 1px solid var(--nz-cl);
		font-weight: 600;
	}
	.nz-sbtn {
		font-size: 14px;
		font-weight: 500;
		color: var(--nz-ink);
		background: var(--nz-cb);
		border: 1px solid var(--nz-cl);
		border-radius: 14px;
		padding: 10px 14px;
		text-align: left;
	}
	.nz-sbtn.on {
		border-color: #ff4d5e;
		color: #ff6b7a;
	}
	.nz-alarm {
		position: absolute;
		left: 330px;
		top: 100px;
		padding: 8px 14px;
		border-radius: 12px;
		background: rgba(255, 77, 94, 0.14);
		border: 1px solid rgba(255, 77, 94, 0.5);
		color: #ff8794;
		font-size: 14px;
		pointer-events: none;
	}
	.nz-ov {
		position: absolute;
		left: 30px;
		top: 106px;
		display: flex;
		gap: 6px;
		flex-wrap: wrap;
		max-width: 600px;
	}
	.nz-ov button {
		font-size: 13px;
		color: var(--nz-ink);
		background: var(--nz-cb);
		border: 1px solid var(--nz-cl);
		border-radius: 10px;
		padding: 7px 11px;
	}
	.nz-ov button[aria-pressed='true'] {
		border-color: #19d3c5;
		color: #19d3c5;
	}
	.nz-ov i {
		width: 10px;
	}
	.nz-leg {
		position: absolute;
		left: 36px;
		bottom: 20px;
		display: flex;
		flex-wrap: wrap;
		gap: 4px 16px;
		font-size: 13px;
		color: var(--nz-mut);
		pointer-events: none;
		max-width: 880px;
	}
	.nz-leg i {
		display: inline-block;
		width: 10px;
		height: 10px;
		border-radius: 50%;
		margin-right: 6px;
		vertical-align: -1px;
	}
	.nz :global(.nz-node) {
		cursor: pointer;
	}
	.nz :global(.nz-lbl) {
		fill: var(--nz-ink);
		font-size: 14px;
		font-weight: 500;
	}
	.nz :global(.nz-lbl2) {
		fill: var(--nz-mut);
		font-size: 12px;
	}
	.nz :global(.nz-cn) {
		fill: var(--nz-mut);
		font-size: 11px;
	}
	.nz :global(.nz-fl) {
		fill: var(--nz-mut);
		font-size: 13px;
		font-weight: 500;
	}
	.nz :global(.nz-zt) {
		fill: var(--nz-ink);
		font-size: 16px;
		font-weight: 500;
	}
	.nz :global(.nz-mono) {
		font-family: 'Geist Mono', ui-monospace, monospace;
	}
	@keyframes nzPulse {
		0%,
		100% {
			opacity: 0.3;
		}
		50% {
			opacity: 0.95;
		}
	}
	@keyframes nzBlink {
		0%,
		100% {
			opacity: 1;
		}
		50% {
			opacity: 0.2;
		}
	}
	.nz :global(.nz-down .nz-halo) {
		animation: nzPulse 1.2s infinite;
	}
	.nz :global(.nz-led) {
		animation: nzBlink 0.9s infinite;
	}
	@media (prefers-reduced-motion: reduce) {
		.nz :global(.nz-down .nz-halo),
		.nz :global(.nz-led) {
			animation: none;
		}
	}
</style>
