<script lang="ts">
	import AssetIcon from '#lib/components/AssetIcon.svelte';
	import PriceChart from '#lib/components/PriceChart.svelte';
	import { formatAsset, formatAssetMinor, formatChange, formatMove, formatMoveMinor, reveal } from '#lib/format';
	import { formatPointTime, seriesFor, timeframes, type Timeframe } from '#lib/priceSeries';
	import { major, minor } from '#lib/money';
	import { marketValueMinor, ownedUnits } from '#lib/positions';
	import type { Holding } from '#lib/types';

	let {
		asset,
		hidden,
		held = false,
		onclose,
		onbuy,
		onsell
	}: {
		asset: Holding;
		hidden: boolean;
		/** True when opened from a held position in Wallet: shows investment metrics and Sell. */
		held?: boolean;
		onclose: () => void;
		onbuy: () => void;
		onsell: () => void;
	} = $props();

	const position = $derived(asset.position);
	const heldUnits = $derived(ownedUnits(asset));
	const investedMinor = $derived(position?.costBasisMinor ?? minor(0));
	const averagePrice = $derived(heldUnits > 0 ? major(investedMinor) / heldUnits : 0);
	const outcome = $derived.by(() => {
		if (!position) return { delta: minor(0), percent: 0 };
		const value = marketValueMinor(asset);
		const delta = minor(value - position.costBasisMinor);
		const base = position.returnBasis === 'market' ? value : position.costBasisMinor;
		return { delta, percent: base === 0 ? 0 : (delta / base) * 100 };
	});

	function formatUnits(value: number) {
		return new Intl.NumberFormat('de-DE', { maximumFractionDigits: 4 }).format(value);
	}

	const frameLabels: Record<Timeframe, string> = {
		'1D': '1 D',
		'1W': '1 W',
		'1M': '1 M',
		'1Y': '1 Y',
		ALL: 'All'
	};

	let frame = $state<Timeframe>('1D');
	let scrub = $state<number | null>(null);

	$effect(() => {
		asset.symbol;
		frame = '1D';
		scrub = null;
	});

	const series = $derived(seriesFor(asset.spark, frame));
	const live = $derived(scrub !== null ? series[scrub] : undefined);

	const shownPrice = $derived(live ? live.value : major(asset.unitPriceMinor));
	const shownMove = $derived.by(() => {
		if (!live) {
			const base = major(asset.unitPriceMinor) / (1 + asset.change / 100);
			return { absolute: major(asset.unitPriceMinor) - base, percent: asset.change };
		}
		const base = series[0]?.value ?? live.value;
		const absolute = live.value - base;
		const percent = base === 0 ? 0 : (absolute / base) * 100;
		return { absolute, percent };
	});

	const up = $derived(shownMove.percent >= 0);
	const chartUp = $derived((series.at(-1)?.value ?? 0) >= (series[0]?.value ?? 0));

	function selectFrame(next: Timeframe) {
		frame = next;
		scrub = null;
	}
</script>

<div class="px-5 pb-7 pt-3">
	<button
		type="button"
		class="relative mx-auto mb-4 block h-1 w-10 rounded-full bg-[#F3F3F3]/20 before:absolute before:-inset-x-6 before:-inset-y-3 before:content-['']"
		aria-label="Close holding"
		onclick={onclose}
	></button>
	<div class="flex items-center gap-3">
		<AssetIcon symbol={asset.symbol} />
		<div class="min-w-0">
			<h2 class="text-[20px] leading-none">{asset.name}</h2>
			<p class="mt-1 text-[13px] text-[#A1A1AA]">
				{asset.symbol} · {asset.kind === 'crypto' ? 'Crypto' : 'Stock'}
			</p>
		</div>
	</div>
	<p class="num mt-5 whitespace-nowrap text-[32px] leading-none">
		{reveal(formatAsset(shownPrice), hidden)}
	</p>
	<p class="mt-2 whitespace-nowrap text-[13px] tracking-[0.01em] {up ? 'text-[#05AD61]' : 'text-[#FB7185]'}">
		{reveal(`${formatMove(shownMove.absolute)} (${formatChange(shownMove.percent)})`, hidden)}
	</p>
	<p class="mt-1 h-4 text-[12px] leading-none text-[#A1A1AA]">
		{#if live}{formatPointTime(live.time, frame)}{/if}
	</p>
	<div class="mt-2">
		<PriceChart points={series} positive={chartUp} onscrub={(index) => (scrub = index)} />
	</div>
	<div class="holding-frames" role="tablist" aria-label="Timeframe">
		{#each timeframes as item (item)}
			<button
				type="button"
				class="holding-frame press"
				role="tab"
				aria-selected={frame === item}
				onclick={() => selectFrame(item)}
			>
				<span>{frameLabels[item]}</span>
			</button>
		{/each}
	</div>
	{#if held && position}
		<dl class="card-details holding-metrics" aria-label="Your position">
			<div>
				<dt>Holding</dt>
				<dd class="home-asset-price num">{reveal(`${formatUnits(heldUnits)} ${asset.symbol}`, hidden)}</dd>
			</div>
			<div>
				<dt>Invested</dt>
				<dd class="home-asset-price num">{reveal(formatAssetMinor(investedMinor), hidden)}</dd>
			</div>
			<div>
				<dt>Average buy price</dt>
				<dd class="home-asset-price num">{reveal(formatAsset(averagePrice), hidden)}</dd>
			</div>
			<div class="is-last">
				<dt>Profit / loss</dt>
				<dd class="home-asset-price num" class:is-up={outcome.delta >= 0} class:is-down={outcome.delta < 0}>
					{reveal(`${formatMoveMinor(outcome.delta)} · ${formatChange(outcome.percent)}`, hidden)}
				</dd>
			</div>
		</dl>
		<div class="holding-actions">
			<button type="button" class="holding-go is-buy press" onclick={onbuy}><span>Buy</span></button>
			<button type="button" class="holding-go press" onclick={onsell}><span>Sell</span></button>
		</div>
	{:else}
		<button type="button" class="holding-go is-buy is-solo press" onclick={onbuy}>
			<span>Buy {asset.symbol}</span>
		</button>
	{/if}
</div>

<style>
	.holding-frames {
		display: flex;
		justify-content: space-between;
		margin-top: 12px;
	}

	.holding-frame {
		position: relative;
		width: 47px;
		height: 22px;
		flex: none;
		border: 0;
		border-radius: 999px;
		background: transparent;
		padding: 0;
		color: #a1a1aa;
		font: inherit;
		font-size: 11px;
		font-weight: 400;
		letter-spacing: 0.01em;
		line-height: 1;
	}

	.holding-frame span {
		display: block;
		line-height: 1;
		transform: translateY(3px);
	}

	.holding-frame::after {
		content: '';
		position: absolute;
		left: 50%;
		top: 50%;
		width: 44px;
		height: 44px;
		transform: translate(-50%, -50%);
	}

	.holding-frame[aria-selected='true'] {
		background: #f3f3f3;
		color: #101010;
	}

	@media (prefers-reduced-motion: no-preference) {
		.holding-frame[aria-selected='true'] {
			animation: holding-frame-settle 120ms ease-out;
		}
	}

	@keyframes holding-frame-settle {
		from {
			background-color: #d6d6d6;
		}
		to {
			background-color: #f3f3f3;
		}
	}

	.holding-metrics {
		margin-top: 4px;
	}

	.holding-metrics > div {
		min-height: 34px;
		padding: 8px 0;
	}

	.holding-metrics dd.is-up {
		color: #05ad61;
	}

	.holding-metrics dd.is-down {
		color: #fb7185;
	}

	.holding-actions {
		display: flex;
		gap: 12px;
		margin-top: 16px;
	}

	.holding-go {
		position: relative;
		display: inline-flex;
		height: 26px;
		flex: 1 1 0;
		align-items: center;
		justify-content: center;
		border: 1px solid #7b7b7b;
		border-radius: 999px;
		background: #101010;
		padding: 0 14px;
		color: #c8c8c8;
		font: inherit;
		font-size: 14px;
		font-weight: 400;
		letter-spacing: 0.01em;
	}

	.holding-go.is-buy {
		border-color: transparent;
		background: #f3f3f3;
		color: #101010;
	}

	.holding-go.is-solo {
		width: 100%;
		margin-top: 16px;
	}

	.holding-go span {
		display: block;
		transform: translateY(2px);
	}

	.holding-go::before {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		top: 50%;
		height: 44px;
		transform: translateY(-50%);
	}
</style>