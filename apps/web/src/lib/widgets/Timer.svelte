<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Timer (timer.*): Ring mit Restzeit, Startknöpfe, Pause/Stopp – z. B. Grill-Timer
	import { onMount } from 'svelte';
	import { useLive } from '#lib/live.svelte.ts';
	import { nameOf, CARD, ACCENTS, akzent } from './util';

	let { entity = '', name = '', presets = '5, 10, 15, 30', color = 'bernstein' }: { entity?: string; name?: string; presets?: string; color?: string } = $props();
	const live = useLive();
	let st = $derived(live.get(entity));
	let label = $derived(name || nameOf(st, tr('Timer')));
	let c = $derived(akzent(color, ACCENTS.bernstein));
	let mins = $derived(presets.split(',').map(inMinuten).filter((n) => n > 0 && n <= 1440).slice(0, 6));

	/** „30“ = Minuten, „2h“, „2 Std“ oder „1.5h“ = Stunden */
	function inMinuten(x: string) {
		const m = /^\s*(\d+(?:\.\d+)?)\s*(h|std\.?)?\s*$/i.exec(x);
		return m ? Math.round(Number(m[1]) * (m[2] ? 60 : 1)) : 0;
	}
	const knopf = (m: number) => (m < 60 ? { zahl: String(m), einheit: 'min' } : { zahl: m % 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` : String(m / 60), einheit: tr('Std') });

	let now = $state(Date.now());
	onMount(() => {
		const t = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(t);
	});
	const secs = (hms: unknown) => {
		if (typeof hms !== 'string') return 0;
		const [h, m, s] = hms.split(':').map(Number);
		return (h || 0) * 3600 + (m || 0) * 60 + (s || 0);
	};
	let total = $derived(secs(st?.attributes.duration));
	let remaining = $derived.by(() => {
		if (st?.state === 'active' && typeof st.attributes.finishes_at === 'string') return Math.max(0, (new Date(st.attributes.finishes_at).getTime() - now) / 1000);
		if (st?.state === 'paused') return secs(st.attributes.remaining);
		return 0;
	});
	let frac = $derived(total ? remaining / total : 0);
	let fmt = $derived.by(() => {
		const r = Math.ceil(remaining);
		const m = Math.floor(r / 60), s = r % 60;
		return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
	});
	const call = (service: string, data: Record<string, unknown> = {}) => live.call('timer', service, { entity_id: entity }, data);
	const start = (m: number) => call('start', { duration: `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}:00` });
	const CIRC = 2 * Math.PI * 54;
</script>

<div class="flex h-full w-full items-center gap-4 px-4 py-3 {CARD}" style="--wd-c:{c}">
	<div class="dial relative h-[128px] w-[128px] shrink-0 rounded-full">
		<svg aria-hidden="true" viewBox="0 0 124 124" class="absolute inset-0 h-full w-full -rotate-90">
			{#each Array(60) as _, i (i)}
				<line x1="62" y1="3" x2="62" y2={i % 5 ? 6 : 8} stroke="rgba(var(--wd-rgb),{i / 60 < frac ? 0.7 : 0.18})" stroke-width={i % 5 ? 1 : 1.8} transform="rotate({i * 6 + 90} 62 62)" />
			{/each}
			<circle cx="62" cy="62" r="48" fill="none" stroke={c} stroke-width="9" stroke-linecap="round" stroke-dasharray={2 * Math.PI * 48} stroke-dashoffset={2 * Math.PI * 48 * (1 - frac)} style="transition:stroke-dashoffset 1s linear;filter:drop-shadow(0 0 5px {c})" opacity={frac ? 1 : 0} />
		</svg>
		<div class="face absolute inset-[22px] flex flex-col items-center justify-center rounded-full">
			<span class="font-mono font-medium tabular-nums {fmt.length > 7 ? 'text-[15px]' : fmt.length > 5 ? 'text-[17px]' : 'text-[24px]'}" class:blink={st?.state === 'paused'}>{st?.state === 'idle' || !st ? '0:00' : fmt}</span>
			<span class="wd-ink text-[11px] font-semibold tracking-[.12em] uppercase" style="color:{st?.state === 'active' ? c : 'rgba(var(--wd-rgb),.55)'}">{st?.state === 'active' ? tr('läuft') : st?.state === 'paused' ? tr('Pause') : tr('bereit')}</span>
		</div>
	</div>
	<div class="flex min-w-0 flex-1 flex-col gap-2.5">
		<span class="wd-label truncate text-[17px]">{label}</span>
		{#if st?.state === 'active' || st?.state === 'paused'}
			<div class="flex gap-2">
				<button onclick={() => call(st?.state === 'active' ? 'pause' : 'start')} class="wd-btn h-11 flex-1 text-[14px] font-semibold">{st?.state === 'active' ? tr('Pause') : tr('Weiter')}</button>
				<button onclick={() => call('cancel')} class="wd-btn is-on h-11 flex-1 text-[14px] font-semibold">{tr('Stopp')}</button>
			</div>
		{:else}
			<div class="grid gap-2" style="grid-template-columns:repeat({Math.max(1, Math.min(mins.length, 3))},minmax(0,1fr))">
				{#each mins as m (m)}
					{@const k = knopf(m)}
					<button onclick={() => start(m)} class="wd-btn h-11 px-1 text-[14px] font-semibold"><span class="whitespace-nowrap">{k.zahl}<span class="ml-0.5 text-[11px] font-normal opacity-60">{k.einheit}</span></span></button>
				{/each}
			</div>
		{/if}
	</div>
</div>

<style>
	.dial {
		background: radial-gradient(circle at 50% 35%, rgba(var(--wd-rgb), 0.08), rgba(var(--wd-rgb), 0.02) 70%);
		box-shadow:
			inset 0 2px 6px rgba(0, 0, 0, calc(0.35 * var(--wd-d))),
			inset 0 -1px 0 rgba(255, 255, 255, 0.06);
	}
	.face {
		background: linear-gradient(180deg, var(--wd-btn-top), var(--wd-btn-bot));
		box-shadow:
			inset 0 1px 0 rgba(255, 255, 255, calc(0.15 * var(--wd-d))),
			0 calc(6px * var(--wd-d)) calc(14px * var(--wd-d)) calc(-4px * var(--wd-d)) var(--wd-drop);
	}
	.blink {
		animation: bl 1.2s steps(1) infinite;
	}
	@keyframes bl {
		50% {
			opacity: 0.35;
		}
	}
</style>
