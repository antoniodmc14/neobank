<script lang="ts">
	import BrandIcon from '#lib/components/BrandIcon.svelte';
	import CopyButton from '#lib/components/CopyButton.svelte';
	import SpendBar from '#lib/components/SpendBar.svelte';
	import TransactionRow from '#lib/components/TransactionRow.svelte';
	import { virtualCard } from '#lib/card';
	import { formatLeftMinor, formatLimitMinor, formatSpentMinor, reveal } from '#lib/format';
	import { minor } from '#lib/money';
	import { bank } from '#lib/stores/bankStore';

	const left = $derived(minor(Math.max(0, $bank.monthlyLimitMinor - $bank.cardSpentMinor)));

	const cardActions = [
		{ kind: 'details', label: 'Details', src: '/icons/details_card.svg', width: 23, height: 19 },
		{ kind: 'limits', label: 'Limits', src: '/icons/limits_card.svg', width: 19, height: 19 },
		{ kind: 'apple', label: 'Apple Pay', src: '/icons/apple_card.svg', width: 20, height: 19 },
		{ kind: 'favourites', label: 'Favourites', src: '/icons/favs_card.svg', width: 20, height: 19 }
	] as const;
</script>

<div class="h-full min-h-0 overflow-y-auto px-4 pb-4 pt-3 scroll-none">
	<div class="space-y-2.5">
		<section class="cards-frame p-3 pb-4">
			<div class="metal-card">
				<div class="metal-card-top">
					<img
						class="metal-card-logo"
						src="/icons/Full_Logo.svg"
						alt="NeoBank"
						width="87"
						height="24"
						draggable="false"
					/>
					<span class="metal-card-kind">Debit</span>
				</div>
				<span class="metal-chip" aria-hidden="true"></span>
				<div class="metal-card-pan">
					<p class="metal-card-number num">{virtualCard.number}</p>
					<CopyButton value={virtualCard.numberRaw} label="card number" size={12} />
				</div>
				<div class="metal-card-foot">
					<div class="metal-card-meta">
						<p class="metal-card-holder">{virtualCard.holder}</p>
						<div class="metal-card-facts">
							<div>
								<p class="metal-card-label">Expiry</p>
								<div class="metal-card-fact">
									<p class="metal-card-value num">{virtualCard.expiry}</p>
									<CopyButton value={virtualCard.expiry} label="expiry date" size={12} />
								</div>
							</div>
							<div>
								<p class="metal-card-label">CVV</p>
								<div class="metal-card-fact">
									<p class="metal-card-value num">{virtualCard.cvv}</p>
									<CopyButton value={virtualCard.cvv} label="CVV" size={12} />
								</div>
							</div>
						</div>
					</div>
					<BrandIcon name="mastercard" size={26} />
				</div>
			</div>

			<div class="mt-4 grid grid-cols-4">
				{#each cardActions as action (action.kind)}
					<button
						type="button"
						class="press relative flex flex-col items-center gap-[7px] before:absolute before:left-1/2 before:top-1/2 before:h-11 before:w-full before:min-w-11 before:-translate-x-1/2 before:-translate-y-1/2 before:content-['']"
						onclick={() => bank.open({ kind: action.kind })}
					>
						<span class="flex h-[19px] items-center justify-center">
							<img
								src={action.src}
								alt=""
								width={action.width}
								height={action.height}
								class="block h-[19px] w-auto"
								draggable="false"
							/>
						</span>
						<span class="text-[11px] font-normal leading-none tracking-[0.01em] text-[#A1A1AA]">{action.label}</span>
					</button>
				{/each}
			</div>
		</section>

		<section class="cards-frame px-4 py-4">
			<div class="flex items-center justify-between gap-3">
				<p class="text-[14px] text-[#F3F3F3]/85">Spending Balance left</p>
				<p class="num text-[18px] text-[#05AD61]">
					{reveal(formatLeftMinor(left), $bank.hideBalances)}
				</p>
			</div>
			<div class="mt-3">
				<SpendBar spent={$bank.cardSpentMinor} limit={$bank.monthlyLimitMinor} />
			</div>
			<div class="mt-4 grid grid-cols-[1fr_auto_1fr] items-start">
				<div>
					<p class="text-[12px] text-[#A1A1AA]">Spent on this card</p>
					<p class="num mt-1 text-[16px]">{reveal(formatSpentMinor($bank.cardSpentMinor), $bank.hideBalances)}</p>
				</div>
				<span class="mx-3 h-9 w-px bg-[#262628]"></span>
				<div>
					<p class="text-[12px] text-[#A1A1AA]">Monthly Limit</p>
					<p class="num mt-1 text-[16px]">{reveal(formatLimitMinor($bank.monthlyLimitMinor), $bank.hideBalances)}</p>
				</div>
			</div>
		</section>

		<section class="cards-frame">
			<h2 class="cards-section-title px-4 pb-1 pt-4">Recent Transactions</h2>
			<div class="divide-y divide-[#262628]">
				{#each $bank.transactions as tx (tx.id)}
					<TransactionRow {tx} />
				{/each}
			</div>
		</section>
	</div>
</div>
