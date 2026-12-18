<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Animierter Dimmregler 0–100 %: leuchtende Füllung in Lampenfarbe, Schimmer, mitzählende Zahl, Wert-Blase beim Ziehen.
	// Während des Ziehens gehen höchstens alle 300 ms Befehle raus, beim Loslassen der endgültige Wert.
	import { Tween } from 'svelte/motion';
	import { cubicOut } from 'svelte/easing';

	let {
		value = 0,
		color = '#FFC97E',
		disabled = false,
		label = tr('Helligkeit'),
		compact = false,
		onchange
	}: { value?: number; color?: string; disabled?: boolean; label?: string; compact?: boolean; onchange: (pct: number) => void } = $props();

	let track = $state<HTMLDivElement>();
	let dragging = $state(false);
	let local = $state<number | null>(null); // Wert während des Ziehens
	const shown = new Tween(0, { duration: 600, easing: cubicOut });
	$effect(() => {
		const v = local ?? value;
		shown.set(v, { duration: dragging ? 0 : 600 });
	});
	let pct = $derived(Math.round(shown.current));

	let lastSend = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;
	function at(e: PointerEvent) {
		const r = track!.getBoundingClientRect();
		return Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * 100);
	}
	function send(v: number, final = false) {
		clearTimeout(timer);
		const now = Date.now();
		if (final || now - lastSend > 300) {
			lastSend = now;
			onchange(v);
		} else timer = setTimeout(() => send(v, true), 300 - (now - lastSend));
	}
	function down(e: PointerEvent) {
		if (disabled) return;
		e.stopPropagation();
		track!.setPointerCapture(e.pointerId);
		dragging = true;
		local = at(e);
		send(local);
	}
	function move(e: PointerEvent) {
		if (!dragging) return;
		local = at(e);
		send(local);
	}
	function up(e: PointerEvent) {
		if (!dragging) return;
		dragging = false;
		const v = at(e);
		send(v, true);
		// lokalen Wert halten, bis Home Assistant den neuen Stand meldet
		local = v;
		setTimeout(() => (local = null), 2500);
	}
	function key(e: KeyboardEvent) {
		if (disabled) return;
		const step = e.shiftKey ? 25 : 5;
		let v = value;
		if (e.key === 'ArrowRight' || e.key === 'ArrowUp') v = Math.min(100, value + step);
		else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') v = Math.max(0, value - step);
		else if (e.key === 'Home') v = 0;
		else if (e.key === 'End') v = 100;
		else return;
		e.preventDefault();
		local = v;
		send(v, true);
		setTimeout(() => (local = null), 2500);
	}
</script>

<div class="dim" class:compact class:off={pct === 0} class:dragging style="--c:{color};--p:{shown.current}%">
	<div
		bind:this={track}
		class="track"
		role="slider"
		tabindex={disabled ? -1 : 0}
		aria-label={label}
		aria-valuemin={0}
		aria-valuemax={100}
		aria-valuenow={Math.round(local ?? value)}
		aria-valuetext="{Math.round(local ?? value)} %"
		aria-disabled={disabled}
		onpointerdown={down}
		onpointermove={move}
		onpointerup={up}
		onpointercancel={up}
		onkeydown={key}
		onclick={(e) => e.stopPropagation()}
	>
		<span class="ticks" aria-hidden="true">{#each [25, 50, 75] as t (t)}<i style="left:{t}%"></i>{/each}</span>
		<span class="fill" aria-hidden="true"><span class="shine"></span></span>
		<span class="knob" aria-hidden="true">
			{#if dragging}<span class="bubble">{pct} %</span>{/if}
		</span>
	</div>
	{#if !compact}
		<div class="scale" aria-hidden="true"><span>0</span><b>{pct} %</b><span>100</span></div>
	{/if}
</div>

<style>
	.dim {
		width: 100%;
		touch-action: none;
		user-select: none;
	}
	.track {
		position: relative;
		height: 34px;
		border-radius: 999px;
		background: var(--wd-well, rgba(0, 0, 0, 0.28));
		box-shadow:
			inset 0 2px 5px rgba(0, 0, 0, 0.45),
			inset 0 -1px 0 rgba(255, 255, 255, 0.06);
		cursor: pointer;
		outline: none;
	}
	.compact .track {
		height: 26px;
	}
	.track:focus-visible {
		box-shadow:
			0 0 0 2px var(--c),
			inset 0 2px 5px rgba(0, 0, 0, 0.45);
	}
	.ticks i {
		position: absolute;
		top: 30%;
		bottom: 30%;
		width: 2px;
		margin-left: -1px;
		border-radius: 2px;
		background: rgba(var(--wd-rgb, 255, 255, 255), 0.16);
	}
	.fill {
		position: absolute;
		inset: 3px auto 3px 3px;
		width: max(0px, calc(var(--p) - 6px));
		min-width: 0;
		border-radius: 999px;
		overflow: hidden;
		background: linear-gradient(90deg, color-mix(in srgb, var(--c) 35%, #2a1a08), var(--c) 70%, color-mix(in srgb, var(--c), #fff 35%));
		box-shadow:
			0 0 18px color-mix(in srgb, var(--c) 55%, transparent),
			inset 0 1px 0 rgba(255, 255, 255, 0.45);
		transition: box-shadow 0.3s;
	}
	.off .fill {
		box-shadow: none;
	}
	/* Lichtschimmer, der durch die Füllung wandert */
	.shine {
		position: absolute;
		inset: 0;
		background: linear-gradient(100deg, transparent 0 35%, rgba(255, 255, 255, 0.45) 50%, transparent 65% 100%);
		transform: translateX(-100%);
		animation: shine 3.2s ease-in-out infinite;
	}
	@keyframes shine {
		60%,
		100% {
			transform: translateX(110%);
		}
	}
	.knob {
		position: absolute;
		top: 50%;
		left: clamp(15px, var(--p), calc(100% - 15px));
		width: 30px;
		height: 30px;
		margin: -15px 0 0 -15px;
		border-radius: 50%;
		background: radial-gradient(circle at 40% 30%, #fff, #eceef5 60%, #c9ccd8);
		box-shadow:
			0 3px 10px rgba(0, 0, 0, 0.45),
			0 0 0 3px color-mix(in srgb, var(--c) 0%, transparent);
		transition:
			box-shadow 0.25s,
			transform 0.25s cubic-bezier(0.3, 1.6, 0.5, 1);
	}
	.compact .knob {
		width: 24px;
		height: 24px;
		margin: -12px 0 0 -12px;
	}
	.dragging .knob {
		transform: scale(1.18);
		box-shadow:
			0 4px 14px rgba(0, 0, 0, 0.5),
			0 0 0 5px color-mix(in srgb, var(--c) 45%, transparent),
			0 0 24px var(--c);
	}
	.bubble {
		position: absolute;
		bottom: calc(100% + 10px);
		left: 50%;
		transform: translateX(-50%);
		padding: 4px 10px;
		border-radius: 10px;
		font-size: 14px;
		font-weight: 700;
		white-space: nowrap;
		color: #1a1206;
		background: var(--c);
		box-shadow: 0 6px 16px rgba(0, 0, 0, 0.35);
		animation: pop 0.2s cubic-bezier(0.3, 1.6, 0.5, 1);
	}
	@keyframes pop {
		from {
			transform: translateX(-50%) scale(0.6);
			opacity: 0;
		}
	}
	.scale {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		margin-top: 6px;
		padding: 0 4px;
		font-size: 11px;
		color: rgba(var(--wd-rgb, 255, 255, 255), 0.5);
	}
	.scale b {
		font-size: 15px;
		font-variant-numeric: tabular-nums;
		color: var(--c);
		text-shadow: 0 0 10px color-mix(in srgb, var(--c) 50%, transparent);
	}
	.off .scale b {
		color: rgba(var(--wd-rgb, 255, 255, 255), 0.55);
		text-shadow: none;
	}
</style>
