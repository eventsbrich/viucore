<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Sonne & Mond: Tagesbogen mit wandernder Sonne, Auf-/Untergang, Tageslänge und Mondphase
	import { onMount } from 'svelte';
	import { useLive } from '#lib/live.svelte.ts';
	import { uid } from '#lib/util.ts';

	let { entity = 'sun.sun', moon = 'ja' }: { entity?: string; moon?: string } = $props();
	const live = useLive();
	const gid = 'sm' + uid().slice(0, 8);
	let st = $derived(live.get(entity));
	let now = $state(Date.now());
	onMount(() => {
		const t = setInterval(() => (now = Date.now()), 60_000);
		return () => clearInterval(t);
	});

	const DAY = 864e5;
	let times = $derived.by(() => {
		const nr = st?.attributes.next_rising ? new Date(String(st.attributes.next_rising)).getTime() : NaN;
		const ns = st?.attributes.next_setting ? new Date(String(st.attributes.next_setting)).getTime() : NaN;
		if (Number.isNaN(nr) || Number.isNaN(ns)) return null;
		const up = st?.state === 'above_horizon';
		// heutigen Auf-/Untergang aus den „nächsten“ Zeiten ableiten
		if (up) return { rise: nr - DAY, set: ns, up };
		const sameDay = new Date(nr).toDateString() === new Date().toDateString();
		return sameDay ? { rise: nr, set: ns, up } : { rise: nr - DAY, set: ns - DAY, up };
	});
	const hm = (ms: number) => new Date(ms).toLocaleTimeString(gebiet(), { hour: '2-digit', minute: '2-digit' });
	let p = $derived(times ? Math.max(0, Math.min(1, (now - times.rise) / (times.set - times.rise))) : 0.5);
	let up = $derived(times?.up ?? false);
	let len = $derived.by(() => {
		if (!times) return '';
		const m = Math.round(Math.abs(times.set - times.rise) / 60000) % 1440;
		return tr('{p0} h {p1} min', { p0: Math.floor(m / 60), p1: m % 60 });
	});
	// Sonne auf dem Bogen (Halbellipse 20..180, Höhe 70)
	let sx = $derived(20 + p * 160);
	let sy = $derived((1 - p) ** 2 * 86 + 2 * p * (1 - p) * -46 + p * p * 86);

	// Mondphase (synodischer Monat ab Neumond 6.1.2000 18:14 UTC)
	let phase = $derived((((now - Date.UTC(2000, 0, 6, 18, 14)) / DAY / 29.530588853) % 1 + 1) % 1);
	let illum = $derived(Math.round(((1 - Math.cos(phase * 2 * Math.PI)) / 2) * 100));
	let moonName = $derived(
		phase < 0.03 || phase > 0.97 ? tr('Neumond') : phase < 0.22 ? tr('Zunehmende Sichel') : phase < 0.28 ? tr('Erstes Viertel') : phase < 0.47 ? tr('Zunehmend') : phase < 0.53 ? tr('Vollmond') : phase < 0.72 ? tr('Abnehmend') : phase < 0.78 ? tr('Letztes Viertel') : tr('Abnehmende Sichel')
	);
	// beleuchteter Teil als Pfad: Außenbogen + Terminator-Ellipse
	let moonPath = $derived.by(() => {
		const r = 22;
		const k = Math.cos(phase * 2 * Math.PI) * r; // Breite des Terminators
		const outer = phase < 0.5 ? 1 : 0;
		const inner = phase < 0.25 ? 0 : phase < 0.5 ? 1 : phase < 0.75 ? 0 : 1;
		return `M0 ${-r} A${r} ${r} 0 0 ${outer} 0 ${r} A${Math.abs(k)} ${r} 0 0 ${inner} 0 ${-r}Z`;
	});
</script>

<div class="wd-card flex h-full w-full items-center gap-4 px-4 py-3">
	<div class="relative min-w-0 flex-1">
		<svg viewBox="0 0 200 104" class="w-full overflow-visible" aria-hidden="true">
			<defs>
				<radialGradient id="{gid}s"><stop offset="0" stop-color="#fff7d6" /><stop offset=".45" stop-color="#FFD36E" /><stop offset="1" stop-color="#FFB040" stop-opacity="0" /></radialGradient>
				<linearGradient id="{gid}a" x1="0" x2="1"><stop offset="0" stop-color="#FFB878" /><stop offset=".5" stop-color="#FFE29A" /><stop offset="1" stop-color="#C9A7FF" /></linearGradient>
			</defs>
			<line x1="6" y1="86" x2="194" y2="86" stroke="currentColor" stroke-opacity=".25" stroke-width="1.5" />
			<path d="M20 86 Q100 -46 180 86" fill="none" stroke="currentColor" stroke-opacity=".18" stroke-width="2" stroke-dasharray="3 5" />
			{#if up}
				<path d="M20 86 Q100 -46 180 86" fill="none" stroke="url(#{gid}a)" stroke-width="3" stroke-linecap="round" pathLength="1" stroke-dasharray="{p} 1" />
				<circle cx={sx} cy={sy} r="20" fill="url(#{gid}s)" />
				<circle cx={sx} cy={sy} r="8" fill="#FFE7A0" />
			{:else}
				<circle cx="100" cy="98" r="10" fill="#FFB878" opacity=".35" />
			{/if}
		</svg>
		<div class="mt-1 flex justify-between text-[13px]">
			<span><span class="wd-sub">{tr('Aufgang')}{" "}</span><b class="wd-label font-mono font-medium">{times ? hm(times.rise) : '–'}</b></span>
			<span class="wd-sub hidden sm:inline">{len}</span>
			<span><span class="wd-sub">{tr('Untergang')}{" "}</span><b class="wd-label font-mono font-medium">{times ? hm(times.set) : '–'}</b></span>
		</div>
	</div>
	{#if moon === 'ja'}
		<div class="flex w-[92px] shrink-0 flex-col items-center gap-1 text-center">
			<svg viewBox="-26 -26 52 52" width="64" height="64" aria-hidden="true" class="drop-shadow-[0_0_14px_rgba(230,230,255,.25)]">
				<circle r="22" fill="#2a2840" />
				<path d={moonPath} fill="#ECE9F7" />
				<circle cx="-7" cy="-6" r="4" fill="#000" opacity=".08" /><circle cx="6" cy="7" r="5" fill="#000" opacity=".07" /><circle cx="8" cy="-9" r="2.5" fill="#000" opacity=".07" />
			</svg>
			<span class="wd-label text-[12px] leading-tight">{moonName}</span>
			<span class="wd-sub text-[11px]">{illum} {tr('% beleuchtet')}</span>
		</div>
	{/if}
</div>
