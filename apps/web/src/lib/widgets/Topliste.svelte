<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Top-10-Liste: niedrigste Akkustände oder anstehende Updates – Entitäten sucht der Server automatisch
	import { useLive } from '#lib/live.svelte.ts';
	import { ausschluss, ausgeschlossen, istAkku, istUpdate, listenModus } from '#lib/topliste.ts';
	import { nameOf } from './util';

	let props: { mode?: string; title?: string; count?: number | string; below?: number | string; exclude?: string; h?: number } = $props();
	const live = useLive();
	let modus = $derived(listenModus(props.mode));
	let anzahl = $derived(Math.max(1, Math.min(20, Number(props.count) || 10)));
	let grenze = $derived(Math.max(1, Math.min(100, Number(props.below) || 100)));
	let weg = $derived(ausschluss(props.exclude));
	let titel = $derived(props.title || (modus === 'akku' ? tr('Niedrigste Akkustände') : tr('Anstehende Updates')));

	type Zeile = { id: string; name: string; wert: number | null; text: string; neu?: string; laeuft?: boolean; prozent?: number | null };

	// „Bad Thermostat Batterie“ → „Bad Thermostat“
	const kurz = (n: string) => n.replace(/[\s:–-]*(batterie(stand|ladung)?|battery( level)?|akku(stand)?|ladezustand)\s*$/i, '').trim() || n;

	let kandidaten = $derived([...live.states.values()].filter((s) => (modus === 'akku' ? istAkku(s) : istUpdate(s))).filter((s) => !ausgeschlossen(weg, s.entity_id, nameOf(s))));

	let alle = $derived.by((): Zeile[] => {
		if (modus === 'akku') {
			return kandidaten
				.filter((s) => !['unavailable', 'unknown', ''].includes(s.state))
				.map((s): Zeile | null => {
					const name = kurz(nameOf(s, s.entity_id.split('.')[1]));
					if (s.entity_id.startsWith('binary_sensor.')) return s.state === 'on' ? { id: s.entity_id, name, wert: -1, text: tr('Akku schwach') } : null;
					const n = Number(s.state);
					return Number.isFinite(n) ? { id: s.entity_id, name, wert: n, text: `${Math.round(n)} %` } : null;
				})
				.filter((z): z is Zeile => !!z && (grenze >= 100 || z.wert! < grenze))
				.sort((a, b) => a.wert! - b.wert! || a.name.localeCompare(b.name));
		}
		return kandidaten
			.filter((s) => s.state === 'on')
			.map((s) => {
				const a = s.attributes;
				const p = Number(a.update_percentage ?? a.in_progress);
				return {
					id: s.entity_id,
					name: nameOf(s, String(a.title ?? s.entity_id.split('.')[1])).replace(/\s+(firmware|update)$/i, ''),
					wert: null,
					text: String(a.installed_version ?? ''),
					neu: String(a.latest_version ?? ''),
					laeuft: a.in_progress === true || typeof a.in_progress === 'number',
					prozent: Number.isFinite(p) && p > 0 && p <= 100 ? p : null
				};
			})
			.sort((a, b) => Number(b.laeuft) - Number(a.laeuft) || a.name.localeCompare(b.name));
	});
	let zeilen = $derived(alle.slice(0, anzahl));
	let mehr = $derived(alle.length - zeilen.length);

	// Zeilenhöhe so, dass die gewählte Anzahl in die Kachel passt
	let zeileH = $derived(Math.max(26, Math.min(52, ((props.h ?? 440) - 64) / Math.max(zeilen.length, 3) - 5)));
	let schrift = $derived(Math.max(13, Math.min(18, zeileH * 0.42)));
	// Updates zweizeilig (Name oben, Versionen darunter), wenn die Zeilen hoch genug sind
	let zweizeilig = $derived(modus === 'updates' && zeileH >= 42);

	const farbe = (w: number | null) => (w == null ? 'var(--tl-blau)' : w < 15 ? 'var(--tl-rot)' : w < 35 ? 'var(--tl-gelb)' : 'var(--tl-gruen)');

	let leer = $derived(
		modus === 'updates'
			? kandidaten.length ? tr('Alles aktuell') : tr('Keine Update-Entitäten gefunden')
			: !kandidaten.length ? tr('Keine Akku-Sensoren gefunden') : grenze < 100 ? tr('Kein Akku unter {n} %', { n: grenze }) : tr('Alle Akkus voll')
	);
</script>

<div class="wd-card tl flex h-full w-full flex-col gap-2 overflow-hidden p-4">
	<div class="flex items-baseline gap-2">
		<div class="wd-eyebrow min-w-0 flex-1 truncate">{titel}</div>
		{#if mehr > 0}<span class="wd-sub shrink-0 text-[11px]">{tr('+ {n} weitere', { n: mehr })}</span>{/if}
		{#if alle.length}<span class="zahl shrink-0 rounded-full px-2 text-[12px] font-semibold tabular-nums" style="--c:{modus === 'updates' ? 'var(--tl-blau)' : farbe(zeilen[0]?.wert ?? null)}">{alle.length}</span>{/if}
	</div>
	{#if zeilen.length}
		<ol class="flex min-h-0 flex-1 flex-col gap-[5px]" style="font-size:{schrift}px">
			{#each zeilen as z, i (z.id)}
				<li class="wd-well relative flex shrink-0 items-center gap-2.5 overflow-hidden rounded-xl px-2.5" style="height:{zeileH}px; --c:{farbe(z.wert)}">
					{#if modus === 'akku' && z.wert != null && z.wert >= 0}
						<span class="balken absolute inset-y-0 left-0" style="width:{Math.max(3, Math.min(100, z.wert))}%"></span>
					{:else if z.prozent != null}
						<span class="balken absolute inset-y-0 left-0" style="width:{z.prozent}%"></span>
					{/if}
					<span class="rang relative w-[1.4em] shrink-0 text-right font-mono text-[0.8em] tabular-nums">{i + 1}</span>
					<span class="punkt relative shrink-0 rounded-full" class:puls={z.laeuft}></span>
					{#if zweizeilig}
						<span class="relative flex min-w-0 flex-1 flex-col leading-tight">
							<span class="wd-label truncate">{z.name}</span>
							<span class="flex min-w-0 items-baseline gap-1.5 font-mono text-[0.74em] tabular-nums">
								{#if z.text}<span class="wd-sub truncate">{z.text}</span><span class="wd-sub">→</span>{/if}<span class="wert truncate font-semibold">{z.neu}</span>
							</span>
						</span>
						{#if z.laeuft}<span class="wert relative shrink-0 font-mono text-[0.85em] font-semibold tabular-nums">{z.prozent != null ? `${Math.round(z.prozent)} %` : tr('läuft')}</span>{/if}
					{:else}
					<span class="wd-label relative min-w-0 flex-1 truncate">{z.name}</span>
					{/if}
					{#if modus === 'akku'}
						<span class="wert relative shrink-0 font-mono font-semibold tabular-nums">{z.text}</span>
					{:else if !zweizeilig}
						<span class="relative flex min-w-0 max-w-[45%] shrink items-baseline gap-1.5 font-mono text-[0.82em] tabular-nums">
							{#if z.laeuft}<span class="wert font-semibold">{z.prozent != null ? `${Math.round(z.prozent)} %` : tr('läuft')}</span>{:else}
								{#if z.text}<span class="wd-sub truncate">{z.text}</span><span class="wd-sub">→</span>{/if}
								<span class="wert truncate font-semibold">{z.neu}</span>
							{/if}
						</span>
					{/if}
				</li>
			{/each}
		</ol>
	{:else}
		<div class="m-auto flex flex-col items-center gap-2 text-center">
			<svg aria-hidden="true" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke={kandidaten.length ? 'var(--tl-gruen)' : 'currentColor'} class:wd-sub={!kandidaten.length} stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.6 2.6L16 9.6" /></svg>
			<div class="wd-label text-[16px] font-medium">{leer}</div>
		</div>
	{/if}
</div>

<style>
	.tl {
		--tl-rot: #e5484d;
		--tl-gelb: #e3a21a;
		--tl-gruen: #2fb37a;
		--tl-blau: #4c9eeb;
	}
	.balken {
		background: linear-gradient(90deg, color-mix(in srgb, var(--c) 34%, transparent), color-mix(in srgb, var(--c) 12%, transparent));
	}
	.rang {
		opacity: 0.55;
	}
	.punkt {
		width: 0.55em;
		height: 0.55em;
		background: var(--c);
		box-shadow: 0 0 8px color-mix(in srgb, var(--c) 60%, transparent);
	}
	.puls {
		animation: puls 1.4s ease-in-out infinite;
	}
	@keyframes puls {
		50% {
			opacity: 0.35;
		}
	}
	.wert {
		color: color-mix(in srgb, var(--c) 70%, var(--wd-fg, currentColor));
	}
	.zahl {
		color: color-mix(in srgb, var(--c) 75%, var(--wd-fg, currentColor));
		background: color-mix(in srgb, var(--c) 18%, transparent);
	}
</style>
