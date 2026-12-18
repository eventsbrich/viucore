<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// „Flow starten“: Knopf, der einen Webhook in Node-RED, n8n o. Ä. auslöst und die Antwort kurz zeigt
	import Icon from '#lib/Icon.svelte';
	import { ACCENTS } from './util';

	let { hook = '', name = tr('Flow starten'), icon = 'blitz', color = 'lila', confirm = 'nein', value = '', reply = 'ja' }: { hook?: string; name?: string; icon?: string; color?: string; confirm?: string; value?: string; reply?: string } = $props();
	let c = $derived(ACCENTS[color] ?? ACCENTS.lila);
	let st = $state<'' | 'laeuft' | 'ok' | 'fehler'>('');
	let text = $state('');
	let armed = $state(false);
	let tm: ReturnType<typeof setTimeout> | undefined;

	async function go() {
		if (!hook || st === 'laeuft') return;
		if (confirm === 'ja' && !armed) {
			armed = true;
			clearTimeout(tm);
			tm = setTimeout(() => (armed = false), 3000);
			return;
		}
		armed = false;
		st = 'laeuft';
		text = '';
		try {
			const r = await fetch('/api/webhook/fire', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: hook, label: name, value }) });
			const j = r.ok ? ((await r.json()) as { ok: boolean; status: number; text: string }) : { ok: false, status: r.status, text: '' };
			st = j.ok ? 'ok' : 'fehler';
			text = j.text || (j.ok ? tr('Erledigt') : j.status ? tr('Fehler {status}', { status: j.status }) : tr('Nicht erreichbar'));
		} catch {
			st = 'fehler';
			text = tr('Nicht erreichbar');
		}
		clearTimeout(tm);
		tm = setTimeout(() => ((st = ''), (text = '')), 6000);
	}
	let col = $derived(st === 'fehler' ? '#FF8A8A' : st === 'ok' ? '#8FF0C4' : c);
</script>

<button onclick={go} disabled={!hook} aria-label={armed ? tr('{name}: zum Bestätigen nochmal tippen', { name }) : name} class="relative flex h-full w-full flex-col items-center justify-center gap-2.5 overflow-hidden wd-card transition-transform active:scale-[.98]" style="--g:{col}">
	<span class="gem relative grid h-[74px] w-[74px] place-items-center rounded-full" class:spin={st === 'laeuft'} class:pulse={armed}>
		{#if st === 'ok'}
			<svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="rgba(10,20,16,.85)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>
		{:else if st === 'fehler'}
			<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="rgba(30,10,10,.85)" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
		{:else}
			<Icon name={icon || 'blitz'} size={30} color="rgba(20,14,30,.85)" />
		{/if}
		{#if st === 'laeuft'}<span class="ring absolute -inset-1.5 rounded-full"></span>{/if}
	</span>
	<span class="wd-label max-w-full truncate px-3 text-[16px]" style={armed ? `color:${c}` : ''}>{armed ? tr('Sicher? Nochmal') : !hook ? tr('Webhook wählen') : name}</span>
	{#if text && reply === 'ja'}<span class="wd-ink absolute bottom-2 max-w-[92%] truncate rounded-full bg-black/30 px-3 py-1 text-[12px]" style="color:{col}" role="status">{text}</span>{/if}
</button>

<style>
	.gem {
		background:
			radial-gradient(circle at 34% 26%, rgba(255, 255, 255, 0.7) 0 7%, rgba(255, 255, 255, 0) 40%),
			radial-gradient(circle at 50% 45%, color-mix(in srgb, var(--g), #fff 30%) 0%, var(--g) 60%, color-mix(in srgb, var(--g), #000 35%) 100%);
		box-shadow:
			inset 0 -5px 12px rgba(0, 0, 0, 0.2),
			0 calc(12px * var(--wd-d)) calc(22px * var(--wd-d)) calc(-8px * var(--wd-d)) color-mix(in srgb, var(--g) 60%, transparent);
		transition: background 0.3s;
	}
	.ring {
		border: 3px solid transparent;
		border-top-color: var(--g);
		animation: spin 0.9s linear infinite;
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	.pulse {
		animation: pulse 0.8s ease-in-out infinite;
	}
	@keyframes pulse {
		50% {
			transform: scale(1.08);
		}
	}
</style>
