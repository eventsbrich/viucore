<script lang="ts">
	// Symbol mit Stellung: Garagentor bzw. Rollo zeigen, wie weit sie offen sind (pos 0 = zu, 100 = offen).
	// Ohne pos oder bei anderen Symbolen wie Icon.svelte.
	import Icon from '#lib/Icon.svelte';
	import { ui } from '#lib/ui-current.ts';
	import { uid } from '#lib/util.ts';
	const cid = 'tc' + uid().slice(0, 8);

	let { name, size = 24, color = 'currentColor', pos = null, moving = '', pulse = false }: { name: string; size?: number; color?: string; pos?: number | null; moving?: 'up' | 'down' | ''; pulse?: boolean } = $props();
	const WIDTH: Record<string, number> = { linien: 1.8, fein: 1.2, kraeftig: 2.5 };
	let sw = $derived(WIDTH[ui().iconSet] ?? 1.8);
	let kind = $derived(pos == null ? '' : name.startsWith('garage') ? 'tor' : name === 'fenster' || name === 'rollo' ? 'rollo' : '');
	let p = $derived(Math.max(0, Math.min(100, pos ?? 0)));
	// Tor: Öffnung 7..17 × 12..21 (9 hoch), Behang fährt nach oben
	let torH = $derived(9 * (1 - p / 100));
	// Rollo: Scheibe 4..20 × 3..21 (18 hoch), Behang von oben
	let rolloH = $derived(18 * (1 - p / 100));
</script>

{#if kind === 'tor'}
	<svg aria-hidden="true" class:puls={pulse} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} stroke-width={sw} stroke-linecap="round" stroke-linejoin="round">
		<path d="M3 21V8l9-5 9 5v13" />
		<path d="M7 21v-9h10v9" />
		<clipPath id={cid}><rect x="7" y="12" width="10" height="9.2" /></clipPath>
		<g clip-path="url(#{cid})">
			<g class="behang" style="transform:translateY({-(9 - torH)}px)">
				<path d="M7 15h10M7 18h10" />
				<path d="M7 20.6h10" stroke-width={sw * 0.8} />
			</g>
		</g>
		{#if moving}<path class="pfeil" d={moving === 'up' ? 'M12 20.5v-3M10.5 18.5 12 17l1.5 1.5' : 'M12 17v3M10.5 18.5 12 20l1.5-1.5'} stroke-width={sw * 0.9} />{/if}
	</svg>
{:else if kind === 'rollo'}
	<svg aria-hidden="true" class:puls={pulse} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} stroke-width={sw} stroke-linecap="round" stroke-linejoin="round">
		<path d="M4 3h16v18H4z" />
		<path d="M12 3v18M4 12h16" opacity=".45" />
		<g class="behang">
			<rect x="4" y="3" width="16" height={rolloH} fill={color} fill-opacity=".28" stroke="none" />
			{#each [0, 1, 2, 3, 4, 5, 6, 7] as i (i)}
				{#if 3 + (i + 1) * 2.2 < 3 + rolloH}<path d="M4 {3 + (i + 1) * 2.2}h16" stroke-width={sw * 0.6} />{/if}
			{/each}
			{#if rolloH > 0.5}<path d="M4 {3 + rolloH}h16" />{/if}
		</g>
	</svg>
{:else}
	<span class="inline-flex" class:puls={pulse}><Icon {name} {size} {color} /></span>
{/if}

<style>
	.behang {
		transition: transform 0.6s linear;
	}
	.puls {
		animation: wink 1.1s ease-in-out infinite;
	}
	.pfeil {
		animation: wink 1s ease-in-out infinite;
	}
	@keyframes wink {
		50% {
			opacity: 0.25;
		}
	}
</style>
