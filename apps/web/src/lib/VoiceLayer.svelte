<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Sprachsteuerung auf dem Tablet: „Ich höre zu …“, erkannter Text, Antwort – und die gesprochene Antwort abspielen
	import { fade, fly } from 'svelte/transition';

	type Voice = { phase: string; text?: string; url?: string };
	let state = $state<{ phase: string; asked: string; answer: string } | null>(null);
	let hide: ReturnType<typeof setTimeout> | undefined;

	export function push(v: Voice) {
		clearTimeout(hide);
		if (v.phase === 'hoere') state = { phase: 'hoere', asked: '', answer: '' };
		else if (!state) state = { phase: v.phase, asked: '', answer: '' };
		if (!state) return;
		if (v.phase === 'text') state = { ...state, phase: 'text', asked: v.text ?? '' };
		if (v.phase === 'antwort') state = { ...state, phase: 'antwort', answer: v.text ?? '' };
		if (v.phase === 'fehler') state = { ...state, phase: 'fehler', answer: v.text ?? tr('Das hat nicht geklappt.') };
		if (v.phase === 'ton' && v.url) {
			try {
				void new Audio(v.url).play().catch(() => {});
			} catch {}
		}
		// nach dem Ende noch kurz stehen lassen, dann ausblenden
		const wait = v.phase === 'hoere' || v.phase === 'text' ? 15000 : v.phase === 'ende' ? 6000 : 9000;
		hide = setTimeout(() => (state = null), wait);
	}
</script>

{#if state}
	<div transition:fly={{ y: 40, duration: 250 }} class="voice pointer-events-none fixed bottom-6 left-1/2 z-40 flex w-[min(720px,90vw)] -translate-x-1/2 items-center gap-4 rounded-3xl px-6 py-4" role="status" aria-live="polite">
		<span class="mic relative grid h-12 w-12 shrink-0 place-items-center rounded-full {state.phase === 'hoere' ? 'listening' : ''}" aria-hidden="true">
			<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM19 11a7 7 0 0 1-14 0M12 18v3" /></svg>
		</span>
		<div class="min-w-0 flex-1 text-white">
			{#if state.phase === 'hoere'}
				<div class="text-[22px] font-semibold">{tr('Ich höre zu …')}</div>
			{:else}
				{#if state.asked}<div class="truncate text-[15px] text-white/70">„{state.asked}“</div>{/if}
				{#if state.answer}<div in:fade class="text-[21px] leading-snug font-semibold {state.phase === 'fehler' ? 'text-[#FFB878]' : ''}">{state.answer}</div>
				{:else if state.phase === 'text'}<div class="text-[18px] text-white/80">{tr('Einen Moment …')}</div>{/if}
			{/if}
		</div>
	</div>
{/if}

<style>
	.voice {
		background: linear-gradient(180deg, rgba(40, 36, 80, 0.96), rgba(20, 18, 44, 0.96));
		border: 1px solid rgba(255, 255, 255, 0.15);
		box-shadow: 0 24px 60px -18px rgba(0, 0, 0, 0.75);
	}
	.mic {
		background: var(--color-glow);
		color: #0b0e13;
	}
	.mic.listening::after {
		content: '';
		position: absolute;
		inset: -6px;
		border-radius: 999px;
		border: 2px solid var(--color-glow);
		animation: ring 1.2s ease-out infinite;
	}
	@keyframes ring {
		from {
			transform: scale(0.85);
			opacity: 0.9;
		}
		to {
			transform: scale(1.35);
			opacity: 0;
		}
	}
</style>
