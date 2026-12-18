<script lang="ts">
	// Lebendiger Himmel (WebGL, halbe Auflösung): Farben nach Uhrzeit, Wolken/Regen nach Wetter
	import { onMount } from 'svelte';
	import { skyWeather } from './weather';
	import PencilHorizon from './PencilHorizon.svelte';

	// light: heller Modus – freundlicher Taghimmel zu jeder Uhrzeit
	// sketch: Horizont als Bleistiftzeichnung (zur Hauszeichnung passend), dreht mit der Kamera mit
	let {
		condition = undefined,
		width = 1280,
		height = 800,
		light = false,
		sketch = undefined
	}: { condition?: string; width?: number; height?: number; light?: boolean; sketch?: { ink: string; opacity: number; gain?: number } } = $props();

	let canvas: HTMLCanvasElement;
	type P = { top: number[]; hor: number[]; sp: number[]; sc: number[]; star: number; cc: number[]; h1: number[]; h2: number[] };
	const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
	const NIGHT: P = { top: [0.01, 0.02, 0.07], hor: [0.07, 0.08, 0.18], sp: [0.64, 0.86], sc: [0.85, 0.85, 0.8], star: 1, cc: [0.2, 0.22, 0.32], h1: hex('#15142A'), h2: hex('#0B0A18') };
	const MORNING: P = { top: [0.3, 0.46, 0.74], hor: [0.99, 0.7, 0.52], sp: [0.16, 0.3], sc: [1, 0.82, 0.55], star: 0, cc: [1, 0.9, 0.88], h1: hex('#3B3A5C'), h2: hex('#2A2944') };
	const DAY: P = { top: [0.16, 0.42, 0.84], hor: [0.62, 0.8, 0.96], sp: [0.74, 0.86], sc: [1, 0.97, 0.82], star: 0, cc: [1, 1, 1], h1: hex('#3E6B4A'), h2: hex('#2B4F36') };
	const EVENING: P = { top: [0.04, 0.07, 0.19], hor: [0.5, 0.24, 0.3], sp: [0.58, 0.8], sc: [0.95, 0.9, 0.78], star: 0.8, cc: [0.5, 0.42, 0.58], h1: hex('#2B1F3E'), h2: hex('#17122A') };
	const LIGHT: P = { top: [0.55, 0.73, 0.95], hor: [0.9, 0.94, 0.99], sp: [0.8, 0.84], sc: [1, 0.97, 0.84], star: 0, cc: [1, 1, 1], h1: hex('#BFDCC6'), h2: hex('#A4CDB0') };
	const KEYS: [number, P][] = [[0, NIGHT], [6, NIGHT], [8, MORNING], [12, DAY], [15.5, DAY], [17, EVENING], [19, NIGHT], [24, NIGHT]];

	const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
	function paletteAt(hour: number): P {
		for (let i = 0; i < KEYS.length - 1; i++) {
			const [h0, p0] = KEYS[i];
			const [h1, p1] = KEYS[i + 1];
			if (hour >= h0 && hour <= h1) {
				const t = h1 === h0 ? 0 : (hour - h0) / (h1 - h0);
				return {
					top: mix(p0.top, p1.top, t), hor: mix(p0.hor, p1.hor, t), sp: mix(p0.sp, p1.sp, t), sc: mix(p0.sc, p1.sc, t),
					star: p0.star + (p1.star - p0.star) * t, cc: mix(p0.cc, p1.cc, t), h1: mix(p0.h1, p1.h1, t), h2: mix(p0.h2, p1.h2, t)
				};
			}
		}
		return NIGHT;
	}
	const hourNow = () => {
		const d = new Date();
		return d.getHours() + d.getMinutes() / 60;
	};

	const palNow = () => (light ? LIGHT : paletteAt(hourNow()));
	let pal = $state(palNow());
	$effect(() => {
		pal = light ? LIGHT : paletteAt(hourNow());
	});
	const rgb = (a: number[]) => `rgb(${a.map((v) => Math.round(v * 255)).join(',')})`;
	let fallback = $derived(`linear-gradient(0deg, ${rgb(pal.hor)} 0%, ${rgb(pal.top)} 100%)`);

	const FS = `precision mediump float;
uniform vec2 r;uniform float t;uniform vec3 top;uniform vec3 hor;uniform vec2 sp;uniform vec3 sc;uniform float star;uniform float cloud;uniform float rain;uniform vec3 cc;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p*=2.;a*=.5;}return v;}
void main(){vec2 uv=gl_FragCoord.xy/r;float as=r.x/r.y;
vec3 col=mix(hor,top,smoothstep(0.,1.,uv.y));
vec2 g=floor(uv*vec2(as,1.)*150.);float s=h(g);float tw=.55+.45*sin(t*1.7+s*60.);
col+=vec3(1.)*step(.9955,s)*tw*star*smoothstep(.25,.85,uv.y);
float d=distance(uv*vec2(as,1.),sp*vec2(as,1.));
col+=sc*(smoothstep(.04,.026,d)*.2+exp(-d*12.)*.06);
vec2 p=uv*vec2(as,1.)*2.2+vec2(t*.012,0.);
float c=fbm(p+fbm(p*1.4+vec2(t*.02,0.)));c=smoothstep(.62-cloud*.3,.95,c)*cloud;c*=smoothstep(.18,.6,uv.y);
col=mix(col,cc,c*.85);
if(rain>.5){float cx=floor(uv.x*as*110.);vec2 q=vec2(cx,uv.y*10.+t*(5.+h(vec2(cx,1.))*3.)+h(vec2(cx,0.))*30.);
float dr=step(.9,h(vec2(cx,floor(q.y))))*smoothstep(.0,.6,fract(q.y))*(1.-fract(q.y));col+=vec3(.65,.75,.95)*dr*.3;col*=.92;}
gl_FragColor=vec4(col,1.);}`;

	onMount(() => {
		const gl = canvas.getContext('webgl');
		if (!gl) return;
		const sh = (type: number, src: string) => {
			const x = gl.createShader(type)!;
			gl.shaderSource(x, src);
			gl.compileShader(x);
			return x;
		};
		const pr = gl.createProgram()!;
		gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));
		gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
		gl.linkProgram(pr);
		if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
		gl.useProgram(pr);
		gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
		const a = gl.getAttribLocation(pr, 'a');
		gl.enableVertexAttribArray(a);
		gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
		const u = Object.fromEntries(['r', 't', 'top', 'hor', 'sp', 'sc', 'star', 'cloud', 'rain', 'cc'].map((k) => [k, gl.getUniformLocation(pr, k)]));

		let cur = { ...pal, ...skyWeather(condition) };
		let raf = 0;
		const t0 = performance.now();
		let lastMinute = -1;
		const frame = (now: number) => {
			const m = Math.floor(now / 60000);
			if (m !== lastMinute) {
				lastMinute = m;
				pal = palNow();
			}
			const tgt = { ...pal, ...skyWeather(condition) };
			const lerp = (x: number, y: number) => x + (y - x) * 0.03;
			cur = {
				top: cur.top.map((v, i) => lerp(v, tgt.top[i])), hor: cur.hor.map((v, i) => lerp(v, tgt.hor[i])),
				sp: cur.sp.map((v, i) => lerp(v, tgt.sp[i])), sc: cur.sc.map((v, i) => lerp(v, tgt.sc[i])),
				cc: cur.cc.map((v, i) => lerp(v, tgt.cc[i])), h1: tgt.h1, h2: tgt.h2,
				star: lerp(cur.star, tgt.star * (tgt.cloud > 0.8 ? 0.15 : tgt.cloud > 0.4 ? 0.55 : 1)),
				cloud: lerp(cur.cloud, tgt.cloud), rain: tgt.rain
			};
			gl.viewport(0, 0, canvas.width, canvas.height);
			gl.uniform2f(u.r, canvas.width, canvas.height);
			gl.uniform1f(u.t, (now - t0) / 1000);
			gl.uniform3fv(u.top, cur.top);
			gl.uniform3fv(u.hor, cur.hor);
			gl.uniform2fv(u.sp, cur.sp);
			gl.uniform3fv(u.sc, cur.sc);
			gl.uniform1f(u.star, cur.star);
			gl.uniform1f(u.cloud, cur.cloud);
			gl.uniform1f(u.rain, cur.rain);
			gl.uniform3fv(u.cc, cur.cc);
			gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
			raf = requestAnimationFrame(frame);
		};
		raf = requestAnimationFrame(frame);
		return () => cancelAnimationFrame(raf);
	});
</script>

<div class="absolute inset-0 overflow-hidden" style="background: {fallback}" aria-hidden="true">
	<canvas bind:this={canvas} width={width / 2} height={height / 2} class="absolute inset-0 h-full w-full"></canvas>
	{#if sketch}
		<PencilHorizon {width} ink={sketch.ink} opacity={sketch.opacity} gain={sketch.gain ?? 1} />
	{:else}
		<svg class="absolute bottom-0 left-0" width={width} height="260" viewBox="0 0 1280 260" preserveAspectRatio="none">
			<path d="M0 140 C 200 96, 380 120, 560 132 S 900 76, 1280 118 L1280 260 L0 260 Z" fill={rgb(pal.h1)} />
			<path d="M0 196 C 240 160, 420 188, 640 180 S 1000 150, 1280 186 L1280 260 L0 260 Z" fill={rgb(pal.h2)} />
		</svg>
	{/if}
</div>
