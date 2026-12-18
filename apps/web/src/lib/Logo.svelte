<script lang="ts">
	// ViuCore-Logo (Brand Kit v1.0): das flexible V – optional mit fixierter Wortmarke (Vektor aus dem Brand Kit).
	// Wortmarke: dunkel auf hellem Grund, hell auf dunklem Grund (automatisch über .vc-ui, sonst per `dark`).
	let { size = 40, wordmark = false, dark = null, label = 'ViuCore' }: { size?: number; wordmark?: boolean; dark?: boolean | null; label?: string } = $props();
	const uid = 'vc' + Math.random().toString(36).slice(2, 8);
	// Wortmarke ist 2,86 : 1 (horizontal) – Höhe = size
</script>

{#if wordmark}
	{#if dark === null}
		<span class="inline-flex shrink-0 items-center" style="height:{size}px" role="img" aria-label={label}>
			<img class="vc-logo-light h-full w-auto" src="/brand/horizontal-gradient.svg" alt="" draggable="false" />
			<img class="vc-logo-dark h-full w-auto" src="/brand/horizontal-gradient-dark.svg" alt="" draggable="false" />
		</span>
	{:else}
		<img class="shrink-0" style="height:{size}px;width:auto" src={dark ? '/brand/horizontal-gradient-dark.svg' : '/brand/horizontal-gradient.svg'} alt={label} draggable="false" />
	{/if}
{:else}
	<svg width={size * 1.44} height={size} viewBox="0 0 144 100" role="img" aria-label={label} class="shrink-0">
		<defs>
			<linearGradient id="{uid}m" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#A8F0D6" /><stop offset="1" stop-color="#45BDB1" /></linearGradient>
			<linearGradient id="{uid}v" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#B8A5FF" /><stop offset="1" stop-color="#7865EE" /></linearGradient>
		</defs>
		<path d="M9 12 Q3 12 6 19 L47 84 Q50 89 57 89 H91 L49 22 Q43 12 34 12 Z" fill="url(#{uid}m)" />
		<path d="M106 12 Q96 12 90 22 L48 89 H82 Q89 89 93 83 L134 19 Q138 12 131 12 Z" fill="url(#{uid}v)" />
		<path d="M69.5 54.5 L49 87 Q48 89 55 89 H84 Q89 89 90 86 Z" fill="#514E91" />
	</svg>
{/if}
