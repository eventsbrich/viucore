<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Akku als Gefäß mit animierter Flüssigkeit
	import { useLive } from '#lib/live.svelte.ts';
	import { num, fmtPower, CARD } from './util';

	let { entity = '', powerEntity = '', powerSign = 'laden', name = tr('Hausakku') }: { entity?: string; powerEntity?: string; powerSign?: string; name?: string } = $props();
	const live = useLive();
	let soc = $derived(num(live.get(entity)));
	let power = $derived.by(() => {
		const p = num(live.get(powerEntity));
		return p == null ? null : powerSign === 'laden' ? p : -p;
	});
	let level = $derived(soc == null ? 0 : Math.max(0, Math.min(100, soc)));
	let color = $derived(level < 15 ? ['#FF9C9C', '#C2414B'] : level < 35 ? ['#FFD08A', '#C98A1E'] : ['#8FF0C4', '#2FA57A']);
	let status = $derived(power == null ? '' : power > 20 ? tr('lädt mit ') + fmtPower(power) : power < -20 ? tr('gibt {p} ab', { p: fmtPower(power) }) : tr('Leerlauf'));
	const uid = Math.random().toString(36).slice(2, 8);
</script>

<div class="flex h-full w-full items-center gap-5 px-5 py-4 {CARD}">
	<svg role="img" aria-label="{name} {soc == null ? tr('unbekannt') : Math.round(level) + tr(' Prozent')}" viewBox="0 0 110 200" class="h-full max-h-[200px] w-auto shrink-0" style="filter:drop-shadow(0 calc(10px * var(--wd-d)) calc(14px * var(--wd-d)) var(--wd-drop))">
		<defs>
			<clipPath id="bc{uid}"><rect x="8" y="18" width="94" height="176" rx="18" /></clipPath>
			<linearGradient id="bg{uid}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".9" /><stop offset="1" stop-color="#fff" stop-opacity="0" /></linearGradient>
			<linearGradient id="bl{uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color={color[0]} /><stop offset="1" stop-color={color[1]} /></linearGradient>
		</defs>
		<rect x="38" y="4" width="34" height="12" rx="4" fill="rgba(var(--wd-rgb), .3)" /><rect x="42" y="6" width="26" height="3" rx="1.5" fill="rgba(255,255,255,.25)" />
		<rect x="8" y="18" width="94" height="176" rx="18" fill="rgba(var(--wd-rgb), .05)" />
		<g clip-path="url(#bc{uid})">
			<g style="transform:translateY({176 * (1 - level / 100) + 8}px);transition:transform 1.2s cubic-bezier(.2,.8,.2,1)">
				<path class="wave" d="M0 10 Q20 0 40 10 T80 10 T120 10 T160 10 T200 10 V200 H0 Z" fill="url(#bl{uid})" />
				<path class="wave2" d="M-20 14 Q0 6 20 14 T60 14 T100 14 T140 14 T180 14 V200 H-20 Z" fill={color[0]} opacity=".35" />
			</g>
		</g>
		{#each [25, 50, 75] as t (t)}
			<line x1="86" x2="98" y1={18 + 176 * (1 - t / 100)} y2={18 + 176 * (1 - t / 100)} stroke="rgba(var(--wd-rgb), .35)" stroke-width="1.5" />
		{/each}
		<!-- Glas: Lichtkante links, Reflex rechts -->
		<rect x="16" y="26" width="10" height="160" rx="5" fill="url(#bg{uid})" opacity=".55" />
		<rect x="80" y="30" width="4" height="150" rx="2" fill="rgba(255,255,255,.18)" />
		<rect x="8" y="18" width="94" height="176" rx="18" fill="none" stroke="rgba(var(--wd-rgb), .35)" stroke-width="3" />
		{#if (power ?? 0) > 20}
			<path class="bolt" d="M60 84 L46 108 L58 108 L50 130 L68 100 L56 100 Z" fill="#0B0F1A" opacity=".85" />
		{/if}
	</svg>
	<div class="min-w-0">
		<div class="wd-eyebrow">{name}</div>
		<div class="wd-ink font-mono text-[52px] leading-none font-medium" style="color:{color[0]}">{soc == null ? '–' : Math.round(level)}<span class="wd-sub text-[22px]"> %</span></div>
		{#if status}<div class="mt-2 flex items-center gap-1.5 text-[15px] wd-sub">{#if (power ?? 0) > 20}<span class="h-2 w-2 rounded-full bg-[#8FF0C4] shadow-[0_0_8px_#8FF0C4]"></span>{:else if (power ?? 0) < -20}<span class="h-2 w-2 rounded-full bg-[#FFB878] shadow-[0_0_8px_#FFB878]"></span>{/if}{status}</div>{/if}
	</div>
</div>

<style>
	.wave {
		animation: wave 2.4s linear infinite;
	}
	.wave2 {
		animation: wave 3.6s linear infinite reverse;
	}
	.bolt {
		animation: bolt 1.4s ease-in-out infinite;
	}
	@keyframes wave {
		to {
			transform: translateX(-80px);
		}
	}
	@keyframes bolt {
		50% {
			opacity: 0.3;
		}
	}
</style>
