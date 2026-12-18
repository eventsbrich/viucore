<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Sprachassistent: Text/Sprache → Home Assistant Assist (Gesprächsagent wählbar, z. B. Claude über die
	// Anthropic-Integration) → Antwort anzeigen und vorlesen. Mikrofon nur, wo der Browser es erlaubt (HTTPS/localhost).
	import { onMount } from 'svelte';

	let {
		agent = '',
		name = tr('Assistent'),
		suggestions = tr('Mach das Licht im Wohnzimmer an, Wie warm ist es draußen?, Schließ alle Rollos'),
		speak = 'ja',
		w = 480
	}: { agent?: string; name?: string; suggestions?: string; speak?: string; w?: number; h?: number } = $props();

	type Msg = { who: 'ich' | 'ki'; text: string };
	let msgs = $state<Msg[]>([]);
	let text = $state('');
	let busy = $state(false);
	let listening = $state(false);
	let conversationId = '';
	let micOk = $state(false);
	let interim = $state('');
	let list = $derived(
		suggestions
			.split(',')
			.map((s) => s.trim())
			.filter(Boolean)
			.slice(0, w >= 440 ? 3 : 2)
	);

	type Rec = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; onresult: ((e: any) => void) | null; onend: (() => void) | null; onerror: ((e: any) => void) | null };
	let rec: Rec | null = null;
	onMount(() => {
		const W = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
		const R = W.SpeechRecognition ?? W.webkitSpeechRecognition;
		micOk = !!R && window.isSecureContext;
		if (micOk && R) {
			rec = new R();
			rec.lang = gebiet();
			rec.interimResults = true;
			rec.continuous = false;
			rec.onresult = (e) => {
				let fin = '';
				let tmp = '';
				for (const r of e.results) (r.isFinal ? (fin += r[0].transcript) : (tmp += r[0].transcript));
				interim = tmp;
				if (fin) {
					interim = '';
					ask(fin);
				}
			};
			rec.onend = () => (listening = false);
			rec.onerror = () => (listening = false);
		}
		return () => rec?.stop();
	});

	function say(t: string) {
		if (speak !== 'ja' || typeof speechSynthesis === 'undefined') return;
		const u = new SpeechSynthesisUtterance(t);
		u.lang = gebiet();
		speechSynthesis.cancel();
		speechSynthesis.speak(u);
	}
	async function ask(q: string) {
		q = q.trim();
		if (!q || busy) return;
		msgs = [...msgs.slice(-3), { who: 'ich', text: q }];
		text = '';
		busy = true;
		try {
			const r = await fetch('/api/assist', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: q, agent, conversationId }) });
			const j = (await r.json().catch(() => ({}))) as { speech?: string; conversationId?: string; message?: string };
			const a = r.ok ? j.speech || tr('Erledigt.') : j.message || tr('Das hat nicht geklappt.');
			conversationId = j.conversationId ?? conversationId;
			msgs = [...msgs, { who: 'ki', text: a }];
			say(a);
		} catch {
			msgs = [...msgs, { who: 'ki', text: tr('Keine Verbindung zu Home Assistant.') }];
		} finally {
			busy = false;
		}
	}
	function mic() {
		if (!rec) return;
		if (listening) return rec.stop();
		listening = true;
		try {
			rec.start();
		} catch {
			listening = false;
		}
	}
	let last = $derived(msgs.slice(-2));
</script>

<div class="flex h-full w-full flex-col gap-3 p-4 wd-card">
	<div class="flex items-center gap-3">
		<span class="orb relative grid h-12 w-12 shrink-0 place-items-center rounded-full" class:busy class:listen={listening} aria-hidden="true">
			<span class="core absolute inset-[5px] rounded-full"></span>
		</span>
		<div class="min-w-0 flex-1">
			<div class="wd-label truncate text-[17px]">{name}</div>
			<div class="wd-sub truncate text-[13px]">{listening ? tr('Ich höre zu …') : busy ? tr('Denke nach …') : micOk ? tr('Tippe aufs Mikrofon oder schreib') : tr('Frag mich etwas')}</div>
		</div>
		{#if msgs.length}<button class="wd-sub text-[12px] underline-offset-2 hover:underline" onclick={() => ((msgs = []), (conversationId = ''))}>{tr('Neu')}</button>{/if}
	</div>

	<div class="flex min-h-0 flex-1 flex-col justify-end gap-2 overflow-hidden" aria-live="polite">
		{#each last as m, i (msgs.length - last.length + i)}
			<div class="bubble max-w-[88%] rounded-2xl px-3.5 py-2 text-[15px] leading-snug {m.who === 'ich' ? 'me self-end' : 'ai self-start'}">{m.text}</div>
		{/each}
		{#if interim}<div class="bubble me max-w-[88%] self-end rounded-2xl px-3.5 py-2 text-[15px] opacity-60">{interim}</div>{/if}
		{#if busy}<div class="bubble ai flex gap-1 self-start rounded-2xl px-3.5 py-3"><i class="dot"></i><i class="dot"></i><i class="dot"></i></div>{/if}
		{#if !msgs.length && !busy}
			<div class="flex flex-wrap gap-2">
				{#each list as s (s)}
					<button class="wd-btn h-9 px-3 text-[13px] font-medium" onclick={() => ask(s)}>{s}</button>
				{/each}
			</div>
		{/if}
	</div>

	<form class="flex gap-2" onsubmit={(e) => (e.preventDefault(), ask(text))}>
		<input bind:value={text} maxlength="300" placeholder={tr('Nachricht …')} aria-label={tr('Frage an {name}', { name: name })} class="wd-well min-w-0 flex-1 rounded-xl border-0 px-3 text-[15px] text-[color:var(--wd-fg)] placeholder:opacity-50" />
		{#if micOk}
			<button type="button" class="wd-btn h-11 w-11 !rounded-full" class:is-on={listening} style="--wd-c:#ff8a8a" aria-label={listening ? tr('Zuhören beenden') : tr('Sprechen')} onclick={mic}>
				<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3" /></svg>
			</button>
		{/if}
		<button type="submit" class="wd-btn is-on h-11 w-11 !rounded-full" aria-label={tr('Senden')} disabled={!text.trim() || busy}>
			<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
		</button>
	</form>
</div>

<style>
	.orb {
		background: conic-gradient(from 0deg, #ffb878, #c9a7ff, #7ee8f0, #ffb878);
		box-shadow:
			0 0 18px -2px rgba(201, 167, 255, 0.6),
			0 calc(8px * var(--wd-d)) calc(14px * var(--wd-d)) calc(-4px * var(--wd-d)) var(--wd-drop);
		animation: spin 8s linear infinite;
	}
	.orb.busy,
	.orb.listen,
	.orb.busy .core,
	.orb.listen .core {
		animation-duration: 1.4s;
	}
	.orb.listen {
		box-shadow: 0 0 28px 2px rgba(255, 138, 138, 0.7);
	}
	.core {
		animation: spin 8s linear infinite reverse;
		background:
			radial-gradient(circle at 35% 28%, rgba(255, 255, 255, 0.9) 0 8%, rgba(255, 255, 255, 0) 40%),
			radial-gradient(circle at 50% 60%, #3a2f6a, #191538);
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	.bubble.me {
		color: #1a1206;
		background: linear-gradient(180deg, color-mix(in srgb, var(--color-glow), #fff 25%), var(--color-glow));
		border-bottom-right-radius: 6px;
	}
	.bubble.ai {
		background: var(--wd-well);
		border-bottom-left-radius: 6px;
	}
	.dot {
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: currentColor;
		opacity: 0.4;
		animation: dot 1s ease-in-out infinite;
	}
	.dot:nth-child(2) {
		animation-delay: 0.15s;
	}
	.dot:nth-child(3) {
		animation-delay: 0.3s;
	}
	@keyframes dot {
		50% {
			opacity: 1;
			transform: translateY(-3px);
		}
	}
</style>
