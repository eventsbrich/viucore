<script lang="ts">
	// kleines Akkusymbol, unter 20 % rot
	import { ACCENTS } from './util';
	let { prozent }: { prozent: number } = $props();
	let p = $derived(Math.max(0, Math.min(100, prozent)));
	let farbe = $derived(p < 20 ? ACCENTS.rot : 'rgba(var(--wd-rgb), .75)');
</script>

<svg aria-hidden="true" class="shrink-0" width="20" height="11" viewBox="0 0 20 11"><rect x=".75" y=".75" width="15.5" height="9.5" rx="2.5" fill="none" stroke={farbe} stroke-width="1.5" /><path d="M18.5 4v3" stroke={farbe} stroke-width="2" stroke-linecap="round" /><rect x="2.5" y="2.5" width={12 * p / 100} height="6" rx="1" fill={farbe} /></svg>
