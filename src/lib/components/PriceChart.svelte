<script lang="ts">
	import type { IChartApi, ISeriesApi, MouseEventParams, Time, UTCTimestamp } from 'lightweight-charts';
	import { onMount } from 'svelte';
	import { prefersReducedMotion } from '#lib/motion';
	import type { PricePoint } from '#lib/priceSeries';

	let {
		points,
		positive = true,
		onscrub
	}: {
		points: PricePoint[];
		positive?: boolean;
		onscrub: (index: number | null) => void;
	} = $props();

	/**
	 * Visual knobs for the area chart. Line width is limited by lightweight-charts to whole pixels.
	 */
	const chartStyle = {
		lineWidth: 1 as const,
		crosshair: 'rgba(255, 255, 255, 0.7)',
		markerBorder: '#101010',
		markerRadius: 4,
		up: {
			line: '#05AD61',
			top: 'rgba(5, 173, 97, 0.32)',
			bottom: 'rgba(5, 173, 97, 0)'
		},
		down: {
			line: '#FB7185',
			top: 'rgba(251, 113, 133, 0.32)',
			bottom: 'rgba(251, 113, 133, 0)'
		}
	};

	let container = $state<HTMLDivElement | null>(null);
	let chart = $state<IChartApi | null>(null);
	let area = $state<ISeriesApi<'Area'> | null>(null);

	const morphMs = 280;

	let pointsRef: PricePoint[] = [];
	let targetRef: PricePoint[] = [];
	let displayed: number[] = [];
	let report: (index: number | null) => void = () => {};
	let pressed = false;
	let morphing = false;
	let alive = true;
	let frameId = 0;
	let generation = 0;

	function easeOut(amount: number): number {
		return 1 - (1 - amount) ** 3;
	}

	/** Stretch two series onto one point count so each index can blend. */
	function sample(values: number[], count: number): number[] {
		if (count <= 0) return [];
		if (values.length === 0) return new Array<number>(count).fill(0);
		if (values.length === 1 || count === 1) return new Array<number>(count).fill(values[values.length - 1]);
		const last = values.length - 1;
		const sampled: number[] = [];
		for (let index = 0; index < count; index += 1) {
			const position = (index / (count - 1)) * last;
			const left = Math.min(last - 1, Math.floor(position));
			const local = index === count - 1 ? 1 : position - left;
			sampled.push(values[left] + (values[left + 1] - values[left]) * local);
		}
		return sampled;
	}

	function cancelMorph() {
		generation += 1;
		if (frameId !== 0) {
			cancelAnimationFrame(frameId);
			frameId = 0;
		}
	}

	function show(series: ISeriesApi<'Area'>, api: IChartApi, next: PricePoint[]) {
		series.setData(bars(next));
		api.timeScale().fitContent();
		displayed = next.map((point) => point.value);
		pointsRef = next;
		morphing = false;
	}

	/** Drop a running morph and keep the line on the timeframe the header is using. */
	function settle() {
		if (!morphing) return;
		cancelMorph();
		morphing = false;
		if (!area || !chart || targetRef.length === 0) return;
		show(area, chart, targetRef);
	}

	function bars(source: PricePoint[]): { time: UTCTimestamp; value: number }[] {
		const data: { time: UTCTimestamp; value: number }[] = [];
		for (const point of source) {
			const time = Math.floor(point.time / 1000) as UTCTimestamp;
			const previous = data[data.length - 1];
			if (previous && previous.time === time) {
				previous.value = point.value;
				continue;
			}
			data.push({ time, value: point.value });
		}
		return data;
	}

	function paint(series: ISeriesApi<'Area'>, up: boolean) {
		const palette = up ? chartStyle.up : chartStyle.down;
		series.applyOptions({
			lineColor: palette.line,
			lineWidth: chartStyle.lineWidth,
			topColor: palette.top,
			bottomColor: palette.bottom,
			priceLineVisible: false,
			lastValueVisible: false,
			crosshairMarkerVisible: true,
			crosshairMarkerRadius: chartStyle.markerRadius,
			crosshairMarkerBorderColor: chartStyle.markerBorder,
			crosshairMarkerBackgroundColor: palette.line,
			crosshairMarkerBorderWidth: 2
		});
	}

	$effect(() => {
		report = onscrub;
	});

	$effect(() => {
		const next = points;
		const up = positive;
		const series = area;
		const api = chart;
		targetRef = next;
		if (!series || !api) {
			pointsRef = next;
			return;
		}
		paint(series, up);
		if (!alive || pressed || displayed.length === 0 || prefersReducedMotion()) {
			cancelMorph();
			show(series, api, next);
			return;
		}

		const from = sample(displayed, next.length);
		const to = next.map((point) => point.value);
		const times = next.map((point) => point.time);
		const started = performance.now();
		const token = generation;
		morphing = true;
		pointsRef = next;

		const step = (now: number) => {
			if (!alive || token !== generation) return;
			const raw = Math.min(1, (now - started) / morphMs);
			const eased = easeOut(raw);
			const visual = from.map((value, index) => ({
				time: times[index],
				value: value + (to[index] - value) * eased
			}));
			displayed = visual.map((point) => point.value);
			series.setData(bars(visual));
			api.timeScale().fitContent();
			if (raw < 1) {
				frameId = requestAnimationFrame(step);
				return;
			}
			frameId = 0;
			show(series, api, next);
		};

		frameId = requestAnimationFrame(step);

		return () => {
			cancelMorph();
		};
	});

	onMount(() => {
		if (typeof window === 'undefined' || !container) return;

		const host = container;
		let dead = false;
		let localChart: IChartApi | null = null;
		let localSeries: ISeriesApi<'Area'> | null = null;

		const onMove = (param: MouseEventParams<Time>) => {
			if (!pressed) {
				report(null);
				return;
			}
			const stamp = typeof param.time === 'number' ? param.time : null;
			if (!param.point || stamp === null) {
				report(null);
				return;
			}
			const index = pointsRef.findIndex((point) => Math.floor(point.time / 1000) === stamp);
			report(index >= 0 ? index : null);
		};

		const chartSurface = (): HTMLCanvasElement | null => {
			for (const canvas of host.querySelectorAll('canvas')) {
				if (canvas.style.zIndex === '2' && canvas.clientWidth > 0) return canvas;
			}
			return null;
		};

		const chartMouse = (type: 'mouseenter' | 'mousemove' | 'mouseleave', event: PointerEvent) => {
			const canvas = chartSurface();
			if (!canvas) return;
			canvas.dispatchEvent(
				new MouseEvent(type, {
					bubbles: true,
					cancelable: true,
					clientX: event.clientX,
					clientY: event.clientY,
					view: window
				})
			);
		};

		const swallowTouch = (event: TouchEvent) => {
			event.preventDefault();
			event.stopPropagation();
		};

		const onPointerDown = (event: PointerEvent) => {
			if (event.pointerType === 'mouse' && event.button !== 0) return;
			settle();
			pressed = true;
			try {
				host.setPointerCapture(event.pointerId);
			} catch {
				// Pointer capture is unavailable for some synthetic events.
			}
			if (event.pointerType !== 'mouse') {
				chartMouse('mouseenter', event);
				chartMouse('mousemove', event);
			}
		};

		const onPointerMove = (event: PointerEvent) => {
			if (!pressed || event.pointerType === 'mouse') return;
			chartMouse('mousemove', event);
		};

		const onPointerUp = (event: PointerEvent) => {
			if (!pressed) return;
			pressed = false;
			chartMouse('mouseleave', event);
			localChart?.clearCrosshairPosition();
			report(null);
		};

		host.addEventListener('touchstart', swallowTouch, { capture: true, passive: false });
		host.addEventListener('touchmove', swallowTouch, { capture: true, passive: false });
		host.addEventListener('touchend', swallowTouch, { capture: true, passive: false });
		host.addEventListener('touchcancel', swallowTouch, { capture: true, passive: false });
		host.addEventListener('pointerdown', onPointerDown);
		host.addEventListener('pointermove', onPointerMove);
		host.addEventListener('pointerup', onPointerUp);
		host.addEventListener('pointercancel', onPointerUp);

		const resize = () => {
			if (!localChart) return;
			const nextWidth = host.clientWidth;
			const nextHeight = host.clientHeight;
			if (nextWidth === 0 || nextHeight === 0) return;
			localChart.resize(nextWidth, nextHeight);
		};

		const observer = new ResizeObserver(resize);
		observer.observe(host);

		void import('lightweight-charts').then((lib) => {
			if (dead) return;
			const palette = positive ? chartStyle.up : chartStyle.down;
			localChart = lib.createChart(host, {
				width: host.clientWidth,
				height: host.clientHeight,
				layout: {
					background: { type: lib.ColorType.Solid, color: 'transparent' },
					textColor: '#A1A1AA',
					fontFamily: "'Founders Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif",
					attributionLogo: false
				},
				grid: {
					vertLines: { visible: false },
					horzLines: { visible: false }
				},
				rightPriceScale: {
					visible: false,
					borderVisible: false,
					scaleMargins: { top: 0.12, bottom: 0.08 }
				},
				leftPriceScale: { visible: false, borderVisible: false },
				timeScale: { visible: false, borderVisible: false },
				crosshair: {
					mode: lib.CrosshairMode.Magnet,
					vertLine: {
						visible: true,
						color: chartStyle.crosshair,
						width: 1,
						labelVisible: false
					},
					horzLine: { visible: false, labelVisible: false }
				},
				handleScroll: false,
				handleScale: false,
				kineticScroll: { touch: false, mouse: false },
				trackingMode: { exitMode: lib.TrackingModeExitMode.OnTouchEnd }
			});
			localSeries = localChart.addSeries(lib.AreaSeries, {
				lineColor: palette.line,
				lineWidth: chartStyle.lineWidth,
				lineType: lib.LineType.Simple,
				topColor: palette.top,
				bottomColor: palette.bottom,
				relativeGradient: false,
				priceLineVisible: false,
				lastValueVisible: false,
				crosshairMarkerVisible: true,
				crosshairMarkerRadius: chartStyle.markerRadius,
				crosshairMarkerBorderColor: chartStyle.markerBorder,
				crosshairMarkerBackgroundColor: palette.line,
				crosshairMarkerBorderWidth: 2
			});
			localSeries.setData(bars(pointsRef));
			localChart.timeScale().fitContent();
			localChart.subscribeCrosshairMove(onMove);
			resize();
			chart = localChart;
			area = localSeries;
		});

		return () => {
			dead = true;
			alive = false;
			cancelMorph();
			observer.disconnect();
			host.removeEventListener('touchstart', swallowTouch, true);
			host.removeEventListener('touchmove', swallowTouch, true);
			host.removeEventListener('touchend', swallowTouch, true);
			host.removeEventListener('touchcancel', swallowTouch, true);
			host.removeEventListener('pointerdown', onPointerDown);
			host.removeEventListener('pointermove', onPointerMove);
			host.removeEventListener('pointerup', onPointerUp);
			host.removeEventListener('pointercancel', onPointerUp);
			if (localChart) {
				localChart.unsubscribeCrosshairMove(onMove);
				localChart.remove();
			}
			localChart = null;
			localSeries = null;
			chart = null;
			area = null;
		};
	});
</script>

<div bind:this={container} class="h-[168px] w-full touch-none" role="img" aria-label="Price chart"></div>
