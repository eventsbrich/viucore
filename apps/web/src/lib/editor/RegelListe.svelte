<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Regeln eines Textfelds: wenn Entität … dann Text, Symbol, Farbe – die erste zutreffende gilt
	import EntityPicker from './EntityPicker.svelte';
	import FieldInput from './FieldInput.svelte';
	import ZustandWahl from './ZustandWahl.svelte';
	import { ACCENT_OPTIONS, ICON_OPTIONS } from '#lib/widgets/util.ts';
	import { WENN, mitWert, regeln, type TextRegel } from '#lib/textregeln.ts';

	/** aendern: ein Rückgängig-Schritt; tippen: laufende Eingabe zwischen beginn und ende */
	let { label, value, entity, feldCls, aendern, tippen, beginn, ende }: { label: string; value: unknown; entity: string; feldCls: string; aendern: (r: TextRegel[]) => void; tippen: (r: TextRegel[]) => void; beginn: () => void; ende: () => void } = $props();
	let liste = $derived(regeln(value));
	const mit = (i: number, neu: Partial<TextRegel>) => liste.map((r, n) => (n === i ? { ...r, ...neu } : { ...r }));
	function hoch(i: number) {
		const l = liste.map((r) => ({ ...r }));
		[l[i - 1], l[i]] = [l[i], l[i - 1]];
		aendern(l);
	}
	const KLEIN = 'grid h-9 min-w-9 place-items-center rounded-lg bg-white/[.06] px-2 text-sm hover:bg-white/10 disabled:opacity-35';
</script>

<div class="flex flex-col gap-3">
	<div>
		<span class="text-sm font-medium">{label}</span>
		<p class="mt-0.5 text-xs text-muted">{tr('Die erste zutreffende Regel gilt, sonst der Text oben. Im Text möglich: {wert}, {name}, {seit}.')}</p>
	</div>
	{#each liste as r, i (i)}
		<div class="flex flex-col gap-3 rounded-xl border border-white/10 bg-white/[.03] p-3" role="group" aria-label={tr('Regel {n}', { n: i + 1 })}>
			<div class="flex items-center justify-between gap-2">
				<span class="text-sm font-semibold">{tr('Regel {n}', { n: i + 1 })}</span>
				<span class="flex gap-1.5">
					<button type="button" class={KLEIN} disabled={!i} aria-label={tr('Regel nach oben')} onclick={() => hoch(i)}>↑</button>
					<button type="button" class="{KLEIN} text-red-200" onclick={() => aendern(liste.filter((_, n) => n !== i))}>{tr('Löschen')}</button>
				</span>
			</div>
			<div class="flex flex-col gap-1.5">
				<span class="text-xs text-muted">{entity ? tr('Wenn (leer = Entität von oben)') : tr('Wenn')}</span>
				<EntityPicker value={r.entity ?? ''} domains={[]} onpick={(id) => aendern(mit(i, { entity: id }))} />
				<select class="{feldCls} bg-[#1a1930]" aria-label={tr('Bedingung')} value={r.wenn} onchange={(e) => aendern(mit(i, { wenn: e.currentTarget.value as TextRegel['wenn'] }))}>
					{#each WENN as w (w.value)}<option value={w.value}>{tr(w.label)}</option>{/each}
				</select>
				{#if mitWert(r.wenn)}
					<input class={feldCls} aria-label={tr('Vergleichswert')} placeholder={r.wenn === 'ueber' || r.wenn === 'unter' ? tr('Zahl, z. B. 20') : tr('Zustand, z. B. on')} value={r.wert ?? ''} onfocus={beginn} oninput={(e) => tippen(mit(i, { wert: e.currentTarget.value }))} onblur={ende} />
				{/if}
				{#if r.wenn === 'gleich' || r.wenn === 'nicht'}<ZustandWahl entity={r.entity || entity} value={r.wert ?? ''} onpick={(v) => aendern(mit(i, { wert: v }))} />{/if}
			</div>
			<label class="flex flex-col gap-1.5">
				<span class="text-xs text-muted">{tr('Dann schreib')}</span>
				<textarea class={feldCls} rows="2" disabled={r.weg} placeholder={tr('leer = normaler Text')} value={r.text ?? ''} onfocus={beginn} oninput={(e) => tippen(mit(i, { text: e.currentTarget.value }))} onblur={ende}></textarea>
			</label>
			<FieldInput label={tr('Textfeld ausblenden')} options={[{ value: 'nein', label: 'Nein' }, { value: 'ja', label: 'Ja' }]} value={r.weg ? 'ja' : 'nein'} onchange={(v) => aendern(mit(i, { weg: v === 'ja' }))} />
			{#if !r.weg}
				<details>
					<summary class="cursor-pointer text-sm font-medium">{tr('Symbol und Farbe ändern')}</summary>
					<div class="mt-3 flex flex-col gap-4">
						<FieldInput label={tr('Symbol')} options={[{ value: '', label: 'Wie oben' }, ...ICON_OPTIONS.filter((o) => o.value)]} value={r.icon ?? ''} onchange={(v) => aendern(mit(i, { icon: v }))} />
						<FieldInput label={tr('Farbe')} options={[{ value: '', label: 'Wie oben' }, ...ACCENT_OPTIONS]} value={r.farbe ?? ''} onchange={(v) => aendern(mit(i, { farbe: v }))} />
					</div>
				</details>
			{/if}
		</div>
	{/each}
	<button type="button" class="self-start rounded-lg bg-white/10 px-3 py-2 text-sm font-medium hover:bg-white/15" onclick={() => aendern([...liste.map((r) => ({ ...r })), { wenn: 'gleich', wert: '', text: '' }])}>{tr('Regel hinzufügen')}</button>
</div>
