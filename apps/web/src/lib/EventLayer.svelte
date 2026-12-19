<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Ereignisse auf dem Tablet: dringend = großes Popup (mit Live-Kamera und Gong), sonst ruhiger Hinweis oben rechts
	import { fade, fly } from 'svelte/transition';
	import type { EventShow } from '#lib/ereignisse.ts';
	import { ACCENTS } from '#lib/widgets/util.ts';
	// eigene Farbe je Ereignis (sonst Standard-Akzent)
	const farbe = (e: EventShow) => (e.farbe && ACCENTS[e.farbe]) || 'var(--color-glow)';

	type Shown = EventShow & { at: number };
	let popup = $state<Shown | null>(null);
	let notes = $state<Shown[]>([]);
	let frame = $state(0);
	let left = $state(0);
	const timers = new Map<string, ReturnType<typeof setTimeout>>();

	function close(id: string) {
		clearTimeout(timers.get(id));
		timers.delete(id);
		if (popup?.id === id) popup = null;
		notes = notes.filter((n) => n.id !== id);
	}

	/** Alles von dieser Regel ausblenden (Zustand erreicht) */
	export function closeRule(rule: string) {
		if (popup?.rule === rule) close(popup.id);
		for (const n of notes) if (n.rule === rule) close(n.id);
	}

	/** Neues Ereignis anzeigen (vom Befehlskanal) */
	export function push(e: EventShow) {
		const s: Shown = { ...e, at: Date.now() };
		if (e.level === 'popup') {
			if (popup) close(popup.id);
			popup = s;
		} else {
			// gleiche Regel ersetzt den älteren Hinweis, höchstens 3 sichtbar
			notes = [s, ...notes.filter((n) => n.rule !== e.rule)].slice(0, 3);
		}
		if (e.seconds > 0) timers.set(e.id, setTimeout(() => close(e.id), e.seconds * 1000));
		if (e.sound) chime(e.level === 'popup');
	}

	// Kamerabild jede Sekunde neu laden, Restzeit zählen
	$effect(() => {
		if (!popup) return;
		const t = setInterval(() => {
			frame++;
			if (popup?.seconds) left = Math.max(0, Math.ceil((popup.at + popup.seconds * 1000 - Date.now()) / 1000));
		}, 1000);
		left = popup.seconds;
		return () => clearInterval(t);
	});

	// Gong (Ding-Dong) bzw. leiser Ton – ohne Audiodatei
	function chime(loud: boolean) {
		try {
			const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
			const ac = new AC();
			const tone = (f: number, start: number, dur: number) => {
				const o = ac.createOscillator();
				const g = ac.createGain();
				o.type = 'sine';
				o.frequency.value = f;
				g.gain.setValueAtTime(0.0001, ac.currentTime + start);
				g.gain.exponentialRampToValueAtTime(loud ? 0.35 : 0.12, ac.currentTime + start + 0.02);
				g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + start + dur);
				o.connect(g).connect(ac.destination);
				o.start(ac.currentTime + start);
				o.stop(ac.currentTime + start + dur + 0.05);
			};
			if (loud) {
				tone(784, 0, 0.9);
				tone(622, 0.55, 1.3);
			} else tone(880, 0, 0.35);
			setTimeout(() => ac.close(), 2500);
		} catch {}
	}
	const time = (t: number) => new Date(t).toLocaleTimeString(gebiet(), { hour: '2-digit', minute: '2-digit' });
</script>

{#if popup}
	{@const p = popup}
	<div transition:fade={{ duration: 200 }} class="fixed inset-0 z-40 grid place-items-center bg-black/70 p-8" role="alertdialog" aria-modal="true" aria-labelledby="ev-title">
		<div class="evpop relative flex max-h-full w-full max-w-[900px] flex-col overflow-hidden rounded-[2rem]" style="--ev-c:{farbe(p)}">
			<span class="evtint pointer-events-none absolute inset-0 z-10 rounded-[inherit]" class:blink={p.blinken} aria-hidden="true"></span>
			{#if p.camera}
				<div class="relative aspect-video w-full bg-black">
					<img src="/api/camera/{p.camera}?t={frame}" alt={tr('Kamerabild')} class="h-full w-full object-cover" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.opacity = '0.2')} />
					<span class="absolute top-4 left-4 flex items-center gap-2 rounded-full bg-black/55 px-3 py-1.5 text-[13px] font-semibold text-white"><span class="live h-2.5 w-2.5 rounded-full bg-[#ff5a5a]"></span>{tr('LIVE')}</span>
				</div>
			{/if}
			<div class="flex items-center gap-6 px-10 py-7">
				<div class="min-w-0 flex-1">
					<p class="text-sm font-semibold tracking-[4px]" style="color:var(--ev-c)">{time(p.at)} {tr('UHR')}</p>
					<h2 id="ev-title" class="mt-2 text-[44px] leading-tight font-semibold text-balance text-white">{p.title}</h2>
					{#if p.text}<p class="mt-2 text-[22px] text-white/80">{p.text}</p>{/if}
				</div>
				<button class="evbtn min-h-16 shrink-0 rounded-2xl px-8 text-[20px] font-semibold" onclick={() => close(p.id)}>
					{tr('Schließen')}{#if p.seconds && left}<span class="ml-2 font-mono text-[16px] opacity-60">{left}</span>{/if}
				</button>
			</div>
		</div>
	</div>
{/if}

<div class="pointer-events-none fixed top-5 right-5 z-30 flex w-[380px] flex-col gap-3" aria-live="polite">
	{#each notes as n (n.id)}
		<button in:fly={{ x: 60, duration: 300 }} out:fade={{ duration: 200 }} class="evnote pointer-events-auto relative flex min-h-16 items-start gap-3 overflow-hidden rounded-2xl px-5 py-4 text-left" style="--ev-c:{farbe(n)}" onclick={() => close(n.id)} aria-label={tr('{p0} – antippen zum Schließen', { p0: n.title })}>
			<span class="evtint pointer-events-none absolute inset-0 rounded-[inherit]" class:blink={n.blinken} aria-hidden="true"></span>
			<span class="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style="background:var(--ev-c)" aria-hidden="true"></span>
			<span class="min-w-0 flex-1">
				<span class="block text-[18px] font-semibold text-white">{n.title}</span>
				{#if n.text}<span class="block text-[15px] text-white/75">{n.text}</span>{/if}
				<span class="block text-[12px] text-white/50">{time(n.at)} {tr('Uhr · antippen zum Schließen')}</span>
			</span>
		</button>
	{/each}
</div>

<style>
	.evpop {
		background: linear-gradient(180deg, rgba(40, 36, 80, 0.97), rgba(20, 18, 44, 0.97));
		border: 1px solid rgba(255, 255, 255, 0.15);
		box-shadow:
			0 30px 80px -20px rgba(0, 0, 0, 0.8),
			0 0 80px -20px var(--ev-c, var(--color-glow));
		animation: pop 0.45s cubic-bezier(0.2, 1.4, 0.4, 1);
	}
	/* farbige Fläche mit Rand wie beim Gerätestatus-Widget; blinkt nur über opacity (flüssig auf Tablets) */
	.evtint {
		background: linear-gradient(150deg, color-mix(in srgb, var(--ev-c) 36%, transparent), color-mix(in srgb, var(--ev-c) 10%, transparent) 70%);
		box-shadow:
			inset 0 0 0 2px color-mix(in srgb, var(--ev-c) 75%, transparent),
			inset 0 0 28px color-mix(in srgb, var(--ev-c) 28%, transparent);
	}
	.evtint.blink {
		animation: ev-blink 1.4s ease-in-out infinite;
	}
	@keyframes ev-blink {
		50% {
			opacity: 0.15;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.evtint.blink {
			animation-duration: 3s;
		}
	}
	.evbtn {
		position: relative;
		z-index: 20;
		background: var(--ev-c, var(--color-glow));
		color: #0b0e13;
	}
	.evnote {
		background: linear-gradient(180deg, rgba(36, 32, 72, 0.94), rgba(20, 18, 44, 0.94));
		border: 1px solid rgba(255, 255, 255, 0.14);
		box-shadow: 0 18px 40px -14px rgba(0, 0, 0, 0.7);
	}
	.live {
		animation: blink 1.4s ease-in-out infinite;
	}
	@keyframes blink {
		50% {
			opacity: 0.3;
		}
	}
	@keyframes pop {
		from {
			transform: scale(0.9);
			opacity: 0;
		}
	}
</style>
