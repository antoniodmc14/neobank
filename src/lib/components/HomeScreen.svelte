<script lang="ts">
	import AssetIcon from '#lib/components/AssetIcon.svelte';
	import Sparkline from '#lib/components/Sparkline.svelte';
	import { spendingCard } from '#lib/card';
	import { formatAssetMinor, formatBalanceMinor, formatChange, formatPowerMinor, reveal } from '#lib/format';
	import { marketValueMinor } from '#lib/positions';
	import { bank } from '#lib/stores/bankStore';
	import type { AssetSymbol } from '#lib/types';

	let market = $state<'all' | 'tradfi' | 'crypto' | 'winners'>('all');
	let flashBalance = $state(false);
	let flashPower = $state(false);
	let seenPulse = 0;
	let primed = false;

	const markets = [
		{ id: 'all', label: 'All' },
		{ id: 'tradfi', label: 'TradFi' },
		{ id: 'crypto', label: 'Crypto' },
		{ id: 'winners', label: 'Winners' }
	] as const;

	/** Move across the last week of spark anchors. The last point is the current price. */
	function weekMove(spark: number[]): number {
		const count = Math.min(6, spark.length);
		if (count < 2) return 0;
		const start = spark[spark.length - count];
		const end = spark[spark.length - 1];
		if (!start) return 0;
		return ((end - start) / start) * 100;
	}

	const winners = $derived(
		$bank.holdings
			.map((asset) => ({ asset, week: weekMove(asset.spark) }))
			.filter((item) => item.week > 0)
			.sort((a, b) => b.week - a.week)
	);

	const listed = $derived(
		$bank.holdings.filter((asset) => {
			if (market === 'tradfi') return asset.kind === 'stock';
			if (market === 'crypto') return asset.kind === 'crypto';
			return true;
		})
	);

	const unread = $derived($bank.notifications.some((item) => item.unread));
	const eye = $derived(
		$bank.cardRevealed
			? { src: '/icons/eye_open.svg', width: 16, height: 16 }
			: { src: '/icons/eye_close.svg', width: 15, height: 14 }
	);

	$effect(() => {
		const token = $bank.pulse;
		if (!primed) {
			primed = true;
			seenPulse = token;
			return;
		}
		if (token === seenPulse) return;
		seenPulse = token;
		flashBalance = true;
		flashPower = true;
		const timer = setTimeout(() => {
			flashBalance = false;
			flashPower = false;
		}, 700);
		return () => clearTimeout(timer);
	});

</script>

<div class="home-screen scroll-none">
		<section class="home-card home-balance flex flex-col">
			<div class="flex items-end justify-between">
				<img
					src="/icons/neobank_icon.svg"
					alt=""
					width="13"
					height="12"
					class="block h-3 w-[13px]"
					draggable="false"
				/>
				<button
					type="button"
					class="press relative before:absolute before:left-1/2 before:top-1/2 before:h-11 before:w-11 before:-translate-x-1/2 before:-translate-y-1/2 before:content-['']"
					aria-label="Notifications"
					onclick={() => bank.open({ kind: 'notifications' })}
				>
					<img
						src="/icons/neobank_bell.svg"
						alt=""
						width="13"
						height="15"
						class="block h-[15px] w-[13px]"
						draggable="false"
					/>
					{#if unread}
						<span class="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#A9D4FF] ring-2 ring-[#0E1419]"></span>
					{/if}
				</button>
			</div>
			<div class="mt-1 text-center">
				<p class="text-[13px] leading-none text-[#A1A1AA]">Total Balance</p>
				<p class="home-balance-value num mt-[7px] leading-none {flashBalance ? 'flash-green' : ''}">
					{reveal(formatBalanceMinor($bank.cash.EUR), $bank.hideBalances)}
				</p>
			</div>
			<div class="home-balance-actions mt-5">
				<button type="button" class="press relative flex shrink-0 flex-col items-center gap-[7px] before:absolute before:left-1/2 before:top-1/2 before:h-11 before:w-full before:min-w-11 before:-translate-x-1/2 before:-translate-y-1/2 before:content-['']" onclick={() => bank.open({ kind: 'add' })}>
					<img src="/icons/balance_dollar.svg" alt="" width="17" height="17" class="block h-[17px] w-[17px]" draggable="false" />
					<span class="whitespace-nowrap text-[9px] leading-none text-[#A1A1AA]">Add money</span>
				</button>
				<button type="button" class="press relative flex shrink-0 flex-col items-center gap-[7px] before:absolute before:left-1/2 before:top-1/2 before:h-11 before:w-full before:min-w-11 before:-translate-x-1/2 before:-translate-y-1/2 before:content-['']" onclick={() => bank.open({ kind: 'withdraw' })}>
					<img src="/icons/balance_withdraw.svg" alt="" width="17" height="17" class="block h-[17px] w-[17px]" draggable="false" />
					<span class="text-[9px] leading-none text-[#A1A1AA]">Withdraw</span>
				</button>
				<button type="button" class="press relative flex shrink-0 flex-col items-center gap-[7px] before:absolute before:left-1/2 before:top-1/2 before:h-11 before:w-full before:min-w-11 before:-translate-x-1/2 before:-translate-y-1/2 before:content-['']" onclick={() => bank.open({ kind: 'swap' })}>
					<img src="/icons/balance_swap.svg" alt="" width="17" height="17" class="block h-[17px] w-[17px]" draggable="false" />
					<span class="text-[9px] leading-none text-[#A1A1AA]">Swap</span>
				</button>
				<button type="button" class="press relative flex shrink-0 flex-col items-center gap-[7px] before:absolute before:left-1/2 before:top-1/2 before:h-11 before:w-full before:min-w-11 before:-translate-x-1/2 before:-translate-y-1/2 before:content-['']" onclick={() => bank.open({ kind: 'settings' })}>
					<img src="/icons/balance_settings.svg" alt="" width="17" height="17" class="block h-[17px] w-[17px]" draggable="false" />
					<span class="text-[9px] leading-none text-[#A1A1AA]">Settings</span>
				</button>
			</div>
		</section>

		<section class="home-card home-power flex flex-col">
			<div>
				<div class="flex h-[22px] items-center justify-between gap-3">
					<p class="mt-1 text-[13px] leading-none text-[#A1A1AA]">Spending Power</p>
					<button
						type="button"
						class="press relative inline-flex h-[22px] w-[68px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-[#F3F3F3] text-[12px] leading-none text-[#111112] before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-['']"
					>
						<img src="/icons/topup_plus.svg" alt="" width="14" height="14" class="block h-[14px] w-[14px] shrink-0" draggable="false" />
						<span class="mt-1 leading-none">Top Up</span>
					</button>
				</div>
				<p class="home-power-value num mt-[13px] leading-none {flashPower ? 'flash-green' : ''}">
					{reveal(formatPowerMinor($bank.spendingPowerMinor), $bank.hideBalances)}
				</p>
			</div>
			<div class="mt-auto flex items-end justify-between gap-2 pt-3">
				<button
					type="button"
					class="press flex min-w-0 items-center gap-2 text-left"
					aria-pressed={$bank.cardRevealed}
					aria-label={$bank.cardRevealed ? 'Hide card number' : 'Show card number'}
					onclick={() => bank.toggleReveal()}
				>
					<span class="num flex min-w-0 items-center gap-1.5 leading-none text-[#F3F3F3]/90">
						{#if $bank.cardRevealed}
							<span class="spending-power-digits mt-1">{spendingCard.revealed}</span>
						{:else}
							<span class="flex items-center gap-[3px]" aria-hidden="true">
								{#each [0, 1, 2, 3, 4, 5] as dot (dot)}
									<img
										src="/icons/circle_number.svg"
										alt=""
										width="8"
										height="8"
										class="block h-[8px] w-[8px]"
										draggable="false"
									/>
								{/each}
							</span>
							<span class="spending-power-digits mt-1">{spendingCard.last4}</span>
						{/if}
					</span>
					<img
						src={eye.src}
						alt=""
						width={eye.width}
						height={eye.height}
						class="block shrink-0"
						draggable="false"
					/>
				</button>
				<img
					src="/icons/mastercard_icon.svg"
					alt="Mastercard"
					width="43"
					height="32"
					class="block h-[32px] w-[43px] shrink-0"
					draggable="false"
				/>
			</div>
		</section>

		<section class="home-card home-promo flex flex-col">
			<div>
				<h2 class="home-promo-title">Pay your rent with crypto</h2>
				<p class="home-promo-subtitle mt-1.5 text-[#A1A1AA]">No delays, just smooth payments</p>
			</div>
			<div class="flex items-center justify-between gap-3">
				<button
					type="button"
					class="press relative inline-flex h-[26px] w-[95px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-[#F3F3F3] text-[#111112] before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-['']"
					onclick={() => bank.open({ kind: 'rent' })}
				>
					<span class="home-promo-cta-label mt-1">Set Up Rent</span>
					<img
						src="/icons/right_arrow.svg"
						alt=""
						width="15"
						height="13"
						class="block h-[13px] w-[15px] shrink-0"
						draggable="false"
					/>
				</button>
				<img
					src="/icons/Full_Logo.svg"
					alt="NeoBank"
					width="76"
					height="20"
					class="block h-[20px] w-[76px] shrink-0"
					draggable="false"
				/>
			</div>
		</section>

		<section class="home-card home-assets">
			<div class="flex px-4" role="tablist" aria-label="Filter assets">
				{#each markets as item (item.id)}
					<button
						type="button"
						class="home-asset-filter hit-44 press"
						role="tab"
						aria-selected={market === item.id}
						onclick={() => (market = item.id)}
					>
						{item.label}
					</button>
				{/each}
			</div>
			{#if market === 'winners'}
				<div class="flex flex-col">
					{#each winners as { asset, week }, index (asset.symbol)}
						<article class="home-winner" class:is-last={index === winners.length - 1}>
							<button
								type="button"
								class="flex w-full items-start justify-between gap-3 text-left"
								onclick={() => bank.open({ kind: 'holding', symbol: asset.symbol })}
							>
								<span class="flex items-center gap-3">
									<AssetIcon symbol={asset.symbol} size={24} />
									<span>
										<span class="home-asset-symbol block">{asset.symbol}</span>
										<span class="mt-1 block text-[12px] leading-none text-[#A1A1AA]">{asset.name}</span>
									</span>
								</span>
								<span class="text-right">
									<span class="home-asset-price num block">
										{reveal(formatAssetMinor(asset.unitPriceMinor), $bank.hideBalances)}
									</span>
									<span class="mt-0.5 block text-[12px] text-[#05AD61]">{formatChange(week)}</span>
								</span>
							</button>
							<div class="mt-3 flex items-end justify-between gap-3">
								<Sparkline data={asset.spark} positive width={150} height={40} />
								<button
									type="button"
									class="press relative inline-flex h-[26px] items-center justify-center rounded-full bg-[#F3F3F3] px-4 text-[#111112] before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-['']"
									onclick={() => bank.open({ kind: 'buy', symbol: asset.symbol as AssetSymbol })}
								>
									<span class="home-promo-cta-label mt-1">Buy</span>
								</button>
							</div>
						</article>
					{/each}
				</div>
			{:else}
				{#each listed as asset (asset.symbol)}
					<button
						type="button"
						class="home-asset-row press flex w-full items-center gap-3 border-t border-[#262628] px-4 text-left hover:bg-[#F3F3F3]/[0.03]"
						onclick={() => bank.open({ kind: 'holding', symbol: asset.symbol })}
					>
						<AssetIcon symbol={asset.symbol} size={24} />
						<span class="home-asset-symbol min-w-0 flex-1">{asset.symbol}</span>
						<span class="home-asset-figures">
							<span class="home-asset-price num">
								{reveal(formatAssetMinor(asset.symbol === 'USDT' || asset.symbol === 'USDC' ? marketValueMinor(asset) : asset.unitPriceMinor), $bank.hideBalances)}
							</span>
							<span class="home-asset-change" class:is-up={asset.change >= 0}>
								{reveal(formatChange(asset.change), $bank.hideBalances)}
							</span>
						</span>
					</button>
				{/each}
			{/if}
		</section>
</div>
