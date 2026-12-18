<script lang="ts">
	// Bewegter Hintergrund: gezeichnet auf 1280×800 und deckend auf die Bühne skaliert.
	// Dunkler Modus: ein Abdunkler darüber (billig – kein CSS-Filter auf der Animation).
	import { motivFarbe, type MotivId } from './motive';

	let {
		motiv = 'morgenlicht',
		c1 = '',
		c2 = '',
		c3 = '',
		tempo = 1,
		width = 1280,
		height = 800,
		light = true
	}: { motiv?: MotivId | string; c1?: string; c2?: string; c3?: string; tempo?: number; width?: number; height?: number; light?: boolean } = $props();

	let f1 = $derived(motivFarbe(motiv, 0, c1));
	let f2 = $derived(motivFarbe(motiv, 1, c2));
	let f3 = $derived(motivFarbe(motiv, 2, c3));
	let k = $derived(1 / Math.min(3, Math.max(0.3, tempo || 1)));
	const s = (sec: number) => (sec * k).toFixed(2) + 's';
	let scale = $derived(Math.max(width / 1280, height / 800));

	// feste Pseudo-Zufallswerte (gleiches Bild bei jedem Laden)
	const r = (i: number, j: number) => (((Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1) + 1) % 1;

	let dots = $derived.by(() => {
		if (motiv !== 'punktwelle') return [];
		const out: string[] = [];
		const gap = 44;
		for (let y = gap / 2; y < 800; y += gap)
			for (let x = gap / 2; x < 1280; x += gap) {
				const c = (x / 1280 + y / 800) / 2 > 0.55 ? f2 : f1;
				out.push(`left:${x - 4}px;top:${y - 4}px;background:${c};animation-duration:${s(6)};animation-delay:-${(((x + y * 0.8) / 1280) * 6 * k).toFixed(2)}s`);
			}
		return out;
	});
	let packets = $derived.by(() => {
		if (motiv !== 'datenstrom') return [];
		const out: string[] = [];
		for (let i = 0; i < 8; i++)
			for (let j = 0; j < 2; j++)
				out.push(`top:${300 + i * 38}px;width:${40 + Math.round(r(i, j) * 90)}px;background:${(i + j) % 3 === 0 ? f2 : f1};opacity:${(0.45 + r(i, j + 1) * 0.5).toFixed(2)};animation-duration:${s(5 + r(i, j + 3) * 7)};animation-delay:-${(r(i, j + 7) * 12 * k).toFixed(2)}s`);
		return out;
	});
	let bars = $derived.by(() => {
		if (motiv !== 'datenstrom') return [];
		return Array.from({ length: 64 }, (_, i) => `left:${8 + i * 20}px;height:${60 + Math.round(r(i, 9) * 170)}px;background:linear-gradient(180deg,${i % 5 === 0 ? f2 : f1},${f1}33);animation-duration:${s(1.6 + r(i, 11) * 2.4)};animation-delay:-${(r(i, 13) * 3).toFixed(2)}s`);
	});
	const CLOUD = 'M40 100h240a36 36 0 0 0 0-72 52 52 0 0 0-98-14 40 40 0 0 0-70 22 32 32 0 0 0-72 64z';
	const flowA = 'M-40 600 C 220 500 420 720 680 620 S 1120 460 1340 550';
	const flowB = 'M-40 680 C 220 580 420 800 680 700 S 1120 540 1340 630';
	const flowC = 'M-40 200 C 260 100 520 300 800 210 S 1180 80 1340 160';
</script>

<div class="absolute inset-0 overflow-hidden" aria-hidden="true">
	<div class="stage" style="transform:translate(-50%,-50%) scale({scale})">
		{#if motiv === 'kern'}
			<div class="fill" style="background:{light ? 'linear-gradient(160deg,#FBFBFD 0%,#F6F7F9 45%,#EEF0F6 100%)' : 'radial-gradient(ellipse 70% 60% at 72% 40%,#1d2448 0%,transparent 70%),linear-gradient(160deg,#151b36 0%,#10142a 50%,#0b0e1a 100%)'}"></div>
			<!-- schräge Glasflächen, langsam schwebend -->
			<div class="pane" style="left:600px;top:40px;width:420px;height:620px;background:linear-gradient(170deg,{f1}{light ? 'cc' : '5c'} 0%,{f1}{light ? '33' : '14'} 55%,rgba(255,255,255,0) 100%);animation:kn-pane {s(18)} ease-in-out infinite"></div>
			<div class="pane" style="left:800px;top:-20px;width:460px;height:700px;background:linear-gradient(165deg,{light ? f3 : f2 + '55'} 0%,{f2}{light ? '66' : '2a'} 60%,{f2}{light ? '22' : '0c'} 100%);animation:kn-pane {s(22)} ease-in-out -6s infinite"></div>
			<div class="pane" style="left:980px;top:120px;width:380px;height:640px;background:linear-gradient(160deg,{f2}{light ? 'aa' : '66'} 0%,{f2}{light ? '44' : '18'} 70%,rgba(255,255,255,0) 100%);animation:kn-pane {s(26)} ease-in-out -11s infinite"></div>
			<svg class="full" viewBox="0 0 1280 800">
				<!-- Daten fließen von links in den Kern -->
				<g fill="none" stroke-width="1.6" opacity=".55">
					<path id="wd-kn-a" d="M-20 230 C 200 230 300 400 470 400" stroke={f1} />
					<path id="wd-kn-b" d="M-20 400 C 160 400 300 400 470 400" stroke={f2} opacity=".7" />
					<path id="wd-kn-c" d="M-20 570 C 200 570 300 400 470 400" stroke={f2} />
					<path d="M470 400 C 560 400 620 300 760 290" stroke={f2} opacity=".5" />
				</g>
				{#each [['#wd-kn-a', f1, 7, 0], ['#wd-kn-b', f2, 9, -3], ['#wd-kn-c', f2, 8, -5], ['#wd-kn-a', f1, 7, -3.5]] as [p, c, d, off], i (i)}
					<circle r="5" fill={c as string}><animateMotion dur={s(d as number)} begin="{off}s" repeatCount="indefinite" calcMode="linear"><mpath href={p as string} /></animateMotion></circle>
				{/each}
				<!-- Kern -->
				<circle cx="470" cy="400" r="26" fill={light ? '#fff' : '#1b2142'} stroke={f2} stroke-opacity=".35" stroke-width="1.5" />
				<circle cx="470" cy="400" r="10" fill={f2} style="animation:blink 3s ease-in-out infinite" />
				<!-- Umlaufbahn -->
				<g transform="rotate(-18 900 330)">
					<ellipse id="wd-kn-orbit" cx="900" cy="330" rx="300" ry="96" fill="none" stroke="#ffffff" stroke-width="2" opacity={light ? 0.95 : 0.4} />
					<ellipse cx="900" cy="330" rx="300" ry="96" fill="none" stroke={f2} stroke-width="1" opacity=".35" />
					<circle r="9" fill={f2}><animateMotion dur={s(16)} repeatCount="indefinite"><mpath href="#wd-kn-orbit" /></animateMotion></circle>
					<circle r="7" fill={f1}><animateMotion dur={s(16)} begin={'-' + (8 * k).toFixed(2) + 's'} repeatCount="indefinite"><mpath href="#wd-kn-orbit" /></animateMotion></circle>
				</g>
			</svg>
		{:else if motiv === 'morgenlicht'}
			<div class="fill" style="background:#FBF8F3"></div>
			<div class="blob" style="left:-160px;top:-200px;width:760px;height:760px;background:radial-gradient(circle,{f1} 0%,rgba(255,255,255,0) 68%);animation:ml-a {s(38)} ease-in-out infinite"></div>
			<div class="blob" style="right:-220px;top:60px;width:820px;height:820px;background:radial-gradient(circle,{f2} 0%,rgba(255,255,255,0) 66%);animation:ml-b {s(46)} ease-in-out infinite"></div>
			<div class="blob" style="left:300px;bottom:-380px;width:700px;height:700px;background:radial-gradient(circle,{f3} 0%,rgba(255,255,255,0) 66%);animation:ml-c {s(31)} ease-in-out infinite"></div>
			<div class="ray" style="animation:ml-ray {s(46)} ease-in-out infinite"></div>
		{:else if motiv === 'wolkenzug'}
			<div class="fill" style="background:linear-gradient(180deg,{f1} 0%,#EEF6FF 62%,#F8FBFF 100%)"></div>
			<div class="sun">
				<i class="ring" style="animation:wz-ring 6s ease-out infinite"></i>
				<i class="ring" style="animation:wz-ring 6s ease-out 3s infinite"></i>
				<i class="core"></i>
			</div>
			{#each [[120, 320, 1, 90, -20], [230, 220, 0.85, 130, -55], [40, 180, 0.7, 160, -80], [330, 420, 0.9, 90, -64]] as [top, w, op, dur, del], i (i)}
				<svg class="cloud" style="top:{top}px;opacity:{op};animation:wz-drift {s(dur)} linear infinite;animation-delay:{(del * k).toFixed(1)}s" width={w} height={w * 0.34} viewBox="0 0 320 110"><path d={CLOUD} fill="#fff" /></svg>
			{/each}
			<svg class="cloud" style="top:200px;animation:wz-bird 40s linear infinite" width="44" height="18" viewBox="0 0 44 18" fill="none" stroke="#5E6F86" stroke-width="2" stroke-linecap="round"><path d="M2 10q8-8 14 0q6-8 14 0" /><path d="M24 14q5-5 9 0q4-5 9 0" /></svg>
		{:else if motiv === 'linienfluss'}
			<div class="fill" style="background:#F7F6F1"></div>
			<svg class="full" style="animation:lf-sway {s(24)} ease-in-out infinite" viewBox="0 0 1280 800">
				<g stroke={f1} stroke-width="1.5" fill="none" opacity=".22">
					{#each [0, 40, 80, 120, 160, 200] as d (d)}<path d="M-40 {520 + d} C 220 {420 + d} 420 {640 + d} 680 {540 + d} S 1120 {380 + d} 1340 {470 + d}" />{/each}
					{#each [0, 40, 80] as d (d)}<path d="M-40 {160 + d} C 260 {60 + d} 520 {260 + d} 800 {170 + d} S 1180 {40 + d} 1340 {120 + d}" />{/each}
				</g>
				<g stroke-width="3" fill="none" stroke-linecap="round" stroke-dasharray="420 780">
					<path stroke={f1} style="animation:dash {s(14)} linear infinite" d={flowA} />
					<path stroke={f2} style="animation:dash {s(19)} linear infinite;animation-delay:-6s" d={flowB} />
					<path stroke={f2} style="animation:dash {s(19)} linear infinite;animation-delay:-3s" d={flowC} />
				</g>
			</svg>
		{:else if motiv === 'punktwelle'}
			<div class="fill" style="background:#F6F7FB"></div>
			{#each dots as st, i (i)}<span class="dot" style={st}></span>{/each}
		{:else if motiv === 'papierformen'}
			<div class="fill" style="background:#FAF6EF"></div>
			<div class="shape" style="right:90px;top:70px;width:260px;height:260px;border-radius:50%;background:{f1};box-shadow:0 30px 50px -30px rgba(120,70,30,.45);animation:pf-float {s(11)} ease-in-out infinite"></div>
			<div class="shape" style="right:330px;top:250px;width:150px;height:150px;border-radius:28px;background:{f2};box-shadow:0 26px 40px -26px rgba(40,70,120,.45);animation:pf-float {s(14)} ease-in-out -4s infinite"></div>
			<svg class="shape" style="right:70px;top:380px;animation:pf-bob {s(9)} ease-in-out infinite" width="200" height="180" viewBox="0 0 200 180"><path d="M100 8 L192 170 L8 170 Z" fill={f3} /></svg>
			<div class="shape" style="left:560px;top:-60px;width:180px;height:180px;border-radius:50%;border:18px solid {f2};opacity:.55;animation:pf-bob {s(11)} ease-in-out infinite"></div>
			<svg class="shape" style="left:640px;top:300px;animation:spin {s(40)} linear infinite" width="120" height="120" viewBox="0 0 120 120"><path d="M60 10v100M10 60h100" fill="none" stroke={f1} stroke-width="10" stroke-linecap="round" /></svg>
			<div class="shape" style="right:420px;bottom:210px;width:90px;height:90px;border-radius:50% 50% 50% 6px;background:{f3};opacity:.8;animation:pf-float {s(9)} ease-in-out -7s infinite"></div>
		{:else if motiv === 'gartenhuegel'}
			<div class="fill" style="background:linear-gradient(180deg,#DCEFFB 0%,#F4FAF2 70%)"></div>
			<div class="shape" style="right:180px;top:80px;width:120px;height:120px;border-radius:50%;background:#FFE29A;box-shadow:0 0 80px 20px rgba(255,226,154,.6)"></div>
			<svg class="hills" style="bottom:180px;animation:gh-slide {s(150)} linear infinite" height="260" viewBox="0 0 2560 260" preserveAspectRatio="none"><path d="M0 200 C 200 120 420 120 640 170 S 1080 230 1280 200 C 1480 120 1700 120 1920 170 S 2360 230 2560 200 V260 H0 Z" fill={f3} /></svg>
			<svg class="hills" style="bottom:90px;animation:gh-slide {s(95)} linear infinite" height="260" viewBox="0 0 2560 260" preserveAspectRatio="none"><path d="M0 190 C 260 90 520 230 760 150 S 1100 120 1280 190 C 1540 90 1800 230 2040 150 S 2380 120 2560 190 V260 H0 Z" fill={f2} /></svg>
			<svg class="hills" style="bottom:0;animation:gh-slide {s(60)} linear infinite" height="240" viewBox="0 0 2560 240" preserveAspectRatio="none"><path d="M0 140 C 300 60 600 200 900 120 S 1180 110 1280 140 C 1580 60 1880 200 2180 120 S 2460 110 2560 140 V240 H0 Z" fill={f1} /></svg>
			<svg class="shape flower" style="left:980px;bottom:120px;animation:gh-sway 5s ease-in-out infinite" width="60" height="120" viewBox="0 0 60 120"><path d="M30 120 V40" stroke="#4F8A4E" stroke-width="4" /><circle cx="30" cy="30" r="16" fill="#FFB4C2" /><circle cx="30" cy="30" r="6" fill="#FFD66B" /></svg>
			<svg class="shape flower" style="left:1120px;bottom:100px;animation:gh-sway 6s ease-in-out -2s infinite" width="50" height="100" viewBox="0 0 60 120"><path d="M30 120 V40" stroke="#4F8A4E" stroke-width="4" /><circle cx="30" cy="30" r="16" fill="#fff" /><circle cx="30" cy="30" r="6" fill="#FFD66B" /></svg>
			<svg class="shape" style="left:500px;top:330px;animation:gh-fly 22s ease-in-out infinite alternate" width="34" height="26" viewBox="0 0 34 26"><path d="M17 13 C 8 0 0 6 4 13 C 0 20 8 26 17 13 C 26 26 34 20 30 13 C 34 6 26 0 17 13 Z" fill="#F4A261" /></svg>
		{:else if motiv === 'schaltkreis'}
			<div class="fill" style="background:#F4F7F8"></div>
			<svg class="full" viewBox="0 0 1280 800">
				<defs><pattern id="wd-sk-grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#D9E3E6" stroke-width="1" /></pattern></defs>
				<rect width="1280" height="800" fill="url(#wd-sk-grid)" />
				<g fill="none" stroke="#B7C9CF" stroke-width="2" stroke-linejoin="round">
					<path d="M0 120 H360 L420 180 H760 L800 140 H1280" /><path d="M0 330 H200 L260 270 H640 L700 330 H1040 L1100 270 H1280" /><path d="M1280 520 H980 L920 460 H560 L500 520 H120 L60 580 H0" /><path d="M760 0 V120 M420 180 V270 M1040 330 V460 M200 330 V520" /><path d="M900 800 V680 L960 620 H1280" />
				</g>
				<g fill="#fff" stroke="#B7C9CF" stroke-width="2">
					<circle cx="420" cy="180" r="7" /><circle cx="760" cy="120" r="7" /><circle cx="1040" cy="330" r="7" /><circle cx="200" cy="330" r="7" /><circle cx="560" cy="460" r="7" /><circle cx="960" cy="620" r="7" />
					<rect x="600" y="250" width="80" height="40" rx="6" /><rect x="1150" y="500" width="70" height="40" rx="6" /><rect x="300" y="500" width="90" height="40" rx="6" />
				</g>
				<g fill="none" stroke-width="3" stroke-linecap="round" stroke-dasharray="40 960">
					<path stroke={f1} style="animation:dash {s(6)} linear infinite" d="M0 120 H360 L420 180 H760 L800 140 H1280" />
					<path stroke={f2} style="animation:dash {s(8.5)} linear -2s infinite" d="M0 330 H200 L260 270 H640 L700 330 H1040 L1100 270 H1280" />
					<path stroke={f1} style="animation:dash {s(8.5)} linear -5s infinite" d="M1280 520 H980 L920 460 H560 L500 520 H120 L60 580 H0" />
					<path stroke={f2} style="animation:dash {s(6)} linear -3s infinite" d="M900 800 V680 L960 620 H1280" />
				</g>
				<g fill={f1}>
					<circle cx="640" cy="270" r="4" style="animation:blink 1.6s ease-in-out infinite" />
					<circle cx="1185" cy="520" r="4" style="animation:blink 2.3s ease-in-out -.8s infinite" />
					<circle cx="345" cy="520" r="4" style="animation:blink 1.9s ease-in-out -1.2s infinite" />
				</g>
			</svg>
		{:else if motiv === 'blaupause'}
			<div class="fill" style="background:#F3F7FD"></div>
			<svg class="full" viewBox="0 0 1280 800">
				<defs>
					<pattern id="wd-bp-s" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M16 0H0V16" fill="none" stroke="#DCE6F5" stroke-width="1" /></pattern>
					<pattern id="wd-bp-l" width="80" height="80" patternUnits="userSpaceOnUse"><rect width="80" height="80" fill="url(#wd-bp-s)" /><path d="M80 0H0V80" fill="none" stroke="#C3D3EC" stroke-width="1.2" /></pattern>
				</defs>
				<rect width="1280" height="800" fill="url(#wd-bp-l)" />
				<g fill="none" stroke={f1} stroke-width="2" stroke-dasharray="900" style="animation:bp-draw {s(9)} ease-in-out infinite alternate">
					<path d="M760 520 H1160 V260 H960 L860 180 L760 260 Z" /><path d="M840 520 V400 H920 V520 M1000 330 H1100 V410 H1000 Z" />
				</g>
				<g stroke={f1} stroke-width="1" fill="none" opacity=".55"><path d="M760 560 H1160 M760 552 V568 M1160 552 V568" /><path d="M1200 260 V520 M1192 260 H1208 M1192 520 H1208" /></g>
				<g font-family="ui-monospace, monospace" font-size="12" fill={f1} opacity=".8"><text x="935" y="582">8,40 m</text><text x="1214" y="395">5,20 m</text></g>
				<g transform="translate(1060 120)" style="animation:blink 6s ease-in-out infinite">
					<g class="rot" style="animation:spin {s(30)} linear infinite">
						<circle r="44" fill="none" stroke={f2} stroke-width="1.5" stroke-dasharray="4 6" />
						<path d="M0 -54 V54 M-54 0 H54" stroke={f2} stroke-width="1" />
					</g>
				</g>
			</svg>
			<div class="scan" style="animation:bp-scan {s(12)} linear infinite"></div>
		{:else if motiv === 'datenstrom'}
			<div class="fill" style="background:#F7F6FC"></div>
			{#each [0, 1, 2, 3, 4, 5, 6, 7] as i (i)}<div class="lane" style="top:{301 + i * 38}px;background:linear-gradient(90deg,transparent,{f1}22,transparent)"></div>{/each}
			{#each packets as st, i (i)}<span class="packet" style={st}></span>{/each}
			<div class="eq">{#each bars as st, i (i)}<span class="bar" style={st}></span>{/each}</div>
		{/if}
	</div>
	{#if !light && motiv !== 'kern'}<div class="absolute inset-0" style="background:rgba(11,14,24,.76)"></div>{/if}
</div>

<style>
	.stage {
		position: absolute;
		left: 50%;
		top: 50%;
		width: 1280px;
		height: 800px;
		overflow: hidden;
		transform-origin: center;
	}
	.fill,
	.full {
		position: absolute;
		inset: 0;
		width: 1280px;
		height: 800px;
	}
	.blob,
	.shape,
	.cloud,
	.hills,
	.dot,
	.packet,
	.bar {
		position: absolute;
		will-change: transform;
	}
	.blob {
		border-radius: 50%;
	}
	.pane {
		position: absolute;
		border-radius: 56px;
		transform: skewX(-14deg) rotate(8deg);
		border: 1px solid rgba(255, 255, 255, 0.55);
		will-change: transform;
	}
	@keyframes kn-pane {
		0%,
		100% {
			transform: skewX(-14deg) rotate(8deg) translate(0, 0);
		}
		50% {
			transform: skewX(-14deg) rotate(6deg) translate(-24px, 18px);
		}
	}
	.ray {
		position: absolute;
		left: -200px;
		top: -300px;
		width: 900px;
		height: 1400px;
		background: linear-gradient(100deg, rgba(255, 255, 255, 0) 30%, rgba(255, 255, 255, 0.7) 50%, rgba(255, 255, 255, 0) 70%);
		transform-origin: 50% 0;
	}
	.sun {
		position: absolute;
		right: 150px;
		top: 90px;
		width: 150px;
		height: 150px;
	}
	.sun .ring {
		position: absolute;
		inset: 0;
		border-radius: 50%;
		border: 2px solid rgba(255, 190, 90, 0.7);
	}
	.sun .core {
		position: absolute;
		inset: 18px;
		border-radius: 50%;
		background: radial-gradient(circle at 40% 38%, #fff3c9 0%, #ffd36e 55%, #ffbe4f 100%);
		box-shadow: 0 0 60px 10px rgba(255, 205, 110, 0.45);
		animation: wz-sun 8s ease-in-out infinite;
	}
	.cloud {
		left: 0;
	}
	.hills {
		left: 0;
		width: 2560px;
	}
	.flower {
		transform-origin: 50% 100%;
	}
	.dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		animation-name: pw-pulse;
		animation-timing-function: ease-in-out;
		animation-iteration-count: infinite;
	}
	.rot {
		transform-origin: 0 0;
	}
	.scan {
		position: absolute;
		top: 0;
		bottom: 0;
		left: 0;
		width: 120px;
		background: linear-gradient(90deg, rgba(60, 120, 220, 0), rgba(60, 120, 220, 0.1) 70%, rgba(60, 120, 220, 0.35) 100%);
	}
	.lane {
		position: absolute;
		left: 0;
		right: 0;
		height: 2px;
	}
	.packet {
		left: 0;
		height: 4px;
		border-radius: 2px;
		animation-name: ds-move;
		animation-timing-function: linear;
		animation-iteration-count: infinite;
	}
	.eq {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		height: 230px;
	}
	.bar {
		bottom: 0;
		width: 14px;
		border-radius: 7px 7px 0 0;
		transform-origin: 50% 100%;
		opacity: 0.55;
		animation-name: ds-bar;
		animation-timing-function: ease-in-out;
		animation-iteration-count: infinite;
	}
	@keyframes ml-a {
		50% {
			transform: translate(180px, 90px) scale(1.15);
		}
	}
	@keyframes ml-b {
		0%,
		100% {
			transform: scale(1.1);
		}
		50% {
			transform: translate(-220px, -60px) scale(0.95);
		}
	}
	@keyframes ml-c {
		50% {
			transform: translate(120px, -140px);
		}
	}
	@keyframes ml-ray {
		0%,
		100% {
			opacity: 0.35;
			transform: rotate(-8deg);
		}
		50% {
			opacity: 0.6;
			transform: rotate(-4deg);
		}
	}
	@keyframes wz-drift {
		from {
			transform: translateX(-420px);
		}
		to {
			transform: translateX(1700px);
		}
	}
	@keyframes wz-sun {
		50% {
			transform: scale(1.06);
		}
	}
	@keyframes wz-ring {
		0% {
			transform: scale(0.6);
			opacity: 0.55;
		}
		100% {
			transform: scale(1.8);
			opacity: 0;
		}
	}
	@keyframes wz-bird {
		0% {
			transform: translate(-80px, 0);
		}
		100% {
			transform: translate(1400px, -60px);
		}
	}
	@keyframes dash {
		to {
			stroke-dashoffset: -1200;
		}
	}
	@keyframes lf-sway {
		50% {
			transform: translateY(-18px);
		}
	}
	@keyframes pw-pulse {
		0%,
		100% {
			transform: scale(0.45);
			opacity: 0.25;
		}
		50% {
			transform: scale(1.25);
			opacity: 0.95;
		}
	}
	@keyframes pf-float {
		50% {
			transform: translate(0, -26px) rotate(6deg);
		}
	}
	@keyframes pf-bob {
		50% {
			transform: translateY(20px);
		}
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	@keyframes gh-slide {
		to {
			transform: translateX(-1280px);
		}
	}
	@keyframes gh-sway {
		0%,
		100% {
			transform: rotate(-4deg);
		}
		50% {
			transform: rotate(4deg);
		}
	}
	@keyframes gh-fly {
		25% {
			transform: translate(160px, -40px);
		}
		50% {
			transform: translate(320px, 10px);
		}
		75% {
			transform: translate(480px, -30px);
		}
		100% {
			transform: translate(640px, 0);
		}
	}
	@keyframes blink {
		0%,
		100% {
			opacity: 0.25;
		}
		50% {
			opacity: 1;
		}
	}
	@keyframes bp-draw {
		0% {
			stroke-dashoffset: 900;
		}
		60%,
		100% {
			stroke-dashoffset: 0;
		}
	}
	@keyframes bp-scan {
		from {
			transform: translateX(-120px);
		}
		to {
			transform: translateX(1400px);
		}
	}
	@keyframes ds-bar {
		0%,
		100% {
			transform: scaleY(0.25);
		}
		50% {
			transform: scaleY(1);
		}
	}
	@keyframes ds-move {
		from {
			transform: translateX(-60px);
		}
		to {
			transform: translateX(1340px);
		}
	}
</style>
