<script lang="ts">
	// Zeigt Inhalte in einer festen „echten“ Größe (z. B. 1280×800) und verkleinert sie passend zur verfügbaren Breite
	import type { Snippet } from 'svelte';
	let { w, h, children, class: cls = '' }: { w: number; h: number; children: Snippet; class?: string } = $props();
	let cw = $state(0);
	let scale = $derived(cw ? cw / w : 0.3);
</script>

<div bind:clientWidth={cw} class="relative overflow-hidden {cls}" style="height:{h * scale}px">
	<div class="absolute top-0 left-0 origin-top-left" style="width:{w}px;height:{h}px;transform:scale({scale})">
		{@render children()}
	</div>
</div>
