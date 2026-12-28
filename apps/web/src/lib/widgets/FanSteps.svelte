<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Lüfter mit Stufen (fan.*), z. B. Dunstabzug mit 10 Stufen – Propeller dreht passend schnell
	import { useLive } from '#lib/live.svelte.ts';
	import { nameOf, CARD, ACCENTS, akzent } from './util';

	let { entity = '', name = '', steps = '', color = 'tuerkis' }: { entity?: string; name?: string; steps?: string; color?: string } = $props();
	const live = useLive();
	let st = $derived(live.get(entity));
	let weg = $derived(!!entity && (!st || st.state === 'unavailable'));
	let label = $derived(name || nameOf(st, tr('Lüfter')));
	let c = $derived(akzent(color, ACCENTS.tuerkis));
	let n = $derived.by(() => {
		const fixed = Number(steps);
		if (fixed > 0) return Math.min(10, fixed);
		const step = st?.attributes.percentage_step as number | undefined;
		return step ? Math.min(10, Math.max(1, Math.round(100 / step))) : 3;
	});
	let pct = $derived(st?.state === 'on' ? ((st.attributes.percentage as number | undefined) ?? 100) : 0);
	let level = $derived(Math.round((pct / 100) * n));
	let speed = $derived(level ? 2.4 / level : 0);

	function set(l: number) {
		if (l === 0) live.call('fan', 'turn_off', { entity_id: entity });
		else live.call('fan', 'set_percentage', { entity_id: entity }, { percentage: Math.round((l / n) * 100) });
	}
</script>

<div class="flex h-full w-full flex-col justify-center gap-3 px-4 py-3 {CARD}" style="--wd-c:{c}">
	<div class="flex items-center gap-3">
		<span class="wd-chip h-11 w-11 shrink-0" class:is-on={level > 0}>
		<svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke={level ? '#0B0E13' : 'var(--wd-icon)'} stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" class="spin shrink-0" style="animation-duration:{speed || 0}s;animation-play-state:{level ? 'running' : 'paused'}"><path d="M10.83 13.06c-1.82.94-4.27 2.38-6.02 1.17-1.82-1.26-.62-4.45 1.89-4.94 2.06-.4 3.54.82 4.13 3.77zM13.17 10.94c1.82-.94 4.27-2.38 6.02-1.17 1.82 1.26.62 4.45-1.89 4.94-2.06.4-3.54-.82-4.13-3.77zM10.94 10.83c-.94-1.82-2.38-4.27-1.17-6.02 1.26-1.82 4.45-.62 4.94 1.89.4 2.06-.82 3.54-3.77 4.13zM13.06 13.17c.94 1.82 2.38 4.27 1.17 6.02-1.26 1.82-4.45.62-4.94-1.89-.4-2.06.82-3.54 3.77-4.13z" /></svg>
		</span>
		<span class="wd-label truncate text-[17px]">{label}</span>
		<span class="wd-ink ml-auto text-[15px] font-semibold" style="color:{level ? c : 'rgba(var(--wd-rgb), .7)'}">{weg ? tr('Nicht verfügbar') : level ? tr('Stufe {level}', { level }) : tr('Aus')}</span>
	</div>
	<div class="wd-well flex items-end gap-1.5 rounded-2xl p-1.5 {weg ? 'opacity-45' : ''}" role="group" aria-label={tr('Stufen {label}', { label: label })}>
		<button onclick={() => set(0)} disabled={weg} aria-pressed={!weg && level === 0} class="wd-btn h-12 flex-[1.4] !rounded-xl text-[15px] font-semibold" style={level === 0 ? '' : 'opacity:.75'}>{tr('Aus')}</button>
		{#each Array.from({ length: n }, (_, i) => i + 1) as l (l)}
			<button
				onclick={() => set(l)}
				disabled={weg}
				aria-pressed={level === l}
				aria-label={tr('Stufe {l}', { l: l })}
				class="wd-btn relative h-12 flex-1 !rounded-xl text-[15px] font-semibold"
				class:is-on={l === level}
				style={l < level ? 'background:linear-gradient(180deg,color-mix(in srgb,var(--wd-c) 40%,transparent),color-mix(in srgb,var(--wd-c) 22%,transparent))' : ''}
			>
				{l}
				<span class="absolute bottom-1 left-1/2 h-1 w-3 -translate-x-1/2 rounded-full" style="background:{l <= level ? (l === level ? '#0B0E13' : 'var(--wd-c)') : 'rgba(var(--wd-rgb),.15)'};opacity:{l === level ? 0.4 : 1}" aria-hidden="true"></span>
			</button>
		{/each}
	</div>
</div>

<style>
	.spin {
		animation: spin linear infinite;
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
</style>
