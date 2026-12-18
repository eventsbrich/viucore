<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Gäste-WLAN: QR-Code zum Scannen mit dem Handy, daneben Netzname und (optional) Passwort
	import { renderSVG } from 'uqr';

	let { ssid = '', password = '', security = 'WPA', showPassword = 'ja', title = tr('Gäste-WLAN'), w = 420 }: { ssid?: string; password?: string; security?: string; showPassword?: string; title?: string; w?: number } = $props();
	const esc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');
	let payload = $derived(ssid ? `WIFI:T:${security === 'offen' ? 'nopass' : security};S:${esc(ssid)};${security === 'offen' ? '' : `P:${esc(password)};`};` : '');
	let svg = $derived(
		payload
			? renderSVG(payload, { border: 1, ecc: 'M', whiteColor: '#ffffff', blackColor: '#14112a' }).replace('<svg ', '<svg width="100%" height="100%" shape-rendering="crispEdges" ')
			: ''
	);
	let side = $derived(w >= 300);
</script>

<div class="wd-card flex h-full w-full items-center gap-4 p-4">
	<div class="qr grid aspect-square h-full max-h-full shrink-0 place-items-center overflow-hidden rounded-2xl bg-white p-2" role="img" aria-label={tr('QR-Code für das WLAN {ssid}', { ssid: ssid })}>
		{#if svg}{@html svg}{:else}<span class="text-center text-[12px] text-black/50">{tr('Netzname eintragen')}</span>{/if}
	</div>
	{#if side}
		<div class="min-w-0 flex-1">
			<div class="wd-eyebrow mb-1 flex items-center gap-1.5">
				<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M5 12.55a11 11 0 0 1 14.08 0M1.42 9a16 16 0 0 1 21.16 0M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01" /></svg>
				{title}
			</div>
			<div class="wd-sub text-[12px]">{tr('Netz')}</div>
			<div class="wd-label truncate text-[19px] font-semibold">{ssid || '–'}</div>
			{#if security !== 'offen' && showPassword === 'ja'}
				<div class="wd-sub mt-1.5 text-[12px]">{tr('Passwort')}</div>
				<div class="wd-label font-mono text-[17px] break-all">{password || '–'}</div>
			{/if}
			<div class="wd-sub mt-2 text-[12px]">{tr('Kamera aufs Bild halten – fertig.')}</div>
		</div>
	{/if}
</div>

<style>
	.qr {
		box-shadow:
			0 calc(10px * var(--wd-d)) calc(22px * var(--wd-d)) calc(-8px * var(--wd-d)) rgba(0, 0, 0, 0.5),
			inset 0 0 0 1px rgba(0, 0, 0, 0.06);
	}
</style>
