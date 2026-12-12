<script lang="ts">
	import ArrowDown from 'lucide-svelte/icons/arrow-down';
	import ChevronDown from 'lucide-svelte/icons/chevron-down';
	import ChevronLeft from 'lucide-svelte/icons/chevron-left';
	import AssetIcon from '#lib/components/AssetIcon.svelte';
	import { major, parseMinor } from '#lib/money';
	import { ownedUnits } from '#lib/positions';
	import { bank } from '#lib/stores/bankStore';
	import type { AssetSymbol } from '#lib/types';

	let { onclose }: { onclose: () => void } = $props();

	const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
	const percents = [
		{ id: 0.25, label: '25%' },
		{ id: 0.5, label: '50%' },
		{ id: 0.75, label: '75%' },
		{ id: 1, label: 'MAX' }
	] as const;

	let panel = $state<HTMLDivElement | null>(null);
	let fromSymbol = $state<AssetSymbol>('USDT');
	let toSymbol = $state<AssetSymbol>('ETH');
	let raw = $state('0');
	let menu = $state<'from' | 'to' | null>(null);

	const cryptos = $derived($bank.holdings.filter((item) => item.kind === 'crypto'));
	const fromH = $derived(cryptos.find((item) => item.symbol === fromSymbol) ?? cryptos[0]);
	const toH = $derived(cryptos.find((item) => item.symbol === toSymbol) ?? cryptos[1]);
	const entered = $derived(parseMinor(raw));
	const amount = $derived(entered === null ? 0 : major(entered));

	const available = $derived(ownedUnits(fromH));
	const quote = $derived.by(() => {
		if (amount <= 0 || !fromH || !toH || toH.unitPriceMinor <= 0) return 0;
		return (amount * fromH.unitPriceMinor) / toH.unitPriceMinor;
	});
	const over = $derived(amount > available + 1e-6);
	const fromLabel = $derived(
		new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 }).format(amount)
	);

	function formatQuote(value: number): string {
		if (value === 0) return '0';
		const digits = value >= 1 ? 2 : 4;
		return new Intl.NumberFormat('de-DE', {
			minimumFractionDigits: value >= 1 ? 2 : 0,
			maximumFractionDigits: digits
		}).format(value);
	}

	function formatHeld(value: number): string {
		return new Intl.NumberFormat('de-DE', {
			minimumFractionDigits: 0,
			maximumFractionDigits: 2
		}).format(value);
	}

	const activePct = $derived.by(() => {
		const max = Math.floor(available);
		if (max <= 0 || amount <= 0) return null;
		if (amount === max) return 1;
		if (amount === Math.floor(max * 0.75)) return 0.75;
		if (amount === Math.floor(max * 0.5)) return 0.5;
		if (amount === Math.floor(max * 0.25)) return 0.25;
		return null;
	});

	function push(key: string) {
		menu = null;
		if (raw.replace(',', '').length >= 7) return;
		raw = raw === '0' ? key : `${raw}${key}`;
	}

	function erase() {
		menu = null;
		const next = raw.slice(0, -1);
		raw = next === '' ? '0' : next;
	}

	function apply(pct: number) {
		menu = null;
		const max = Math.floor(available);
		const next = pct === 1 ? max : Math.floor(max * pct);
		raw = String(Math.max(0, next));
	}

	function flip() {
		menu = null;
		const next = fromSymbol;
		fromSymbol = toSymbol;
		toSymbol = next;
		raw = '0';
	}

	function pick(side: 'from' | 'to', symbol: AssetSymbol) {
		menu = null;
		if (side === 'from' && symbol === fromSymbol) return;
		if (side === 'to' && symbol === toSymbol) return;
		if (side === 'from' && symbol === toSymbol) toSymbol = fromSymbol;
		if (side === 'to' && symbol === fromSymbol) fromSymbol = toSymbol;
		if (side === 'from') fromSymbol = symbol;
		else toSymbol = symbol;
		raw = '0';
	}

	function toggle(side: 'from' | 'to') {
		menu = menu === side ? null : side;
	}

	$effect(() => {
		panel?.focus();
	});
</script>

<div
	bind:this={panel}
	class="swap absolute inset-x-0 top-0 bottom-[calc(78px+env(safe-area-inset-bottom))] z-30 flex flex-col overflow-hidden bg-[#101010] pt-[env(safe-area-inset-top)] text-[#F3F3F3] outline-none md:bottom-[78px] md:top-[47px] md:pt-0"
	role="dialog"
	aria-modal="true"
	aria-label="Convert preview"
	tabindex="-1"
>
	<header class="swap-top">
		<button type="button" class="swap-icon press" aria-label="Back" onclick={onclose}>
			<ChevronLeft size={22} strokeWidth={1.75} />
		</button>
		<h1>
			<span>Convert preview</span>
			<span>{fromH?.name}/{toH?.name}</span>
		</h1>
		<button type="button" class="swap-speed">
			<span>Instant</span>
			<ChevronDown size={14} strokeWidth={1.75} />
		</button>
	</header>

	<div class="swap-main">
		<div class="swap-fields">
			<div class="swap-card">
				<p class="swap-figure">
					<span class="num">{fromLabel}</span><span class="swap-caret" aria-hidden="true"></span>
				</p>
				<div class="swap-pick">
					<button
						type="button"
						class="swap-pill press"
						aria-haspopup="listbox"
						aria-expanded={menu === 'from'}
						onclick={() => toggle('from')}
					>
						{#if fromH}
							<AssetIcon symbol={fromH.symbol} size={22} />
						{/if}
						<span>{fromH?.symbol}</span>
						<ChevronDown size={14} strokeWidth={1.75} />
					</button>
					{#if menu === 'from'}
						<div class="swap-menu" role="listbox" aria-label="From asset">
							{#each cryptos as asset (asset.symbol)}
								<button
									type="button"
									class="swap-option"
									role="option"
									aria-selected={asset.symbol === fromSymbol}
									onclick={() => pick('from', asset.symbol)}
								>
									<AssetIcon symbol={asset.symbol} size={22} />
									<span>{asset.symbol}</span>
								</button>
							{/each}
						</div>
					{/if}
				</div>
			</div>
			<button type="button" class="swap-flip" aria-label="Swap assets" onclick={flip}>
				<ArrowDown size={16} strokeWidth={1.75} />
			</button>
			<div class="swap-card">
				<p class="swap-figure is-out">
					<span class="num">{formatQuote(quote)}</span>
				</p>
				<div class="swap-pick">
					<button
						type="button"
						class="swap-pill press"
						aria-haspopup="listbox"
						aria-expanded={menu === 'to'}
						onclick={() => toggle('to')}
					>
						{#if toH}
							<AssetIcon symbol={toH.symbol} size={22} />
						{/if}
						<span>{toH?.symbol}</span>
						<ChevronDown size={14} strokeWidth={1.75} />
					</button>
					{#if menu === 'to'}
						<div class="swap-menu" role="listbox" aria-label="To asset">
							{#each cryptos as asset (asset.symbol)}
								<button
									type="button"
									class="swap-option"
									role="option"
									aria-selected={asset.symbol === toSymbol}
									onclick={() => pick('to', asset.symbol)}
								>
									<AssetIcon symbol={asset.symbol} size={22} />
									<span>{asset.symbol}</span>
								</button>
							{/each}
						</div>
					{/if}
				</div>
			</div>
		</div>

		{#if over && fromH}
			<p class="swap-note">
				You need a minimum balance of {formatHeld(available)} {fromH.symbol} to complete this transaction. Add funds and try again.
			</p>
		{/if}

		<div class="swap-spacer"></div>

		<button type="button" class="swap-go" aria-disabled="true" disabled={amount <= 0 || over}>Preview only</button>

		<div class="swap-percents">
			{#each percents as pct (pct.id)}
				<button
					type="button"
					class="swap-percent press"
					aria-pressed={activePct === pct.id}
					onclick={() => apply(pct.id)}
				>
					<span>{pct.label}</span>
				</button>
			{/each}
		</div>
	</div>

	<div class="swap-keys">
		{#each keys as key (key)}
			<button type="button" class="swap-key press" onclick={() => push(key)}>
				<span class="swap-key-label">{key}</span>
			</button>
		{/each}
		<span aria-hidden="true"></span>
		<button type="button" class="swap-key press" onclick={() => push('0')}>
			<span class="swap-key-label">0</span>
		</button>
		<button type="button" class="swap-key press" aria-label="Delete" onclick={erase}>
			<img src="/icons/borrar_icon.svg" alt="" width="26" height="20" draggable="false" />
		</button>
	</div>
</div>

<style>
	.swap {
		font-family: 'Founders Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif;
		font-weight: 400;
		font-synthesis: none;
	}

	.swap-top {
		display: grid;
		grid-template-columns: 96px minmax(0, 1fr) 96px;
		align-items: center;
		padding: 4px 8px 0;
	}

	.swap-top h1 {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 3px;
		margin: 0;
		color: #f3f3f3;
		font-size: 16px;
		font-weight: 500;
		letter-spacing: 0.01em;
		line-height: 1.05;
		text-align: center;
	}

	.swap-top h1 span:last-child {
		color: #c8c8c8;
		font-size: 12px;
		font-weight: 400;
	}

	.swap-icon {
		display: grid;
		width: 44px;
		height: 44px;
		place-items: center;
		border: 0;
		background: transparent;
		padding: 0;
		color: #f3f3f3;
	}

	.swap-speed {
		display: inline-flex;
		height: 28px;
		justify-self: end;
		align-items: center;
		gap: 2px;
		border: 1px solid rgba(49, 49, 49, 0.28);
		border-radius: 8px;
		background: #101010;
		padding: 0 8px 0 10px;
		color: #f3f3f3;
		font: inherit;
		font-size: 12px;
		letter-spacing: 0.01em;
	}

	.swap-speed span {
		display: block;
		transform: translateY(1px);
	}

	.swap-main {
		display: flex;
		min-height: 0;
		flex: 1;
		flex-direction: column;
		padding: 22px 16px 0;
	}

	.swap-fields {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.swap-card {
		display: flex;
		min-height: 76px;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		border: 1px solid rgba(49, 49, 49, 0.28);
		border-radius: 10px;
		background: #101010;
		padding: 14px 12px 14px 18px;
	}

	.swap-figure {
		display: flex;
		min-width: 0;
		align-items: center;
		margin: 0;
		color: #f3f3f3;
		font-size: 37px;
		font-weight: 400;
		letter-spacing: -0.03em;
		line-height: 1;
	}

	.swap-figure .num {
		letter-spacing: -0.03em;
	}

	.swap-figure.is-out {
		color: #c8c8c8;
	}

	.swap-caret {
		width: 1.5px;
		height: 0.82em;
		flex: none;
		margin-left: 3px;
		background: #f3f3f3;
		animation: swap-caret 1.05s steps(1) infinite;
	}

	@keyframes swap-caret {
		50% {
			opacity: 0;
		}
	}

	.swap-pick {
		position: relative;
		flex: none;
	}

	.swap-pill {
		display: inline-flex;
		height: 36px;
		align-items: center;
		gap: 6px;
		border: 1px solid rgba(49, 49, 49, 0.28);
		border-radius: 999px;
		background: #101010;
		padding: 0 10px 0 6px;
		color: #f3f3f3;
		font: inherit;
		font-size: 14px;
		font-weight: 500;
		letter-spacing: 0.01em;
	}

	.swap-pill span {
		display: block;
		transform: translateY(2px);
	}

	.swap-pill :global(svg) {
		flex: none;
		color: #c8c8c8;
	}

	.swap-menu {
		position: absolute;
		z-index: 3;
		top: calc(100% + 8px);
		right: 0;
		min-width: 132px;
		overflow: hidden;
		border: 1px solid rgba(49, 49, 49, 0.28);
		border-radius: 10px;
		background: #101010;
	}

	.swap-option {
		display: flex;
		width: 100%;
		min-height: 44px;
		align-items: center;
		gap: 8px;
		border: 0;
		background: transparent;
		padding: 0 12px;
		color: #f3f3f3;
		font: inherit;
		font-size: 15px;
		letter-spacing: 0.01em;
		text-align: left;
	}

	.swap-option span {
		display: block;
		transform: translateY(1px);
	}

	.swap-option[aria-selected='true'] {
		background: #2a2a2a;
	}

	.swap-flip {
		position: absolute;
		left: 50%;
		top: 50%;
		z-index: 1;
		display: grid;
		width: 32px;
		height: 32px;
		place-items: center;
		transform: translate(-50%, -50%);
		border: 1px solid rgba(49, 49, 49, 0.28);
		border-radius: 999px;
		background: #101010;
		padding: 0;
		color: #f3f3f3;
	}

	.swap-flip::before {
		content: '';
		position: absolute;
		width: 44px;
		height: 44px;
	}

	.swap-note {
		margin: 18px 8px 0;
		color: #a1a1aa;
		font-size: 13px;
		font-weight: 400;
		letter-spacing: 0.01em;
		line-height: 1.35;
		text-align: center;
	}

	.swap-spacer {
		flex: 1 1 auto;
		min-height: 12px;
	}

	.swap-go {
		position: relative;
		width: min(271px, 100%);
		height: 36px;
		align-self: center;
		flex: none;
		margin: 0 0 12px;
		border: 0;
		border-radius: 999px;
		background: #f3f3f3;
		color: #101010;
		font: inherit;
		font-size: 16px;
		letter-spacing: 0.01em;
	}

	.swap-go::before {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		top: 50%;
		height: 44px;
		transform: translateY(-50%);
	}

	.swap-go:disabled {
		background: #3a3a3a;
		color: #9a9a9a;
	}

	.swap-percents {
		display: flex;
		gap: 8px;
		margin-bottom: 8px;
	}

	.swap-percent {
		position: relative;
		height: 22px;
		flex: 1;
		border: 0;
		border-radius: 999px;
		background: #f3f3f3;
		color: #101010;
		font: inherit;
		font-size: 11px;
		font-weight: 400;
		letter-spacing: 0.01em;
		line-height: 1;
	}

	.swap-percent span {
		display: block;
		line-height: 1;
		transform: translateY(3px);
	}

	.swap-percent::after {
		content: '';
		position: absolute;
		left: 50%;
		top: 50%;
		width: 44px;
		height: 44px;
		transform: translate(-50%, -50%);
	}

	.swap-percent[aria-pressed='true'] {
		background: #2a2a2a;
		color: #f3f3f3;
	}

	.swap-keys {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 7px;
		width: 100%;
		flex: none;
		padding: 4px 16px 16px;
	}

	.swap-key {
		position: relative;
		display: flex;
		height: 27px;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		border: 0;
		border-radius: 5px;
		background: #f3f3f3;
		color: #101010;
		font: inherit;
		font-size: 19px;
		letter-spacing: 0.01em;
		line-height: 1;
	}

	.swap-key-label {
		display: block;
		line-height: 1;
		transform: translateY(4px);
	}

	/* Hit area tiles the grid exactly (27px key + 7px gap = 34px pitch): a taller zone would
	   overlap the neighbouring row and the later key would steal taps on touch devices. */
	.swap-key::before {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		top: -3.5px;
		bottom: -3.5px;
	}

	.swap-key img {
		display: block;
		width: 26px;
		height: 20px;
	}

	@media (prefers-reduced-motion: reduce) {
		.swap-caret {
			animation: none;
		}
	}
</style>
