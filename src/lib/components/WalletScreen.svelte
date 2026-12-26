<script lang="ts">
	import ArrowDown from 'lucide-svelte/icons/arrow-down';
	import ArrowUp from 'lucide-svelte/icons/arrow-up';
	import { assetSymbolFromBrand } from '#lib/assetIcons';
	import AssetIcon from '#lib/components/AssetIcon.svelte';
	import BrandIcon from '#lib/components/BrandIcon.svelte';
	import PriceChart from '#lib/components/PriceChart.svelte';
	import { formatAssetMinor, formatBalance, formatBalanceMinor, formatChange, formatMove, formatMoveMinor, formatTransactionDate, reveal } from '#lib/format';
	import { merchantIconFor } from '#lib/merchantIcons';
	import { major, minor, type Minor } from '#lib/money';
	import { marketValueMinor } from '#lib/positions';
	import { formatPointTime, seriesFor, type Timeframe } from '#lib/priceSeries';
	import { cashEuroMinor, rentBalance } from '#lib/rentFunding';
	import { bank } from '#lib/stores/bankStore';
	import type { AssetSymbol, Holding } from '#lib/types';

	const frames: { id: Timeframe; label: string; caption: string }[] = [
		{ id: '1D', label: '1 D', caption: 'Last day' },
		{ id: '1W', label: '1 W', caption: 'Last week' },
		{ id: '1M', label: '1 M', caption: 'Last month' },
		{ id: '1Y', label: '1 Y', caption: 'Last year' },
		{ id: 'ALL', label: 'All', caption: 'All time' }
	];

	let frame = $state<Timeframe>('1M');
	let scrub = $state<number | null>(null);

	// Keep the existing display order for seeded positions; new positions are appended.
	const portfolioOrder: AssetSymbol[] = ['HYPE', 'BTC', 'ANT', 'USDT', 'USDC'];
	const rank = (symbol: AssetSymbol) => {
		const index = portfolioOrder.indexOf(symbol);
		return index < 0 ? portfolioOrder.length : index;
	};
	const portfolio = $derived(
		$bank.holdings.filter((asset) => asset.position !== null)
			.sort((a, b) => rank(a.symbol) - rank(b.symbol))
	);
	const cashMinor = $derived(cashEuroMinor($bank));
	const usdEuroMinor = $derived(minor(cashMinor - $bank.cash.EUR));
	const portfolioMinor = $derived(minor(portfolio.reduce<number>((sum, item) => sum + marketValueMinor(item), cashMinor)));
	const portfolioValue = $derived(major(portfolioMinor));
	const netWorth = $derived(portfolioValue);
	const selected = $derived(frames.find((item) => item.id === frame) ?? frames[2]);

	const points = $derived(
		seriesFor(frame === 'ALL' ? allTimePath(portfolioValue) : portfolioSpark(portfolio, major(cashMinor)), frame)
	);
	const live = $derived(scrub !== null ? points[scrub] : undefined);
	const shownWorth = $derived(live ? live.value : netWorth);
	const shownMove = $derived((live ? live.value : (points.at(-1)?.value ?? netWorth)) - (points[0]?.value ?? netWorth));
	const up = $derived(shownMove >= 0);
	const chartUp = $derived((points.at(-1)?.value ?? 0) >= (points[0]?.value ?? 0));
	const high = $derived(points.reduce((max, point) => Math.max(max, point.value), points[0]?.value ?? netWorth));
	const low = $derived(points.reduce((min, point) => Math.min(min, point.value), points[0]?.value ?? netWorth));

	$effect(() => {
		frame;
		scrub = null;
	});

	/** Two-year path with drawdowns. The last step is today's portfolio; shorter frames stay on the recent spark. */
	function allTimePath(total: number): number[] {
		const shape = [0.88, 0.94, 1.01, 0.96, 0.87, 0.78, 0.84, 0.91, 0.86, 0.8, 0.89, 0.97, 1.04, 0.95, 1];
		return shape.map((step) => total * step);
	}

	function portfolioSpark(holdings: Holding[], cash: number): number[] {
		const length = Math.max(2, ...holdings.map((item) => item.spark.length), 2);
		const positions = holdings.map((asset) => ({ spark: asset.spark, value: major(marketValueMinor(asset)) }));
		const values: number[] = [];
		for (let index = 0; index < length; index += 1) {
			let sum = cash;
			for (const { spark, value } of positions) {
				const last = spark[spark.length - 1] || 1;
				const sample = spark[Math.min(index, spark.length - 1)] ?? last;
				sum += value * (sample / last);
			}
			values.push(sum);
		}
		return values;
	}

	function result(asset: Holding): { delta: Minor; percent: number } {
		const position = asset.position;
		if (!position) return { delta: minor(0), percent: 0 };
		const value = marketValueMinor(asset);
		const delta = minor(value - position.costBasisMinor);
		const base = position.returnBasis === 'market' ? value : position.costBasisMinor;
		return { delta, percent: base === 0 ? 0 : (delta / base) * 100 };
	}
</script>

<div class="wallet scroll-none">
	<p class="wallet-hero num">{reveal(formatBalance(shownWorth), $bank.hideBalances)}</p>
	<p class="wallet-move num" class:is-up={up}>
		{#if live}
			{reveal(`${formatMove(shownMove)} · ${formatPointTime(live.time, frame)}`, $bank.hideBalances)}
		{:else}
			{reveal(`${formatMove(shownMove)} ${selected.caption}`, $bank.hideBalances)}
		{/if}
	</p>

	<div class="wallet-chart">
		<div class="wallet-grid" aria-hidden="true">
			<span></span>
			<span></span>
			<span></span>
			<span></span>
		</div>
		<PriceChart {points} positive={chartUp} onscrub={(index) => (scrub = index)} />
	</div>

	<div class="wallet-range">
		<div>
			<p class="wallet-range-label is-up">
				<ArrowUp size={14} strokeWidth={1.75} />
				<span>High</span>
			</p>
			<p class="wallet-range-value num">{reveal(formatBalance(high), $bank.hideBalances)}</p>
		</div>
		<div class="is-end">
			<p class="wallet-range-label is-down">
				<span>Low</span>
				<ArrowDown size={14} strokeWidth={1.75} />
			</p>
			<p class="wallet-range-value num">{reveal(formatBalance(low), $bank.hideBalances)}</p>
		</div>
	</div>

	<div class="wallet-frames" role="tablist" aria-label="Timeframe">
		{#each frames as item (item.id)}
			<button
				type="button"
				class="wallet-frame"
				role="tab"
				aria-selected={frame === item.id}
				onclick={() => (frame = item.id)}
			>
				<span>{item.label}</span>
			</button>
		{/each}
	</div>

	<div class="wallet-actions">
		<button type="button" class="wallet-go is-add press" onclick={() => bank.open({ kind: 'add' })}>
			<img src="/icons/topup_plus.svg" alt="" width="14" height="14" draggable="false" />
			<span>Add money</span>
		</button>
		<button type="button" class="wallet-go press" onclick={() => bank.open({ kind: 'withdraw' })}>
			<img src="/icons/balance_withdraw.svg" alt="" width="14" height="14" draggable="false" />
			<span>Withdraw</span>
		</button>
	</div>

	<section class="wallet-section" aria-label="Portfolio">
		<div class="wallet-head">
			<h2>Portfolio</h2>
			<span class="num">{reveal(formatBalanceMinor(portfolioMinor), $bank.hideBalances)}</span>
		</div>
		<div class="wallet-row">
			<span class="wallet-asset">
				<img src="/icons/euro_icon.svg" alt="" width="24" height="24" />
			</span>
			<span class="wallet-copy">
				<span class="wallet-name">EUR</span>
				<span class="wallet-code">Cash</span>
			</span>
			<span class="wallet-figures">
				<span class="num">{reveal(formatAssetMinor($bank.cash.EUR), $bank.hideBalances)}</span>
			</span>
		</div>
		<div class="wallet-row wallet-cash">
			<span class="wallet-asset">
				<img src="/icons/dollars_icon.svg" alt="" width="24" height="24" />
			</span>
			<span class="wallet-copy">
				<span class="wallet-name">USD</span>
				<span class="wallet-code">Cash · {reveal(`${rentBalance($bank, 'USD').toLocaleString('de-DE', { maximumFractionDigits: 2 })} USD`, $bank.hideBalances)}</span>
			</span>
			<span class="wallet-figures">
				<span class="num">{reveal(formatAssetMinor(usdEuroMinor), $bank.hideBalances)}</span>
			</span>
		</div>
		{#each portfolio as asset (asset.symbol)}
			{@const outcome = result(asset)}
			<button
				type="button"
				class="wallet-row press"
				onclick={() => bank.open({ kind: 'holding', symbol: asset.symbol, source: 'portfolio' })}
			>
				<span class="wallet-asset">
					<AssetIcon symbol={asset.symbol} size={24} />
				</span>
				<span class="wallet-copy">
					<span class="wallet-name">{asset.symbol}</span>
					<span class="wallet-code">{asset.name}</span>
				</span>
				<span class="wallet-figures">
					<span class="num">{reveal(formatAssetMinor(marketValueMinor(asset)), $bank.hideBalances)}</span>
					<span class="wallet-change" class:is-up={outcome.delta >= 0}>
						{reveal(`${formatMoveMinor(outcome.delta)} · ${formatChange(outcome.percent)}`, $bank.hideBalances)}
					</span>
				</span>
			</button>
		{/each}
	</section>

	<section class="wallet-section" aria-label="Recent activity">
		<div class="wallet-head">
			<h2>Recent activity</h2>
		</div>
		{#each $bank.transactions as tx (tx.id)}
			{@const asset = assetSymbolFromBrand(tx.brand)}
			{@const merchantIcon = merchantIconFor(tx.brand)}
			<button
				type="button"
				class="wallet-row press"
				onclick={() => bank.open({ kind: 'receipt', id: tx.id })}
			>
				{#if asset}
					<AssetIcon symbol={asset} size={32} />
				{:else if merchantIcon}
					<img src={merchantIcon} alt="" width="32" height="32" draggable="false" />
				{:else}
					<BrandIcon name={tx.brand} size={32} />
				{/if}
				<span class="wallet-copy">
					<span class="wallet-name is-regular">{tx.title}</span>
					<span class="wallet-code">{formatTransactionDate(tx.date)}</span>
				</span>
				<span class="wallet-figures">
					<span class="num" class:is-in={tx.direction === 'in'}>
						{reveal(`${tx.direction === 'in' ? '+' : '−'}${formatBalanceMinor(tx.amountMinor)}`, $bank.hideBalances)}
					</span>
				</span>
			</button>
		{/each}
	</section>
</div>

<style>
	.wallet {
		height: 100%;
		overflow-x: hidden;
		overflow-y: auto;
		padding: 24px 16px 28px;
		background: #101010;
		color: #f3f3f3;
		font-family: 'Founders Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif;
		font-weight: 400;
		font-synthesis: none;
	}

	.wallet-hero {
		margin: 0;
		color: #f3f3f3;
		font-size: 32px;
		font-weight: 400;
		letter-spacing: -0.03em;
		line-height: 1.05;
		white-space: nowrap;
	}

	.wallet-move {
		margin: 8px 0 0;
		color: #fb7185;
		font-size: 13px;
		font-weight: 400;
		letter-spacing: 0.01em;
	}

	.wallet-move.is-up {
		color: #05ad61;
	}

	.wallet-chart {
		position: relative;
		margin-top: 16px;
	}

	.wallet-grid {
		position: absolute;
		inset: 0;
		z-index: 0;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		padding: 23px 0;
		pointer-events: none;
	}

	.wallet-grid span {
		display: block;
		height: 1px;
		background: repeating-linear-gradient(
			to right,
			rgba(243, 243, 243, 0.28) 0 1px,
			transparent 1px 4px
		);
	}

	.wallet-chart :global([role='img']) {
		position: relative;
		z-index: 1;
	}

	.wallet-range {
		display: flex;
		justify-content: space-between;
		margin-top: 12px;
	}

	.wallet-range .is-end {
		text-align: right;
	}

	.wallet-range-label {
		display: flex;
		align-items: center;
		gap: 4px;
		margin: 0;
		font-size: 12px;
		font-weight: 400;
		letter-spacing: 0.01em;
	}

	.wallet-range-label.is-up {
		color: #05ad61;
	}

	.wallet-range-label.is-down {
		justify-content: flex-end;
		color: #fb7185;
	}

	.wallet-range-label span {
		display: block;
		transform: translateY(1.5px);
	}

	.wallet-range-value {
		margin: 4px 0 0;
		color: #f3f3f3;
		font-size: 13px;
		font-weight: 400;
		letter-spacing: -0.03em;
	}

	.wallet-frames {
		display: flex;
		justify-content: space-between;
		margin-top: 16px;
	}

	.wallet-frame {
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

	.wallet-frame span {
		display: block;
		line-height: 1;
		transform: translateY(3px);
	}

	.wallet-frame::after {
		content: '';
		position: absolute;
		left: 50%;
		top: 50%;
		width: 44px;
		height: 44px;
		transform: translate(-50%, -50%);
	}

	.wallet-frame[aria-selected='true'] {
		background: #f3f3f3;
		color: #101010;
	}

	@media (prefers-reduced-motion: no-preference) {
		.wallet-frame[aria-selected='true'] {
			/* Settle between light tones so the dark label stays readable throughout. */
			animation: wallet-frame-settle 120ms ease-out;
		}
	}

	@keyframes wallet-frame-settle {
		from { background-color: #d6d6d6; }
		to { background-color: #f3f3f3; }
	}

	.wallet-actions {
		display: flex;
		width: 100%;
		justify-content: space-between;
		margin-top: 16px;
	}

	.wallet-go {
		position: relative;
		display: inline-flex;
		height: 26px;
		align-items: center;
		gap: 6px;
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

	.wallet-go.is-add img {
		filter: invert(1);
	}

	.wallet-go span {
		display: block;
		transform: translateY(2px);
	}

	.wallet-go img {
		display: block;
		flex: none;
	}

	.wallet-go::before {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		top: 50%;
		height: 44px;
		transform: translateY(-50%);
	}

	.wallet-section {
		margin-top: 28px;
	}

	.wallet-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 4px;
	}

	.wallet-head h2 {
		margin: 0;
		color: #f3f3f3;
		font-size: 16px;
		font-weight: 500;
		letter-spacing: 0.01em;
	}

	.wallet-head .num {
		color: #c8c8c8;
		font-size: 14px;
		font-weight: 400;
		letter-spacing: -0.03em;
	}

	.wallet-row {
		display: flex;
		width: 100%;
		min-height: 56px;
		align-items: center;
		gap: 12px;
		border: 0;
		border-bottom: 1px dotted rgba(243, 243, 243, 0.35);
		background: transparent;
		padding: 10px 0;
		color: #f3f3f3;
		font: inherit;
		text-align: left;
	}

	/* Available cash sits above the portfolio assets with clear separation. */
	.wallet-cash {
		margin-bottom: 20px;
	}

	.wallet-row img {
		display: block;
		width: 32px;
		height: 32px;
		flex: none;
		border-radius: 999px;
		object-fit: contain;
	}

	.wallet-asset {
		display: block;
		width: 24px;
		height: 24px;
		flex: none;
	}

	.wallet-asset img {
		width: 24px;
		height: 24px;
	}

	.wallet-copy {
		display: flex;
		min-width: 0;
		flex: 1;
		flex-direction: column;
		gap: 2px;
	}

	.wallet-name {
		overflow: hidden;
		color: #f3f3f3;
		font-size: 15px;
		font-weight: 500;
		letter-spacing: 0.01em;
		line-height: 1.15;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.wallet-name.is-regular {
		font-weight: 400;
	}

	.wallet-code {
		color: #a1a1aa;
		font-size: 12px;
		font-weight: 400;
		letter-spacing: 0.01em;
	}

	.wallet-figures {
		display: flex;
		flex: none;
		flex-direction: column;
		align-items: flex-end;
		gap: 2px;
	}

	.wallet-figures .num {
		color: #f3f3f3;
		font-size: 15px;
		font-weight: 400;
		letter-spacing: -0.03em;
		white-space: nowrap;
	}

	.wallet-figures .num.is-in {
		color: #05ad61;
	}

	.wallet-change {
		color: #fb7185;
		font-size: 12px;
		font-weight: 400;
		letter-spacing: 0.01em;
		white-space: nowrap;
	}

	.wallet-change.is-up {
		color: #05ad61;
	}
</style>
