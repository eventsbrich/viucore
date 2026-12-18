<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Licht mit Helligkeit und Farben (z. B. Govee): Kugel leuchtet in der echten Lampenfarbe
	import { useLive } from '#lib/live.svelte.ts';
	import DimSlider from './DimSlider.svelte';
	import Icon from '#lib/Icon.svelte';
	import { nameOf, CARD } from './util';

	let { entity = '', name = '' }: { entity?: string; name?: string } = $props();
	const live = useLive();
	let st = $derived(live.get(entity));
	let on = $derived(st?.state === 'on');
	let off = $derived(!st || st.state === 'unavailable');
	let label = $derived(name || nameOf(st, tr('Licht')));
	let modes = $derived((st?.attributes.supported_color_modes as string[] | undefined) ?? []);
	let hasColor = $derived(modes.some((m) => ['hs', 'rgb', 'rgbw', 'rgbww', 'xy'].includes(m)));
	let hasTemp = $derived(modes.includes('color_temp'));
	let dimmable = $derived(modes.some((m) => m !== 'onoff'));

	let briLive = $derived(Math.round((((st?.attributes.brightness as number | undefined) ?? 0) / 255) * 100));
	let briDrag = $state<number | null>(null);
	let bri = $derived(briDrag ?? (on ? briLive : 0));
	let rgb = $derived((st?.attributes.rgb_color as number[] | undefined) ?? [255, 201, 126]);
	let glow = $derived(`rgb(${rgb.join(',')})`);

	const SWATCHES = [
		{ label: tr('Warmweiß'), kelvin: 2700, css: '#FFC98A' },
		{ label: tr('Kaltweiß'), kelvin: 6000, css: '#EAF2FF' },
		{ label: tr('Rot'), rgb: [255, 60, 40], css: '#FF3C28' },
		{ label: tr('Orange'), rgb: [255, 140, 30], css: '#FF8C1E' },
		{ label: tr('Grün'), rgb: [60, 220, 120], css: '#3CDC78' },
		{ label: tr('Blau'), rgb: [60, 120, 255], css: '#3C78FF' },
		{ label: tr('Lila'), rgb: [170, 80, 255], css: '#AA50FF' }
	];
	let swatches = $derived(SWATCHES.filter((s) => (s.rgb ? hasColor : hasTemp || hasColor)));

	const call = (service: string, data: Record<string, unknown> = {}, optimistic?: string) =>
		live.call('light', service, { entity_id: entity }, data, optimistic ? { id: entity, state: optimistic } : undefined);
	const toggle = () => !off && call('toggle', {}, on ? 'off' : 'on');
	async function setBri(v: number) {
		await call(v <= 0 ? 'turn_off' : 'turn_on', v <= 0 ? {} : { brightness_pct: v });
		setTimeout(() => (briDrag = null), 1500);
	}
	const pick = (s: (typeof SWATCHES)[number]) => call('turn_on', s.rgb ? { rgb_color: s.rgb } : { color_temp_kelvin: s.kelvin }, 'on');
</script>

<div class="flex h-full w-full items-center gap-4 px-4 py-3 {CARD}" style="--wd-c:{glow}">
	<span class="relative grid shrink-0 place-items-center">
		{#if on}<span class="halo absolute rounded-full" style="background:radial-gradient(circle, color-mix(in srgb, {glow} 45%, transparent), transparent 68%);opacity:{0.35 + bri / 160}" aria-hidden="true"></span>{/if}
		<button
			onclick={toggle}
			disabled={off}
			aria-pressed={on}
			aria-label={tr(on ? '{label} ausschalten' : '{label} einschalten', { label })}
			class="wd-orb relative grid h-[92px] w-[92px] place-items-center disabled:opacity-40"
			class:is-on={on}
		>
			<Icon name="licht" size={32} color={on ? 'rgba(40,22,8,.85)' : 'var(--wd-icon)'} />
		</button>
	</span>
	<div class="flex min-w-0 flex-1 flex-col gap-2.5">
		<div class="flex items-baseline justify-between gap-2">
			<span class="wd-label truncate text-[17px]">{label}</span>
			<span class="wd-ink shrink-0 font-mono text-[15px] tabular-nums {on ? 'font-medium' : 'wd-sub'}" style={on ? 'color:var(--wd-c)' : ''}>{off ? tr('offline') : on ? (dimmable ? bri + ' %' : tr('An')) : tr('Aus')}</span>
		</div>
		{#if dimmable}
			<DimSlider value={on ? briLive : 0} color={glow} disabled={off} label={tr('Helligkeit {label}', { label: label })} onchange={(v) => setBri(v)} />
		{/if}
		{#if swatches.length}
			<div class="flex flex-wrap gap-2">
				{#each swatches as s (s.label)}
					{@const act = on && (s.rgb ? rgb.join() === s.rgb.join() : st?.attributes.color_temp_kelvin === s.kelvin)}
					<button
						onclick={() => pick(s)}
						disabled={off}
						aria-label="{label}: {s.label}"
						aria-pressed={act}
						title={s.label}
						class="gem h-8 w-8 rounded-full transition-transform hover:scale-110 active:scale-95 disabled:opacity-40"
						style="--g:{s.css};{act ? `box-shadow:0 0 0 2px var(--wd-card-bg), 0 0 0 4px ${s.css}, 0 0 14px ${s.css}` : ''}"
					></button>
				{/each}
			</div>
		{/if}
	</div>
</div>

<style>
	.gem {
		background:
			radial-gradient(circle at 35% 28%, rgba(255, 255, 255, 0.85) 0 10%, rgba(255, 255, 255, 0) 45%),
			radial-gradient(circle at 50% 50%, var(--g) 55%, color-mix(in srgb, var(--g), #000 30%) 100%);
		box-shadow:
			0 3px 8px -2px var(--wd-drop),
			inset 0 -2px 3px rgba(0, 0, 0, 0.2);
	}
	.halo {
		width: 170px;
		height: 170px;
		pointer-events: none;
	}
</style>
