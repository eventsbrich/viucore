<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Wer ist zuhause? Profilbilder mit grünem Ring, Ort und „seit“
	import { useLive } from '#lib/live.svelte.ts';
	import { nameOf, pictureUrl, since, CARD } from './util';

	let { person1Entity = '', person2Entity = '', person3Entity = '', person4Entity = '' }: { person1Entity?: string; person2Entity?: string; person3Entity?: string; person4Entity?: string } = $props();
	const live = useLive();
	let people = $derived(
		[person1Entity, person2Entity, person3Entity, person4Entity]
			.filter(Boolean)
			.map((id) => {
				const st = live.get(id);
				const name = nameOf(st, id.split('.')[1] ?? id);
				const home = st?.state === 'home';
				const place = !st ? '–' : home ? tr('Zuhause') : st.state === 'not_home' ? tr('Unterwegs') : st.state === 'unavailable' || st.state === 'unknown' ? tr('Unbekannt') : st.state;
				return { id, name, first: name.split(' ')[0], home, place, pic: pictureUrl(st?.attributes.entity_picture), since: since(st?.last_changed) };
			})
	);
</script>

<div class="flex h-full w-full items-center justify-around gap-3 px-4 py-3 {CARD}">
	{#each people as p (p.id)}
		<div class="flex min-w-0 flex-col items-center gap-1.5 text-center">
			<div class="relative h-[72px] w-[72px]">
				<div class="wd-orb h-full w-full overflow-hidden ring-[3px] transition-all {p.home ? 'ring-[#8FF0C4]' : 'ring-white/20 grayscale-[.6]'}" style={p.home ? 'box-shadow:0 0 22px rgba(143,240,196,.45)' : ''}>
					{#if p.pic}
						<img src={p.pic} alt="" class="h-full w-full object-cover" />
					{:else}
						<span class="grid h-full w-full place-items-center text-[28px] font-semibold text-white/80">{p.first.slice(0, 1).toUpperCase()}</span>
					{/if}
				</div>
				<span class="absolute right-0 bottom-0 h-4 w-4 rounded-full border-2 border-[#12102a] {p.home ? 'bg-[#8FF0C4]' : 'bg-white/40'}"></span>
			</div>
			<div class="wd-label max-w-[120px] truncate text-[16px]">{p.first}</div>
			<div class="wd-ink max-w-[120px] truncate text-[13px] {p.home ? 'text-[#8FF0C4]' : 'wd-sub'}">{p.place}</div>
			<div class="wd-sub max-w-[120px] truncate text-[11px] opacity-80">{p.since}</div>
		</div>
	{:else}
		<span class="text-sm text-white/60">{tr('Personen wählen')}</span>
	{/each}
</div>
