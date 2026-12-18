<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Wartendes Tablet: Code abgleichen, Namen und Seite wählen, koppeln
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';

	let {
		device,
		pages,
		error = '',
		highlight = false
	}: {
		device: { id: string; code: string | null; what: string; ip: string };
		pages: { slug: string; title: string }[];
		error?: string;
		highlight?: boolean; // per QR-Code vom Tablet geöffnet
	} = $props();
	let name = $state('');
	// svelte-ignore state_referenced_locally
	let page = $state(pages[0]?.slug ?? '');
	let form: HTMLFormElement;
	let nameInput: HTMLInputElement;

	onMount(() => {
		if (!highlight) return;
		// nach dem ersten Zeichnen, sonst schluckt das Wiederherstellen der Scrollposition den Sprung
		requestAnimationFrame(() => {
			nameInput.focus({ preventScroll: true });
			form.scrollIntoView({ block: 'center' });
		});
	});
</script>

<form
	bind:this={form}
	method="POST"
	action="?/pair"
	use:enhance
	class="flex flex-wrap items-end gap-4 rounded-3xl border p-5 {highlight ? 'border-glow bg-glow/[.12] shadow-[0_0_0_4px_rgba(255,184,120,.18)]' : 'border-glow/40 bg-glow/[.06]'}"
>
	<input type="hidden" name="id" value={device.id} />
	<div class="min-w-36">
		<div class="text-xs font-semibold tracking-[2px] text-glow">{highlight ? tr('DIESES TABLET') : tr('CODE')}</div>
		<div class="font-mono text-4xl font-semibold tracking-[.12em]">{device.code}</div>
		<div class="mt-1 max-w-56 truncate text-xs text-muted" title={device.what}>{device.what || tr('Unbekanntes Gerät')}{device.ip ? ` · ${device.ip}` : ''}</div>
	</div>
	<label class="flex min-w-48 flex-1 flex-col gap-1.5">
		<span class="text-sm font-medium">{tr('Name')}</span>
		<input bind:this={nameInput} name="name" bind:value={name} required maxlength="40" placeholder={tr('z. B. Wohnzimmer')} class="rounded-xl border-white/15 bg-white/5 text-ink" />
	</label>
	<label class="flex min-w-40 flex-col gap-1.5 max-sm:flex-1">
		<span class="text-sm font-medium">{tr('Zeigt Seite')}</span>
		<select name="page" bind:value={page} class="rounded-xl border-white/15 bg-[var(--vc-surface)] text-ink">
			{#each pages as p (p.slug)}<option value={p.slug}>{p.title}</option>{/each}
		</select>
	</label>
	<button class="h-[42px] rounded-xl bg-glow px-5 font-semibold text-night max-sm:w-full">{tr('Koppeln')}</button>
	{#if error}<p role="alert" class="w-full text-sm text-red-200">{error}</p>{/if}
</form>
