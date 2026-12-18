<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Freier Text, z. B. Überschrift oder Hinweis
	let { text = tr('Text'), size = 'm', align = 'left', weight = 'medium' }: { text?: string; size?: string; align?: string; weight?: string } =
		$props();
	const SIZES: Record<string, number> = { s: 18, m: 28, l: 48, xl: 84 };
	const WEIGHTS: Record<string, number> = { light: 300, medium: 500, bold: 650 };
</script>

<div
	class="flex h-full w-full items-center leading-tight whitespace-pre-line"
	style="font-size:{SIZES[size] ?? 28}px;font-weight:{WEIGHTS[weight] ?? 500};text-align:{align};justify-content:{align === 'center'
		? 'center'
		: align === 'right'
			? 'flex-end'
			: 'flex-start'};text-shadow:0 2px 14px var(--wd-shadow)"
>
	{text}
</div>
