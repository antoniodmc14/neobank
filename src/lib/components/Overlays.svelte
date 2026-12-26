<script lang="ts">
	import AmountSheet from '#lib/components/AmountSheet.svelte';
	import AddMoney from '#lib/components/AddMoney.svelte';
	import RentFlow from '#lib/components/RentFlow.svelte';
	import SettingsSheet from '#lib/components/SettingsSheet.svelte';
	import SwapSheet from '#lib/components/SwapSheet.svelte';
	import { assetSymbolFromBrand } from '#lib/assetIcons';
	import AssetIcon from '#lib/components/AssetIcon.svelte';
	import BrandIcon from '#lib/components/BrandIcon.svelte';
	import CopyButton from '#lib/components/CopyButton.svelte';
	import HoldingDetail from '#lib/components/HoldingDetail.svelte';
	import Sheet from '#lib/components/Sheet.svelte';
	import SpendBar from '#lib/components/SpendBar.svelte';
	import { virtualCard } from '#lib/card';
	import { formatLeftMinor, formatLimitMinor, formatMonthlyMinor, formatTxnMinor, formatNotificationAge, formatTransactionDate, reveal } from '#lib/format';
	import { merchantIconFor } from '#lib/merchantIcons';
	import { major, minor, parseMinor } from '#lib/money';
	import { bank } from '#lib/stores/bankStore';

	const overlay = $derived($bank.overlay);
	const monthlyTotal = $derived(minor($bank.subscriptions.reduce((sum, item) => item.active ? sum + item.amountMinor : sum, 0)));
	const left = $derived(minor(Math.max(0, $bank.monthlyLimitMinor - $bank.cardSpentMinor)));
	const limitProgress = $derived((($bank.monthlyLimitMinor - 25_000) / (500_000 - 25_000)) * 100);

	let notificationClock = $state(0);
	$effect(() => {
		if (overlay?.kind !== 'notifications') return;
		notificationClock = Date.now();
		const timer = setInterval(() => notificationClock = Date.now(), 1000);
		return () => clearInterval(timer);
	});

	function close() {
		bank.close();
	}
</script>

{#snippet handle(label: string)}
	<button type="button" class="sheet-handle" aria-label={label} onclick={close}></button>
{/snippet}

{#if overlay?.kind === 'rent'}
	<RentFlow onclose={close} />
{:else if overlay?.kind === 'add' || overlay?.kind === 'withdraw' || overlay?.kind === 'buy'}
	{#key overlay.kind === 'buy' ? overlay.symbol : overlay.kind}
		<AddMoney onclose={close} flow={overlay.kind === 'buy' ? overlay : { kind: overlay.kind }} />
	{/key}
{:else if overlay?.kind === 'swap'}
	<SwapSheet onclose={close} />
{:else if overlay?.kind === 'topup'}
	<AmountSheet onclose={close} />
{:else if overlay?.kind === 'notifications'}
	<Sheet onclose={close} label="Notifications" anchor="top" surface="#101010">
		<div class="px-5 pb-6 pt-4">
			<div class="mb-4 flex items-center justify-between">
				<h2 class="text-[20px]">Notifications</h2>
				<button type="button" class="text-[13px] text-[#A1A1AA]" onclick={() => bank.markAllRead()}>
					Mark all read
				</button>
			</div>
			<div class="divide-y divide-[#262628]">
				{#each $bank.notifications as item (item.id)}
					<button
						type="button"
						class="flex w-full gap-3 py-3 text-left"
						onclick={() => bank.markRead(item.id)}
					>
						<span class="mt-1.5 h-2 w-2 shrink-0 rounded-full {item.unread ? 'bg-[#05AD61]' : 'bg-[#F3F3F3]/15'}"></span>
						<span>
							<span class="block text-[14px]">{item.title}</span>
							<span class="mt-0.5 block text-[12px] leading-snug text-[#A1A1AA]">{item.body}</span>
							<span class="mt-1 block text-[11px] text-[#A1A1AA]">{formatNotificationAge(item.createdAtMs, notificationClock)}</span>
						</span>
					</button>
				{/each}
			</div>
			<!-- Top-anchored sheet: the grab handle sits on the bottom edge. -->
			<button type="button" class="sheet-handle sheet-handle-bottom" aria-label="Close notifications" onclick={close}></button>
		</div>
	</Sheet>
{:else if overlay?.kind === 'limits'}
	<Sheet onclose={close} label="Monthly limit" surface="#101010" framed={false}>
		<div class="px-5 pb-7 pt-3">
			{@render handle('Close monthly limit')}
			<h2 class="cards-section-title">Monthly limit</h2>
			<p class="limit-note">Drag to resize the card limit. The balance left updates live.</p>
			<p class="limit-figure num">{reveal(formatLimitMinor($bank.monthlyLimitMinor), $bank.hideBalances)}</p>
			<input
				class="limit"
				type="range"
				min="250"
				max="5000"
				step="50"
				aria-label="Monthly limit"
				value={major($bank.monthlyLimitMinor)}
				style="--p: {limitProgress}%"
				oninput={(event) => {
					const amount = parseMinor(event.currentTarget.value);
					if (amount !== null) bank.setLimit(amount);
				}}
			/>
			<div class="limit-scale">
				<span>€250</span>
				<span>€5.000</span>
			</div>
			<div class="limit-left">
				<div class="limit-left-row">
					<span>Spending balance left</span>
					<span class="limit-left-value num">{reveal(formatLeftMinor(left), $bank.hideBalances)}</span>
				</div>
				<div class="mt-3">
					<SpendBar spent={$bank.cardSpentMinor} limit={$bank.monthlyLimitMinor} color="#05AD61" />
				</div>
				{#if $bank.monthlyLimitMinor < $bank.cardSpentMinor}
					<p class="limit-warn">This limit is already below what you spent this month.</p>
				{/if}
			</div>
			<button type="button" class="sheet-done press" onclick={close}>Done</button>
		</div>
	</Sheet>
{:else if overlay?.kind === 'settings'}
	<SettingsSheet onclose={close} />
{:else if overlay?.kind === 'details'}
	<Sheet onclose={close} label="Card details" surface="#101010" framed={false}>
		<div class="px-5 pb-7 pt-3">
			{@render handle('Close card details')}
			<h2 class="cards-section-title">Card details</h2>
			<p class="mt-1 text-[12px] leading-none tracking-[0.01em] text-[#A1A1AA]">{virtualCard.kind} · {virtualCard.network}</p>
			<dl class="card-details">
				<div>
					<dt>Cardholder</dt>
					<dd class="home-asset-symbol">{virtualCard.holder}</dd>
				</div>
				<div>
					<dt>Number</dt>
					<dd class="home-asset-price num">
						{virtualCard.number}<CopyButton value={virtualCard.numberRaw} label="card number" size={12} />
					</dd>
				</div>
				<div>
					<dt>Expiry</dt>
					<dd class="home-asset-price num">
						{virtualCard.expiry}<CopyButton value={virtualCard.expiry} label="expiry date" size={12} />
					</dd>
				</div>
				<div>
					<dt>CVV</dt>
					<dd class="home-asset-price num">
						{virtualCard.cvv}<CopyButton value={virtualCard.cvv} label="CVV" size={12} />
					</dd>
				</div>
				<div class="is-last">
					<dt>Status</dt>
					<dd><span class="home-asset-symbol text-[#05AD61]">Active</span></dd>
				</div>
			</dl>
			<button type="button" class="sheet-done press" onclick={close}>Done</button>
		</div>
	</Sheet>
{:else if overlay?.kind === 'apple'}
	<Sheet onclose={close} label="Apple Pay" surface="#101010" framed={false}>
		<div class="px-5 pb-7 pt-3">
			{@render handle('Close Apple Pay')}
			<div class="apple-title">
				<img src="/icons/apple_icon.svg" alt="" width="24" height="24" />
				<h2 class="cards-section-title">Apple Pay</h2>
			</div>
			{#if $bank.applePay}
				<p class="limit-note">NeoBank card ···· {virtualCard.number.slice(-4)} is on this iPhone.</p>
				<p class="apple-status"><span class="home-asset-symbol text-[#05AD61]">Added to Apple Pay</span></p>
				<button type="button" class="sheet-done press" onclick={close}>Done</button>
			{:else}
				<p class="limit-note">Add your virtual Mastercard and pay with a double click.</p>
				<button type="button" class="sheet-done press" onclick={() => bank.addToApplePay()}>Add to Apple Pay</button>
			{/if}
		</div>
	</Sheet>
{:else if overlay?.kind === 'subscriptions'}
	<Sheet onclose={close} label="Subscriptions" surface="#101010" framed={false}>
		<div class="px-5 pb-7 pt-3">
			{@render handle('Close subscriptions')}
			<h2 class="cards-section-title">Subscriptions</h2>
			<p class="limit-note">Pause or resume your recurring card payments.</p>
			<div class="subs-total">
				<span>Monthly recurring</span>
				<span class="num">{reveal(formatMonthlyMinor(monthlyTotal), $bank.hideBalances)}</span>
			</div>
			<ul class="subs-list">
				{#each $bank.subscriptions as sub (sub.id)}
					<li class="subs-row" class:is-paused={!sub.active}>
						<img src={merchantIconFor(sub.brand)} alt="" width="24" height="24" />
						<span class="subs-info">
							<span class="home-asset-symbol">{sub.title}</span>
							<span class="subs-meta">
								<span class="num">{reveal(formatMonthlyMinor(sub.amountMinor), $bank.hideBalances)}</span>
								<span aria-hidden="true">·</span>
								<span>{sub.active ? `Next billing: ${sub.nextBilling}` : 'Paused'}</span>
							</span>
						</span>
						<button
							type="button"
							role="switch"
							class="subs-switch press"
							aria-checked={sub.active}
							aria-label={`${sub.title} ${sub.active ? 'active' : 'paused'}`}
							onclick={() => bank.toggleSubscription(sub.id)}
						>
							<span class="subs-switch-knob"></span>
						</button>
					</li>
				{/each}
			</ul>
			<button type="button" class="sheet-done press" onclick={close}>Done</button>
		</div>
	</Sheet>
{:else if overlay?.kind === 'receipt'}
	{@const tx = $bank.transactions.find((item) => item.id === overlay.id)}
	<Sheet onclose={close} label="Receipt" surface="#101010">
		<div class="px-5 pb-7 pt-3">
			{@render handle('Close receipt')}
			{#if tx}
				{@const asset = assetSymbolFromBrand(tx.brand)}
				{@const merchantIcon = merchantIconFor(tx.brand)}
				<div class="flex flex-col items-center text-center">
					{#if asset}
						<AssetIcon symbol={asset} />
					{:else if merchantIcon}
						<img src={merchantIcon} alt="" width="52" height="52" />
					{:else}
						<BrandIcon name={tx.brand} size={52} />
					{/if}
					<h2 class="mt-3 text-[18px]">{tx.title}</h2>
					<p class="num mt-1 text-[32px] {tx.direction === 'in' ? 'text-[#05AD61]' : ''}">
						{reveal(`${tx.direction === 'in' ? '+' : '−'}${formatTxnMinor(tx.amountMinor)}`, $bank.hideBalances)}
					</p>
					<span class="mt-2 rounded-full bg-[#05AD61]/15 px-2.5 py-1 text-[12px] text-[#05AD61]">
						{tx.status}
					</span>
				</div>
				<dl class="receipt-metadata mt-5 text-[14px]">
					<div class="flex justify-between py-3"><dt class="text-[#A1A1AA]">Date</dt><dd>{formatTransactionDate(tx.date)}</dd></div>
					<div class="flex justify-between py-3"><dt class="text-[#A1A1AA]">Channel</dt><dd>{tx.channel}</dd></div>
					<div class="flex justify-between py-3"><dt class="text-[#A1A1AA]">Reference</dt><dd class="num">{tx.reference}</dd></div>
					<div class="py-3">
						<dt class="text-[#A1A1AA]">Note</dt>
						<dd class="mt-1 leading-snug">{tx.detail}</dd>
					</div>
				</dl>
			{:else}
				<p class="py-8 text-center text-[#A1A1AA]">This receipt is no longer available.</p>
			{/if}
		</div>
	</Sheet>
{:else if overlay?.kind === 'holding'}
	{@const asset = $bank.holdings.find((item) => item.symbol === overlay.symbol)}
	<Sheet onclose={close} label="Holding">
		{#if asset}
			<HoldingDetail
				{asset}
				hidden={$bank.hideBalances}
				held={overlay.source === 'portfolio' && asset.position !== null}
				onclose={close}
				onbuy={() => bank.open({ kind: 'buy', symbol: asset.symbol })}
				onsell={() => bank.open({ kind: 'swap' })}
			/>
		{/if}
	</Sheet>
{/if}
