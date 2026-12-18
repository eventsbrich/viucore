<script lang="ts">
	// Uhr in mehreren Stilen: klassisch, digital, Klappziffern, analog, Ring, Wortuhr – mit Datum und Begrüßung
	import { onMount } from 'svelte';
	import { fly } from 'svelte/transition';
	import { t as tr, sprache, gebiet } from '#lib/i18n.svelte.ts';

	let {
		names = '',
		style = 'klassisch',
		seconds = 'nein',
		date: showDate = 'ja',
		greeting = 'ja',
		w = 720,
		h = 300
	}: { names?: string; style?: string; seconds?: string; date?: string; greeting?: string; w?: number; h?: number } = $props();

	let now = $state(new Date());
	onMount(() => {
		// genau auf die volle Sekunde takten
		let t: ReturnType<typeof setTimeout>;
		const tick = () => {
			now = new Date();
			t = setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
		};
		tick();
		return () => clearTimeout(t);
	});

	const TAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
	const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
	const p2 = (n: number) => String(n).padStart(2, '0');

	let hh = $derived(p2(now.getHours()));
	let mm = $derived(p2(now.getMinutes()));
	let ss = $derived(p2(now.getSeconds()));
	let withSec = $derived(seconds === 'ja');
	let dateText = $derived(sprache() === 'de' ? `${TAGE[now.getDay()]}, ${now.getDate()}. ${MONATE[now.getMonth()]}` : now.toLocaleDateString(gebiet(), { weekday: 'long', day: 'numeric', month: 'long' }));
	let greet = $derived.by(() => {
		if (greeting === 'nein') return '';
		const hr = now.getHours();
		const g = tr(hr < 5 ? 'Gute Nacht' : hr < 11 ? 'Guten Morgen' : hr < 17 ? 'Guten Tag' : hr < 22 ? 'Guten Abend' : 'Gute Nacht');
		return names ? `${g}, ${names}` : g;
	});
	let dateOn = $derived(showDate !== 'nein');

	// ---------- Analog: fortlaufende Winkel, damit Zeiger bei 59→0 nicht zurückspringen ----------
	let secTotal = $derived(now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds());
	let aSec = $derived(secTotal * 6);
	let aMin = $derived(secTotal / 10);
	let aHour = $derived(secTotal / 120);

	// ---------- Wortuhr ----------
	const ZAHL = ['zwölf', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];
	const ZAHL_EN = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
	let words = $derived.by(() => (sprache() === 'en' ? wordsEn() : wordsDe()));
	/** Englische Wortuhr: „It is quarter past three“ */
	function wordsEn() {
		const m = now.getMinutes();
		const off = m % 5;
		let m5 = off >= 3 ? m - off + 5 : m - off;
		let base = now.getHours();
		if (m5 === 60) {
			m5 = 0;
			base += 1;
		}
		const pre = off === 0 ? '' : off <= 2 ? 'just after' : 'almost';
		const hr = (n: number) => ZAHL_EN[n % 12];
		const next = base + 1;
		const map: Record<number, [string, string]> = {
			0: ['', hr(base)],
			5: ['five past', hr(base)],
			10: ['ten past', hr(base)],
			15: ['quarter past', hr(base)],
			20: ['twenty past', hr(base)],
			25: ['twenty-five past', hr(base)],
			30: ['half past', hr(base)],
			35: ['twenty-five to', hr(next)],
			40: ['twenty to', hr(next)],
			45: ['quarter to', hr(next)],
			50: ['ten to', hr(next)],
			55: ['five to', hr(next)]
		};
		const [rel, hour] = map[m5];
		return { pre, rel, hour, uhr: m5 === 0 };
	}
	function wordsDe() {
		const m = now.getMinutes();
		const off = m % 5; // 1–2: „kurz nach“, 3–4: „gleich“ (zum nächsten 5er)
		let m5 = off >= 3 ? m - off + 5 : m - off;
		let base = now.getHours();
		if (m5 === 60) {
			m5 = 0;
			base += 1;
		}
		const pre = off === 0 ? '' : off <= 2 ? 'kurz nach' : 'gleich';
		const hr = (n: number) => ZAHL[n % 12];
		const next = base + 1;
		const map: Record<number, [string, string]> = {
			0: ['', base % 12 === 1 ? 'ein' : hr(base)],
			5: ['fünf nach', hr(base)],
			10: ['zehn nach', hr(base)],
			15: ['Viertel nach', hr(base)],
			20: ['zwanzig nach', hr(base)],
			25: ['fünf vor halb', hr(next)],
			30: ['halb', hr(next)],
			35: ['fünf nach halb', hr(next)],
			40: ['zwanzig vor', hr(next)],
			45: ['Viertel vor', hr(next)],
			50: ['zehn vor', hr(next)],
			55: ['fünf vor', hr(next)]
		};
		const [rel, hour] = map[m5];
		return { pre, rel, hour, uhr: m5 === 0 };
	}

	let box = $derived(Math.min(h, w));
</script>

{#if style === 'digital'}
	<!-- Modern digital: Mono-Ziffern, blinkender Doppelpunkt in Akzentfarbe, Sekunden-Leiste -->
	{@const fs = Math.min(h * (greet ? 0.5 : 0.62), w / (withSec ? 4.4 : 3.3))}
	<div class="flex h-full w-full flex-col justify-center" style="gap:{h * 0.04}px">
		{#if dateOn}
			<div class="flex items-center gap-2 font-medium tracking-[0.18em] uppercase" style="font-size:{Math.max(12, fs * 0.13)}px;color:rgba(var(--wd-rgb),0.7)">
				<span class="inline-block rounded-full" style="width:{fs * 0.06}px;height:{fs * 0.06}px;background:var(--color-glow);box-shadow:0 0 12px var(--color-glow)"></span>
				{dateText}
			</div>
		{/if}
		<div class="flex items-baseline font-mono leading-none tabular-nums" style="font-size:{fs}px;letter-spacing:-0.04em;font-weight:500;color:var(--wd-fg)">
			<span>{hh}</span><span class="dcolon" style="color:var(--color-glow)">:</span><span>{mm}</span>
			{#if withSec}<span class="ml-[0.12em]" style="font-size:0.38em;color:var(--color-glow);font-weight:400">{ss}</span>{/if}
		</div>
		<div class="relative overflow-hidden rounded-full" style="height:{Math.max(3, fs * 0.035)}px;width:{fs * (withSec ? 3.6 : 2.7)}px;background:rgba(var(--wd-rgb),0.12)">
			<div class="absolute inset-y-0 left-0 rounded-full" style="width:{((now.getSeconds() + 1) / 60) * 100}%;background:var(--color-glow);box-shadow:0 0 10px var(--color-glow);transition:width 1s linear"></div>
		</div>
		{#if greet}<div class="font-medium" style="font-size:{Math.max(14, fs * 0.2)}px;color:var(--wd-fg)">{greet}</div>{/if}
	</div>
{:else if style === 'flip'}
	<!-- Klappziffern: jede Ziffer auf eigener Karte mit Trennlinie -->
	{@const n = withSec ? 6 : 4}
	{@const cw = Math.min((w - (withSec ? 2 : 1) * w * 0.05) / (n + 0.2), (h * (dateOn || greet ? 0.68 : 0.95)) / 1.45)}
	{@const digits = (withSec ? hh + mm + ss : hh + mm).split('')}
	<div class="flex h-full w-full flex-col justify-center" style="gap:{h * 0.05}px">
		<div class="flex items-center">
			{#each digits as d, i (i)}
				{#if i > 0 && i % 2 === 0}
					<div class="flex flex-col items-center justify-center" style="width:{w * 0.05}px;gap:{cw * 0.25}px">
						<span class="rounded-full" style="width:{cw * 0.1}px;height:{cw * 0.1}px;background:var(--color-glow)"></span>
						<span class="rounded-full" style="width:{cw * 0.1}px;height:{cw * 0.1}px;background:var(--color-glow)"></span>
					</div>
				{/if}
				<div
					class="relative grid place-items-center overflow-hidden font-semibold tabular-nums"
					style="width:{cw}px;height:{cw * 1.4}px;margin-right:{i % 2 === 0 ? cw * 0.08 : 0}px;border-radius:{cw * 0.16}px;font-size:{cw * 1.05}px;color:var(--wd-fg);background:linear-gradient(rgba(var(--wd-rgb),0.13),rgba(var(--wd-rgb),0.06));border:1px solid rgba(var(--wd-rgb),0.12);box-shadow:0 8px 24px var(--wd-shadow)"
				>
					{#key d}
						<span class="absolute inset-0 grid place-items-center" in:fly={{ y: -cw * 0.5, duration: 350 }} out:fly={{ y: cw * 0.5, duration: 350 }}>{d}</span>
					{/key}
					<span class="absolute inset-x-0 top-1/2" style="height:2px;background:var(--wd-shadow)"></span>
				</div>
			{/each}
		</div>
		{#if dateOn || greet}
			<div style="font-size:{Math.max(14, cw * 0.22)}px;color:rgba(var(--wd-rgb),0.8)">
				{#if dateOn}{dateText}{/if}{#if dateOn && greet}<span style="color:var(--color-glow)">{' · '}</span>{/if}{#if greet}<span class="font-medium" style="color:var(--wd-fg)">{greet}</span>{/if}
			</div>
		{/if}
	</div>
{:else if style === 'analog' || style === 'ring'}
	<!-- Analog oder Ring – rund links, Text rechts (wenn Platz ist) -->
	{@const side = w > box * 1.5}
	<div class="flex h-full w-full items-center" style="gap:{box * 0.12}px;{side ? '' : 'justify-content:center'}">
		<svg viewBox="0 0 200 200" width={box} height={box} class="shrink-0" style="filter:drop-shadow(0 6px 18px var(--wd-shadow))">
			{#if style === 'analog'}
				<circle cx="100" cy="100" r="96" fill="rgba(var(--wd-rgb),0.06)" stroke="rgba(var(--wd-rgb),0.15)" stroke-width="1.5" />
				{#each Array(60) as _, i (i)}
					{@const big = i % 5 === 0}
					<line x1="100" y1={big ? 10 : 12} x2="100" y2={big ? 24 : 17} stroke="rgba(var(--wd-rgb),{big ? 0.8 : 0.3})" stroke-width={big ? 3 : 1.2} stroke-linecap="round" transform="rotate({i * 6} 100 100)" />
				{/each}
				<line x1="100" y1="112" x2="100" y2="52" stroke="var(--wd-fg)" stroke-width="6" stroke-linecap="round" style="transform:rotate({aHour}deg);transform-origin:100px 100px" />
				<line x1="100" y1="114" x2="100" y2="28" stroke="var(--wd-fg)" stroke-width="4" stroke-linecap="round" style="transform:rotate({aMin}deg);transform-origin:100px 100px" />
				{#if withSec}
					<g style="transform:rotate({aSec}deg);transform-origin:100px 100px;transition:transform 0.3s cubic-bezier(.4,2.2,.6,1)">
						<line x1="100" y1="122" x2="100" y2="20" stroke="var(--color-glow)" stroke-width="1.8" stroke-linecap="round" />
					</g>
				{/if}
				<circle cx="100" cy="100" r="5" fill="var(--color-glow)" />
			{:else}
				{@const r = 88}
				{@const c = 2 * Math.PI * r}
				<circle cx="100" cy="100" r={r} fill="none" stroke="rgba(var(--wd-rgb),0.1)" stroke-width="8" />
				<circle cx="100" cy="100" r={r - 14} fill="none" stroke="rgba(var(--wd-rgb),0.06)" stroke-width="3" />
				<!-- außen: Minuten der Stunde, innen: Sekunden -->
				<circle cx="100" cy="100" r={r} fill="none" stroke="var(--color-glow)" stroke-width="8" stroke-linecap="round" stroke-dasharray="{(c * (now.getMinutes() + now.getSeconds() / 60)) / 60} {c}" transform="rotate(-90 100 100)" style="filter:drop-shadow(0 0 6px var(--color-glow))" />
				{#if withSec}
					{@const c2 = 2 * Math.PI * (r - 14)}
					<circle cx="100" cy="100" r={r - 14} fill="none" stroke="rgba(var(--wd-rgb),0.55)" stroke-width="3" stroke-linecap="round" stroke-dasharray="{(c2 * (now.getSeconds() + 1)) / 60} {c2}" transform="rotate(-90 100 100)" />
				{/if}
				<text x="100" y="100" text-anchor="middle" dominant-baseline="central" fill="var(--wd-fg)" font-size="48" font-weight="500" class="tabular-nums" letter-spacing="-1.5">{hh}:{mm}</text>
				{#if !side && dateOn}
					<text x="100" y="138" text-anchor="middle" fill="rgba(var(--wd-rgb),0.6)" font-size="11" letter-spacing="1.5">{TAGE[now.getDay()].slice(0, 2).toUpperCase()} {now.getDate()}.{now.getMonth() + 1}.</text>
				{/if}
			{/if}
		</svg>
		{#if side && (dateOn || greet || style === 'analog')}
			<div class="flex min-w-0 flex-col" style="gap:{box * 0.04}px">
				{#if style === 'analog'}
					<div class="leading-none tabular-nums" style="font-size:{box * 0.24}px;font-weight:500;color:var(--wd-fg);letter-spacing:-0.03em">{hh}:{mm}</div>
				{/if}
				{#if dateOn}<div style="font-size:{Math.max(14, box * 0.085)}px;color:rgba(var(--wd-rgb),0.75)">{dateText}</div>{/if}
				{#if greet}<div class="font-medium" style="font-size:{Math.max(14, box * 0.1)}px;color:var(--wd-fg)">{greet}</div>{/if}
			</div>
		{/if}
	</div>
{:else if style === 'wort'}
	<!-- Wortuhr: „Es ist Viertel nach drei“ -->
	{@const fs = Math.min(h * 0.24, w / 9)}
	<div class="flex h-full w-full flex-col justify-center" style="gap:{h * 0.04}px">
		<div class="leading-[1.08] font-light" style="font-size:{fs}px;letter-spacing:-0.02em;color:rgba(var(--wd-rgb),0.55);text-wrap:balance">
			{sprache() === 'en' ? 'It is' : 'Es ist'}{' '}{#if words.pre}<span style="color:rgba(var(--wd-rgb),0.8)">{words.pre}</span>{' '}{/if}{#if words.rel}<span class="font-semibold" style="color:var(--wd-fg)">{words.rel}</span>{' '}{/if}<span class="font-semibold" style="color:var(--color-glow)">{words.hour}</span>{#if words.uhr}{' '}<span class="font-semibold" style="color:var(--wd-fg)">{sprache() === 'en' ? "o'clock" : 'Uhr'}</span>{/if}
		</div>
		{#if dateOn || greet}
			<div style="font-size:{Math.max(14, fs * 0.32)}px;color:rgba(var(--wd-rgb),0.75)">
				{#if dateOn}{dateText}{/if}{#if dateOn && greet}{' · '}{/if}{#if greet}<span class="font-medium" style="color:var(--wd-fg)">{greet}</span>{/if}
			</div>
		{/if}
	</div>
{:else}
	<!-- Klassisch: Maße wie bisher bei 720×260 (Tablet), in kleineren Kacheln (z. B. Handy) passend verkleinert -->
	{@const k = Math.min(1, w / (withSec ? 560 : 430), h / ((dateOn ? 30 : 0) + 160 + (greet ? 50 : 0)))}
	<div class="h-full w-full" style="text-shadow: 0 2px 18px var(--wd-shadow)">
		{#if dateOn}<div style="font-size:{Math.max(13, 20 * k)}px;color:rgba(var(--wd-rgb),0.8)">{dateText}</div>{/if}
		<div class="leading-none font-light tabular-nums" style="margin-top:{6 * k}px;font-size:{150 * k}px;letter-spacing:{-6 * k}px">
			{hh}:{mm}{#if withSec}<span style="margin-left:{8 * k}px;font-size:{60 * k}px;letter-spacing:{-2 * k}px;color:rgba(var(--wd-rgb),0.6)">{ss}</span>{/if}
		</div>
		{#if greet}<div class="font-medium" style="margin-top:{16 * k}px;font-size:{Math.max(15, 28 * k)}px">{greet}</div>{/if}
	</div>
{/if}

<style>
	.dcolon {
		animation: blink 2s steps(1) infinite;
		margin: 0 -0.18em;
	}
	@keyframes blink {
		50% {
			opacity: 0.25;
		}
	}
</style>
