<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Energiefluss: Lichtpunkte fließen zwischen PV, Netz, Haus, Akku und Auto (Canvas, flüssig auf Tablets)
	import { onMount } from 'svelte';
	import { useLive } from '#lib/live.svelte.ts';
	import { num, fmtPower, CARD, ICONS } from './util';

	let {
		pvEntity = '',
		gridEntity = '',
		gridSign = 'einspeisung',
		batteryEntity = '',
		batterySign = 'laden',
		socEntity = '',
		homeEntity = '',
		carEntity = '',
		messkonzept = '',
		z2Entity = '',
		z2Sign = 'bezug',
		title = tr('Energie jetzt'),
		w = 640,
		h = 240
	}: {
		pvEntity?: string;
		gridEntity?: string;
		gridSign?: string;
		batteryEntity?: string;
		batterySign?: string;
		socEntity?: string;
		homeEntity?: string;
		carEntity?: string;
		messkonzept?: string;
		z2Entity?: string;
		z2Sign?: string;
		title?: string;
		w?: number;
		h?: number;
	} = $props();
	const live = useLive();

	let pv = $derived(num(live.get(pvEntity)));
	// Netz: positiv = Bezug (intern)
	let grid = $derived.by(() => {
		const g = num(live.get(gridEntity));
		return g == null ? null : gridSign === 'einspeisung' ? -g : g;
	});
	// Akku: positiv = laden (intern)
	let bat = $derived.by(() => {
		const b = num(live.get(batteryEntity));
		return b == null ? null : batterySign === 'laden' ? b : -b;
	});
	let soc = $derived(num(live.get(socEntity)));
	let car = $derived(num(live.get(carEntity)));
	let total = $derived(num(live.get(homeEntity)) ?? Math.max(0, (pv ?? 0) + (grid ?? 0) - (bat ?? 0) - (car ?? 0)));
	// Messkonzept 8 (Kaskade): Z1 am Netzanschluss (= Netz-Leistung), Z2 misst den Haushaltszweig mit PV.
	// Wärmepumpe = Z1 − Z2 (positiv = Bezug). Ohne Z2-Leistung: Haus und Wärmepumpe gemeinsam.
	let mk8 = $derived(messkonzept === 'mk8');
	let z2 = $derived.by(() => {
		const v = num(live.get(z2Entity));
		return v == null ? null : z2Sign === 'einspeisung' ? -v : v;
	});
	let wp = $derived(mk8 && z2 != null && grid != null ? Math.max(0, grid - z2) : null);
	let home = $derived(wp != null ? Math.max(0, total - wp) : total);

	// Positionen relativ zur Widget-Größe
	let H = $derived(h - 44);
	let P = $derived({
		pv: [w * 0.14, H * 0.25],
		grid: [w * 0.14, H * 0.78],
		home: [w * 0.5, mk8 && wp != null && carEntity ? H * 0.36 : H * 0.5],
		bat: [w * 0.86, H * 0.25],
		car: [w * 0.86, H * 0.78],
		// Wärmepumpe: freier Platz unten rechts, sonst unter dem Haus
		wp: carEntity ? [w * 0.5, H * 0.86] : [w * 0.86, H * 0.78]
	} as Record<string, number[]>);

	type Flow = { key: string; a: number[]; b: number[]; c: number[]; n: number; v: number; color: string };
	const cnt = (x: number | null) => (x != null && Math.abs(x) > 20 ? Math.min(28, Math.round(Math.abs(x) / 180) + 5) : 0);
	function flow(from: string, to: string, x: number | null, color: string, bend: number): Flow {
		const a = P[from], b = P[to];
		const n = cnt(x);
		return { key: `${from}-${to}-${n}`, a, b, c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + bend], n, v: 0.004 + Math.min(Math.abs(x ?? 0), 4000) / 600000, color };
	}
	let flows = $derived([
		pvEntity ? flow('pv', 'home', pv, '#FFC978', -H * 0.12) : null,
		gridEntity ? ((grid ?? 0) >= 0 ? flow('grid', 'home', grid, '#A9B8FF', H * 0.12) : flow('home', 'grid', -(grid ?? 0), '#A9B8FF', H * 0.12)) : null,
		batteryEntity || socEntity ? ((bat ?? 0) >= 0 ? flow('home', 'bat', bat, '#8FF0C4', -H * 0.12) : flow('bat', 'home', -(bat ?? 0), '#8FF0C4', -H * 0.12)) : null,
		carEntity ? flow('home', 'car', car, '#F4A6C8', H * 0.12) : null,
		wp != null ? flow('home', 'wp', wp, '#FF9F7A', carEntity ? 0 : H * 0.12) : null
	].filter((f): f is Flow => !!f));

	type Node = { k: string; text: string; d: string; color: string; big?: boolean; active: boolean };
	let nodes = $derived(
		[
			pvEntity ? { k: 'pv', text: tr('PV · ') + fmtPower(pv), d: (pv ?? 0) > 20 ? ICONS.sonne : ICONS.mond, color: '#FFC978', active: (pv ?? 0) > 20 } : null,
			gridEntity ? { k: 'grid', text: ((grid ?? 0) >= 0 ? tr('Netz · ') : tr('Einspeisung · ')) + fmtPower(grid), d: 'M12 3 6 21M12 3l6 18M8.2 14h7.6M10 8.5h4M5 21h14', color: '#A9B8FF', active: Math.abs(grid ?? 0) > 20 } : null,
			{ k: 'home', text: (mk8 && wp == null ? tr('Haus + WP · ') : tr('Haus · ')) + fmtPower(home), d: 'M3 10l9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 22V12h6v10', color: '#7EE8F0', big: true, active: true },
			batteryEntity || socEntity ? { k: 'bat', text: tr('Akku · ') + (soc != null ? Math.round(soc) + ' %' : fmtPower(bat)) + ((bat ?? 0) > 20 ? ' ↑' : (bat ?? 0) < -20 ? ' ↓' : ''), d: 'M4 7h14a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM22 11v2M6 11v2', color: '#8FF0C4', active: Math.abs(bat ?? 0) > 20 } : null,
			carEntity ? { k: 'car', text: tr('Auto · ') + fmtPower(car), d: ICONS.auto, color: '#F4A6C8', active: (car ?? 0) > 20 } : null,
			wp != null ? { k: 'wp', text: tr('Wärmepumpe · ') + fmtPower(wp), d: 'M12 3v18M5.6 6.6l12.8 10.8M5.6 17.4 18.4 6.6M9 4.5l3 2 3-2M9 19.5l3-2 3 2', color: '#FF9F7A', active: wp > 20 } : null
		].filter((n): n is Node => !!n)
	);

	let canvas: HTMLCanvasElement;
	const parts: Record<string, { t: number; o: number }[]> = {};
	onMount(() => {
		let raf = 0;
		const ctx = canvas.getContext('2d')!;
		const draw = () => {
			const dpr = 2;
			if (canvas.width !== w * dpr || canvas.height !== H * dpr) {
				canvas.width = w * dpr;
				canvas.height = H * dpr;
			}
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			ctx.clearRect(0, 0, w, H);
			for (const f of flows) {
				ctx.globalAlpha = f.n ? 0.28 : 0.12;
				ctx.strokeStyle = f.color;
				ctx.lineWidth = 2;
				ctx.setLineDash(f.n ? [] : [3, 6]);
				ctx.beginPath();
				ctx.moveTo(f.a[0], f.a[1]);
				ctx.quadraticCurveTo(f.c[0], f.c[1], f.b[0], f.b[1]);
				ctx.stroke();
				if (!f.n) continue;
				let arr = parts[f.key];
				if (!arr) {
					arr = parts[f.key] = Array.from({ length: f.n }, (_, i) => ({ t: i / f.n + Math.random() * 0.03, o: (Math.random() - 0.5) * 8 }));
				}
				ctx.setLineDash([]);
				ctx.fillStyle = f.color;
				for (const p of arr) {
					p.t = (p.t + f.v) % 1;
					const q = 1 - p.t, s = Math.sin(p.t * Math.PI);
					const x = q * q * f.a[0] + 2 * q * p.t * f.c[0] + p.t * p.t * f.b[0];
					const y = q * q * f.a[1] + 2 * q * p.t * f.c[1] + p.t * p.t * f.b[1] + p.o * s;
					ctx.globalAlpha = 0.2 + 0.8 * s;
					ctx.beginPath();
					ctx.arc(x, y, 2.4 + s, 0, 6.283);
					ctx.fill();
				}
			}
			ctx.globalAlpha = 1;
			raf = requestAnimationFrame(draw);
		};
		raf = requestAnimationFrame(draw);
		return () => cancelAnimationFrame(raf);
	});
</script>

<div class="relative h-full w-full overflow-hidden {CARD}">
	<div class="wd-eyebrow absolute top-3.5 left-5">{title}</div>
	<canvas bind:this={canvas} class="absolute left-0" style="top:44px;width:{w}px;height:{H}px" aria-hidden="true"></canvas>
	{#each nodes as n (n.k)}
		{@const size = n.big ? 68 : 52}
		<div class="absolute flex w-[150px] flex-col items-center gap-1" style="left:{P[n.k][0] - 75}px;top:{44 + P[n.k][1] - size / 2}px">
			<span
				class="node wd-orb grid place-items-center transition-shadow duration-700"
				class:act={n.active}
				style="width:{size}px;height:{size}px;--wd-c:{n.color}"
			>
				<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={n.color} stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d={n.d} /></svg>
			</span>
			<span class="rounded-full px-2 py-0.5 text-[14px] font-medium whitespace-nowrap tabular-nums" style="text-shadow:0 1px 8px var(--wd-shadow);background:rgba(var(--wd-rgb),.06)">{n.text}</span>
		</div>
	{/each}
</div>

<style>
	.node {
		box-shadow:
			inset 0 0 0 1.5px var(--wd-c),
			inset 0 1px 0 rgba(255, 255, 255, 0.2),
			0 calc(10px * var(--wd-d)) calc(20px * var(--wd-d)) calc(-6px * var(--wd-d)) var(--wd-drop);
	}
	.node.act {
		box-shadow:
			inset 0 0 0 1.5px var(--wd-c),
			inset 0 1px 0 rgba(255, 255, 255, 0.2),
			0 0 26px -2px color-mix(in srgb, var(--wd-c) 60%, transparent),
			0 calc(10px * var(--wd-d)) calc(20px * var(--wd-d)) calc(-6px * var(--wd-d)) var(--wd-drop);
		animation: beat 2.4s ease-in-out infinite;
	}
	@keyframes beat {
		50% {
			transform: scale(1.04);
		}
	}
</style>
