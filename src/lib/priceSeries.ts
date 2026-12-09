import { round2 } from '#lib/format';

export type Timeframe = '1D' | '1W' | '1M' | '1Y' | 'ALL';

export const timeframes: Timeframe[] = ['1D', '1W', '1M', '1Y', 'ALL'];

export interface PricePoint {
	value: number;
	time: number;
}

const SERIES_END = Date.UTC(2026, 10, 24, 16, 41);

const windowLength: Record<Timeframe, number> = {
	'1D': 4,
	'1W': 6,
	'1M': 8,
	'1Y': 11,
	ALL: Number.POSITIVE_INFINITY
};

/** Points along the window. Dense enough to show separate highs and lows. */
const samples: Record<Timeframe, number> = {
	'1D': 140,
	'1W': 180,
	'1M': 220,
	'1Y': 260,
	ALL: 300
};

const spanMs: Record<Timeframe, number> = {
	'1D': 24 * 60 * 60 * 1000,
	'1W': 7 * 24 * 60 * 60 * 1000,
	'1M': 30 * 24 * 60 * 60 * 1000,
	'1Y': 365 * 24 * 60 * 60 * 1000,
	ALL: 2 * 365 * 24 * 60 * 60 * 1000
};

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Monotone cubic slopes. The curve passes through every anchor and does not overshoot them,
 * so the window still starts and ends on the original spark, including the current price.
 */
function tangents(values: number[]): number[] {
	const count = values.length;
	const slope = new Array<number>(count).fill(0);
	if (count < 2) return slope;
	const delta: number[] = [];
	for (let index = 0; index < count - 1; index += 1) delta.push(values[index + 1] - values[index]);
	slope[0] = delta[0];
	slope[count - 1] = delta[count - 2];
	for (let index = 1; index < count - 1; index += 1) {
		slope[index] = delta[index - 1] * delta[index] <= 0 ? 0 : (delta[index - 1] + delta[index]) / 2;
	}
	for (let index = 0; index < count - 1; index += 1) {
		if (delta[index] === 0) {
			slope[index] = 0;
			slope[index + 1] = 0;
			continue;
		}
		const left = slope[index] / delta[index];
		const right = slope[index + 1] / delta[index];
		const sum = left * left + right * right;
		if (sum > 9) {
			const scale = 3 / Math.sqrt(sum);
			slope[index] = scale * left * delta[index];
			slope[index + 1] = scale * right * delta[index];
		}
	}
	return slope;
}

function hermite(start: number, end: number, startSlope: number, endSlope: number, t: number): number {
	const t2 = t * t;
	const t3 = t2 * t;
	return (
		(2 * t3 - 3 * t2 + 1) * start +
		(t3 - 2 * t2 + t) * startSlope +
		(-2 * t3 + 3 * t2) * end +
		(t3 - t2) * endSlope
	);
}

/** Expand the spark anchors into the smooth path the noise then rides on. */
function expand(anchors: number[], count: number): number[] {
	if (anchors.length === 0) return [];
	if (anchors.length === 1 || count <= 1) return [anchors[anchors.length - 1]];
	const slope = tangents(anchors);
	const segments = anchors.length - 1;
	const values: number[] = [];
	for (let index = 0; index < count; index += 1) {
		const scaled = (index / (count - 1)) * segments;
		const segment = Math.min(segments - 1, Math.floor(scaled));
		const local = index === count - 1 ? 1 : scaled - segment;
		values.push(hermite(anchors[segment], anchors[segment + 1], slope[segment], slope[segment + 1], local));
	}
	values[0] = anchors[0];
	values[values.length - 1] = anchors[anchors.length - 1];
	return values;
}

function mix(n: number): number {
	const x = Math.sin(n * 12.9898) * 43758.5453;
	return x - Math.floor(x);
}

/** Piecewise-linear noise in -1..1. Short periods read as separate price swings. */
function lattice(index: number, period: number, seed: number): number {
	const x = index / period;
	const left = Math.floor(x);
	const t = x - left;
	const a = mix(seed + left * 19.13) * 2 - 1;
	const b = mix(seed + (left + 1) * 19.13) * 2 - 1;
	return a + (b - a) * t;
}

function seedFrom(anchors: number[]): number {
	let seed = 17;
	for (const value of anchors) seed = (seed * 131 + Math.round(value * 100)) % 1_000_003;
	return seed + 1;
}

/**
 * Small swings sit on the anchor path. The rises and falls of that path stay visible,
 * and the window still opens and closes on the spark.
 */
function roughen(baseline: number[], anchors: number[]): number[] {
	const count = baseline.length;
	if (count < 4) return baseline.map((value) => round2(value));
	const seed = seedFrom(anchors);
	const price = Math.abs(baseline[count - 1]) || 1;
	let peak = baseline[0];
	let floor = baseline[0];
	for (const value of baseline) {
		peak = Math.max(peak, value);
		floor = Math.min(floor, value);
	}
	const amp = Math.max(price * 0.0035, (peak - floor) * 0.18);
	const signal: number[] = [];
	for (let index = 0; index < count; index += 1) {
		const mid = lattice(index, 7, seed + 80);
		const high = lattice(index, 2.6, seed + 160);
		const ramp = Math.min(1, index / 12, (count - 1 - index) / 12);
		signal.push((mid * 0.62 + high * 0.38) * ramp);
	}
	let energy = 0;
	for (const value of signal) energy += value * value;
	const gain = 1 / (Math.sqrt(energy / count) * 1.8 || 1);
	const values = baseline.map((value, index) => round2(value + signal[index] * gain * amp));
	values[0] = round2(baseline[0]);
	values[count - 1] = round2(baseline[count - 1]);
	return values;
}

/** Build the series for one timeframe. The last point is the current price. */
export function seriesFor(spark: number[], frame: Timeframe): PricePoint[] {
	const count = Math.min(spark.length, Math.max(2, windowLength[frame]));
	const anchors = spark.slice(-count);
	const values = roughen(expand(anchors, Math.max(samples[frame], anchors.length)), anchors);
	const end = SERIES_END;
	const start = end - spanMs[frame];
	const step = values.length === 1 ? 0 : (end - start) / (values.length - 1);
	return values.map((value, index) => ({ value, time: start + step * index }));
}

export function formatPointTime(time: number, frame: Timeframe): string {
	const date = new Date(time);
	const day = date.getUTCDate();
	const month = months[date.getUTCMonth()];
	if (frame === '1D') {
		const hours = String(date.getUTCHours()).padStart(2, '0');
		const minutes = String(date.getUTCMinutes()).padStart(2, '0');
		return `${day} ${month}, ${hours}:${minutes}`;
	}
	return `${day} ${month} ${date.getUTCFullYear()}`;
}
