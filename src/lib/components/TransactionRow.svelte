<script lang="ts">
	import { assetSymbolFromBrand } from '#lib/assetIcons';
	import AssetIcon from '#lib/components/AssetIcon.svelte';
	import BrandIcon from '#lib/components/BrandIcon.svelte';
	import { formatTxnMinor, formatTransactionDate, reveal } from '#lib/format';
	import { merchantIconFor } from '#lib/merchantIcons';
	import { bank } from '#lib/stores/bankStore';
	import type { Transaction } from '#lib/types';

	let { tx }: { tx: Transaction } = $props();

	const label = $derived(
		`${tx.direction === 'in' ? '+' : ''}${formatTxnMinor(tx.amountMinor)}`
	);
	const asset = $derived(assetSymbolFromBrand(tx.brand));
	const merchantIcon = $derived(merchantIconFor(tx.brand));
</script>

<button
	type="button"
	class="press flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-[#F3F3F3]/[0.03]"
	onclick={() => bank.open({ kind: 'receipt', id: tx.id })}
>
	{#if asset}
		<AssetIcon symbol={asset} size={24} />
	{:else if merchantIcon}
		<img
			src={merchantIcon}
			alt=""
			width="24"
			height="24"
			class="block h-6 w-6 shrink-0 rounded-full object-contain"
			draggable="false"
		/>
	{:else}
		<BrandIcon name={tx.brand} size={24} />
	{/if}
	<span class="min-w-0 flex-1">
		<span class="home-asset-symbol block truncate">{tx.title}</span>
		<span class="mt-1 block text-[12px] leading-none tracking-[0.01em] text-[#A1A1AA]">{formatTransactionDate(tx.date)}</span>
	</span>
	<span class="home-asset-price num shrink-0 {tx.direction === 'in' ? 'text-[#05AD61]' : 'text-[#F3F3F3]'}">
		{reveal(label, $bank.hideBalances)}
	</span>
</button>
