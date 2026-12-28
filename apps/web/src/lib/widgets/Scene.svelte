<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Szene, Skript oder Knopf auslösen – mit Lichtwelle als Rückmeldung
	import { useLive } from '#lib/live.svelte.ts';
	import Icon from '#lib/Icon.svelte';
	import { nameOf, ACCENTS, akzent } from './util';

	let { entity = '', name = '', icon = 'stern', color = 'bernstein', confirm = 'nein' }: { entity?: string; name?: string; icon?: string; color?: string; confirm?: string } = $props();
	const live = useLive();
	let st = $derived(live.get(entity));
	let label = $derived(name || nameOf(st, tr('Szene')));
	let c = $derived(akzent(color, ACCENTS.bernstein));
	// ViuCore-Szene: läuft sie, nimmt der nächste Tipp sie zurück (Zustand von vorher)
	let laeuft = $derived(entity.startsWith('szene.') && st?.state === 'on');
	let zurueck = $derived(laeuft && st?.attributes.zurueck !== false);
	let fired = $state(0);
	let busy = $state(false);
	// Sicherheitsabfrage: erster Tipp „scharf“ schalten, zweiter innerhalb von 3 s löst aus
	let armed = $state(false);
	let armTimer: ReturnType<typeof setTimeout> | undefined;

	async function go() {
		if (!entity || busy) return;
		if (confirm === 'ja' && !armed) {
			armed = true;
			clearTimeout(armTimer);
			armTimer = setTimeout(() => (armed = false), 3000);
			return;
		}
		armed = false;
		clearTimeout(armTimer);
		const domain = entity.split('.')[0];
		const svc = domain === 'button' || domain === 'input_button' ? 'press' : zurueck ? 'turn_off' : 'turn_on';
		busy = true;
		fired++;
		try {
			await live.call(domain, svc, { entity_id: entity });
		} finally {
			busy = false;
		}
	}
</script>

<button onclick={go} aria-label={armed ? tr('{label}: zum Bestätigen nochmal tippen', { label }) : zurueck ? tr('{label} zurücknehmen', { label }) : tr('{label} auslösen', { label })} aria-pressed={entity.startsWith('szene.') ? laeuft : undefined} class="relative flex h-full w-full flex-col items-center justify-center gap-2.5 wd-card active:scale-[.98] transition-[transform,border-color]" style={armed ? `border-color:${c}` : ''}>
	<span class="gem relative grid h-[78px] w-[78px] place-items-center rounded-full {armed ? 'pulse' : ''}" style="--g:{c};{armed ? `box-shadow:0 0 0 2px ${c}, 0 0 30px ${c}` : laeuft ? `box-shadow:0 0 0 3px ${c}, 0 0 36px ${c}` : ''}">
		{#key fired}
			{#if fired}<span class="wave absolute inset-0 rounded-full" style="border:2px solid {c}"></span>{/if}
		{/key}
		<Icon name={icon || 'stern'} size={32} color="rgba(20,14,8,.85)" />
	</span>
	<span class="wd-label max-w-full truncate px-2 text-[16px]" style="text-shadow:0 1px 10px var(--wd-shadow);{armed ? `color:${c}` : ''}">{armed ? tr('Sicher? Nochmal') : label}</span>
	{#if zurueck && !armed}<span class="wd-sub -mt-1.5 text-[12px] opacity-70">{tr('aktiv · tippen für zurück')}</span>{/if}
</button>

<style>
	.gem {
		background:
			radial-gradient(circle at 34% 26%, rgba(255, 255, 255, 0.7) 0 7%, rgba(255, 255, 255, 0) 40%),
			radial-gradient(circle at 50% 45%, color-mix(in srgb, var(--g), #fff 30%) 0%, var(--g) 60%, color-mix(in srgb, var(--g), #000 35%) 100%);
		box-shadow:
			inset 0 -5px 12px rgba(0, 0, 0, 0.2),
			0 calc(12px * var(--wd-d)) calc(22px * var(--wd-d)) calc(-8px * var(--wd-d)) color-mix(in srgb, var(--g) 60%, transparent);
		transition: box-shadow 0.3s;
	}
	.pulse {
		animation: pulse 0.8s ease-in-out infinite;
	}
	@keyframes pulse {
		50% {
			transform: scale(1.08);
		}
	}
	.wave {
		animation: wave 0.9s ease-out forwards;
	}
	@keyframes wave {
		from {
			transform: scale(1);
			opacity: 1;
		}
		to {
			transform: scale(2.4);
			opacity: 0;
		}
	}
</style>
