<script lang="ts">
	// Zeigt die Zustände, die eine Entität tatsächlich kennt (Optionen, Verlauf der letzten 14 Tage, jetzt) – antippen übernimmt den Wert
	import { t as tr } from '#lib/i18n.svelte.ts';

	let {
		entity,
		value,
		onpick,
		hinweise = [],
		abwaehlbar = false
	}: {
		entity: string;
		value: string;
		onpick: (v: string) => void;
		hinweise?: { value: string; label: string }[];
		abwaehlbar?: boolean;
	} = $props();

	type Z = { value: string; quelle: string; jetzt?: boolean; anzahl?: number };
	let liste = $state<Z[]>([]);
	let laedt = $state(false);

	$effect(() => {
		const e = entity;
		liste = [];
		if (!/^[a-z_]+\.[a-z0-9_]+$/.test(e)) return;
		let aktiv = true;
		laedt = true;
		fetch('/api/entities/zustaende?entity=' + encodeURIComponent(e))
			.then((r) => (r.ok ? r.json() : { zustaende: [] }))
			.then((j: { zustaende: Z[] }) => aktiv && (liste = j.zustaende ?? []))
			.catch(() => {})
			.finally(() => aktiv && (laedt = false));
		return () => (aktiv = false);
	});

	// bekannte Werte freundlich benennen
	const NAMEN: Record<string, string> = {
		on: 'an',
		off: 'aus',
		open: 'offen',
		closed: 'geschlossen',
		opening: 'öffnet',
		closing: 'schließt',
		home: 'zu Hause',
		not_home: 'unterwegs',
		locked: 'abgeschlossen',
		unlocked: 'aufgeschlossen',
		playing: 'spielt',
		paused: 'pausiert',
		idle: 'bereit',
		standby: 'Standby',
		triggered: 'ausgelöst',
		armed_away: 'scharf (abwesend)',
		armed_home: 'scharf (zu Hause)',
		disarmed: 'unscharf',
		cleaning: 'reinigt',
		docked: 'in der Station',
		returning: 'fährt zurück',
		heat: 'heizen',
		cool: 'kühlen',
		auto: 'automatisch'
	};
	let alle = $derived.by(() => {
		const m = new Map<string, Z & { label: string }>();
		for (const z of liste) m.set(z.value, { ...z, label: NAMEN[z.value] ?? '' });
		for (const h of hinweise) if (!m.has(h.value)) m.set(h.value, { value: h.value, quelle: 'typ', label: h.label });
		else m.get(h.value)!.label ||= h.label;
		return [...m.values()];
	});
</script>

{#if alle.length}
	<div class="grid gap-1.5">
		<p class="text-xs text-muted">{tr('Bekannte Zustände dieser Entität – antippen übernimmt:')}</p>
		<div class="flex flex-wrap gap-2">
			{#each alle as z (z.value)}
				<button
					type="button"
					class="flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm {value === z.value ? 'bg-glow text-night' : 'bg-white/10 hover:bg-white/15'}"
					title={z.anzahl ? tr('{n}× in den letzten 14 Tagen', { n: z.anzahl }) : z.quelle === 'optionen' ? tr('mögliche Option') : ''}
					onclick={() => onpick(abwaehlbar && value === z.value ? '' : z.value)}
				>
					{#if z.label}{tr(z.label)}{/if}
					<code class={z.label ? 'opacity-60' : ''}>{z.value}</code>
					{#if z.jetzt}<span class="rounded-full bg-mint/20 px-1.5 text-[11px] text-mint">{tr('jetzt')}</span>{/if}
				</button>
			{/each}
		</div>
	</div>
{:else if laedt}
	<p class="text-xs text-muted">{tr('Lade bekannte Zustände …')}</p>
{/if}
