<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Thermostat: Ring mit Ist- und Solltemperatur, Plus/Minus in 0,5-Schritten
	import { useLive } from '#lib/live.svelte.ts';
	import { nameOf, fmtNum, CARD } from './util';

	let { entity = '', name = '' }: { entity?: string; name?: string } = $props();
	const live = useLive();
	let st = $derived(live.get(entity));
	let label = $derived(name || nameOf(st, tr('Heizung')));
	let ist = $derived(st?.attributes.current_temperature as number | undefined);
	let soll = $derived(st?.attributes.temperature as number | undefined);
	let min = $derived((st?.attributes.min_temp as number | undefined) ?? 5);
	let max = $derived((st?.attributes.max_temp as number | undefined) ?? 30);
	let heating = $derived(st?.attributes.hvac_action === 'heating');
	let off = $derived(st?.state === 'off');

	// lokale Vorschau, bis Home Assistant den neuen Wert meldet
	let pending = $state<number | null>(null);
	let target = $derived(pending ?? soll);
	let timer: ReturnType<typeof setTimeout> | undefined;
	function step(d: number) {
		if (target == null) return;
		pending = Math.max(min, Math.min(max, Math.round((target + d) * 2) / 2));
		clearTimeout(timer);
		timer = setTimeout(async () => {
			const t = pending;
			try {
				await live.call('climate', 'set_temperature', { entity_id: entity }, { temperature: t });
			} finally {
				setTimeout(() => (pending = null), 1500);
			}
		}, 700);
	}
	const LEN = 292.2;
	let frac = $derived(target == null ? 0 : (target - min) / (max - min));
	let ring = $derived(heating ? '#FF9F5A' : off ? 'rgba(var(--wd-rgb), .3)' : '#FFC978');
	const BTN = 'wd-btn h-12 w-12 shrink-0 !rounded-full text-2xl';
</script>

<div class="flex h-full w-full flex-col items-center justify-center gap-2 px-3 py-3 {CARD}">
	<div class="wd-label truncate text-[15px]">{label}</div>
	<div class="flex items-center gap-3">
		<button class={BTN} aria-label={tr('Solltemperatur senken')} onclick={() => step(-0.5)}>−</button>
		<div class="relative h-[130px] w-[130px]">
			<svg aria-hidden="true" viewBox="0 0 150 150" class="h-full w-full">
				<circle cx="75" cy="75" r="62" fill="none" stroke="rgba(0,0,0,calc(.3 * var(--wd-d)))" stroke-width="14" stroke-linecap="round" stroke-dasharray="292.2 389.6" transform="rotate(135 75 76.5)" />
				<circle cx="75" cy="75" r="62" fill="none" stroke="rgba(var(--wd-rgb), .09)" stroke-width="12" stroke-linecap="round" stroke-dasharray="292.2 389.6" transform="rotate(135 75 75)" />
				<circle
					cx="75"
					cy="75"
					r="62"
					fill="none"
					stroke={ring}
					stroke-width="12"
					stroke-linecap="round"
					stroke-dasharray="{(LEN * Math.max(0, Math.min(1, frac))).toFixed(1)} 389.6"
					transform="rotate(135 75 75)"
					style="transition:stroke-dasharray .5s;filter:drop-shadow(0 0 6px {ring})"
				/>
			</svg>
			<div class="knob absolute inset-[26px] flex flex-col items-center justify-center rounded-full">
				<div class="font-mono text-[26px] leading-none font-medium">{fmtNum(ist ?? null)}°</div>
				<div class="wd-sub mt-0.5 text-[12px]">{off ? 'aus' : tr('Soll {p0}°', { p0: fmtNum(target ?? null) })}</div>
				{#if heating}<div class="flame wd-ink text-[11px] font-semibold tracking-[.1em] text-[#FF9F5A] uppercase">{tr('heizt')}</div>{/if}
			</div>
		</div>
		<button class={BTN} aria-label={tr('Solltemperatur erhöhen')} onclick={() => step(0.5)}>+</button>
	</div>
</div>

<style>
	.knob {
		background:
			radial-gradient(circle at 40% 28%, rgba(255, 255, 255, calc(0.14 * var(--wd-d))), rgba(255, 255, 255, 0) 55%),
			linear-gradient(180deg, var(--wd-btn-top), var(--wd-btn-bot));
		box-shadow:
			inset 0 1px 0 rgba(255, 255, 255, calc(0.16 * var(--wd-d))),
			inset 0 -3px 6px rgba(0, 0, 0, calc(0.2 * var(--wd-d))),
			0 calc(8px * var(--wd-d)) calc(16px * var(--wd-d)) calc(-4px * var(--wd-d)) var(--wd-drop);
	}
	.flame {
		animation: flame 1.6s ease-in-out infinite;
	}
	@keyframes flame {
		50% {
			opacity: 0.55;
		}
	}
</style>
