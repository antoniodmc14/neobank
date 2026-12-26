<script lang="ts">
	import Check from 'lucide-svelte/icons/check';
	import ChevronLeft from 'lucide-svelte/icons/chevron-left';
	import Copy from 'lucide-svelte/icons/copy';
	import { dialogFocus } from '#lib/focusTrap';
	import { formatAsset } from '#lib/format';
	import { rentAssets, rentBalance, rentRate } from '#lib/rentFunding';
	import { bank } from '#lib/stores/bankStore';
	import type { PayDraft, RentAsset, RentPayee } from '#lib/types';

	let { onchoose, onclose }: { onchoose: (draft: PayDraft) => void; onclose: () => void } = $props();
	let panel = $state<HTMLDivElement | null>(null);

	$effect(() => {
		panel?.focus();
	});

	type PayeeIcon = 'bank' | 'mail' | 'any';

	type Payee = {
		id: string;
		name: string;
		detail: string;
		value: string;
		icon: PayeeIcon;
	};

	const banks: Payee[] = [
		{
			id: 'rent-guy',
			name: 'Rent Guy',
			detail: '•••• 5538 | Modular Finance | UK',
			value: '•••• 5538 | Modular Finance | UK',
			icon: 'bank'
		},
		{
			id: 'garage',
			name: 'Personal Garage Guy',
			detail: '•••• 4877 | Barclays | UK',
			value: '•••• 4877 | Barclays | UK',
			icon: 'bank'
		}
	];

	const wallets: Payee[] = [
		{
			id: 'me',
			name: 'Me',
			detail: 'Fa6dhj884...ddg6683',
			value: 'Fa6dhj884k29ddg6683',
			icon: 'mail'
		},
		{
			id: 'maintenance',
			name: 'Maintenance boys',
			detail: '0x4477301...bT90g5ss',
			value: '0x4477301ab91bT90g5ss',
			icon: 'mail'
		},
		{
			id: 'brother',
			name: 'Brother',
			detail: '0x557ggdj0...Fg92oDvn',
			value: '0x557ggdj0aa1Fg92oDvn',
			icon: 'mail'
		}
	];

	const recent: Payee[] = [
		{
			id: 'recent-1',
			name: '0xbbjcoibv8...Fg92ffcvn',
			detail: '4 Previous transactions',
			value: '0xbbjcoibv8aa1Fg92ffcvn',
			icon: 'mail'
		}
	];

	const unitFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
	const assets = $derived(rentAssets.map((asset) => {
		const balance = rentBalance($bank, asset.id);
		return { ...asset, amount: `${unitFormat.format(balance)} ${asset.id}`, euros: balance * rentRate(asset.id) };
	}));

	let query = $state('');
	let copiedId = $state('');
	let lastCopied = $state('');
	type Selection =
		| { kind: 'lookup' }
		| { kind: 'recipient'; payee: RentPayee }
		| { kind: 'funded'; draft: PayDraft };
	let selection = $state<Selection>({ kind: 'lookup' });
	const selected = $derived(selection.kind === 'funded' ? selection.draft.payee : selection.kind === 'recipient' ? selection.payee : null);
	const tokenId = $derived(selection.kind === 'funded' ? selection.draft.asset : null);
	let timer: ReturnType<typeof setTimeout> | undefined;

	const saved = $derived([...banks, ...wallets, ...recent]);

	const needle = $derived(query.trim().toLowerCase());

	function matches(item: Payee) {
		if (!needle) return true;
		return [item.name, item.detail, item.value].some((part) => part.toLowerCase().includes(needle));
	}

	const shownBanks = $derived(banks.filter(matches));
	const shownWallets = $derived(wallets.filter(matches));
	const shownRecent = $derived(recent.filter(matches));
	const none = $derived(shownBanks.length + shownWallets.length + shownRecent.length === 0);

	async function writeClipboard(value: string) {
		try {
			await navigator.clipboard.writeText(value);
		} catch {
			const field = document.createElement('textarea');
			field.value = value;
			field.setAttribute('readonly', '');
			field.style.position = 'fixed';
			field.style.left = '-9999px';
			document.body.appendChild(field);
			field.select();
			document.execCommand('copy');
			field.remove();
		}
	}

	async function copy(item: Payee) {
		await writeClipboard(item.value);
		lastCopied = item.value;
		copiedId = item.id;
		clearTimeout(timer);
		timer = setTimeout(() => {
			if (copiedId === item.id) copiedId = '';
		}, 1400);
	}

	function identifier(detail: string, value: string) {
		const tagged = detail.match(/•+\s*(\d{4})/);
		if (tagged) return { mask: '••••', digits: tagged[1] };
		const tail = value.replace(/[^a-zA-Z0-9]/g, '').slice(-4);
		return tail ? { mask: '••••', digits: tail } : { mask: '', digits: '' };
	}

	function choose(item: Payee) {
		selection = { kind: 'recipient', payee: { id: item.id, name: item.name, icon: item.icon, destination: item.value, ...identifier(item.detail, item.value) } };
		query = '';
	}

	function savedMatch(text: string) {
		const needle = text.trim().toLowerCase();
		if (!needle) return undefined;
		return saved.find((item) =>
			[item.name, item.detail, item.value].some((part) => part.toLowerCase() === needle)
		);
	}

	function chooseText(text: string) {
		const found = saved.find((item) =>
			[item.name, item.detail, item.value].some((part) => part.toLowerCase() === text.toLowerCase())
		);
		if (found) {
			choose(found);
			return;
		}
		const icon: PayeeIcon = /•+\s*\d{4}/.test(text) ? 'bank' : 'mail';
		selection = { kind: 'recipient', payee: { id: 'pasted', name: text, icon, destination: text, ...identifier(text, text) } };
		query = '';
	}

	function clearRecipient() {
		selection = { kind: 'lookup' };
		query = '';
	}

	function continuePay() {
		if (selection.kind === 'funded') onchoose(selection.draft);
	}

	function selectFunding(asset: RentAsset) {
		if (selected) selection = { kind: 'funded', draft: { payee: selected, asset } };
	}

	async function paste() {
		let text = '';
		try {
			text = (await navigator.clipboard.readText()).trim();
		} catch {
			text = '';
		}
		choose(savedMatch(text || lastCopied) ?? banks[0]);
	}

	function submit() {
		const next = query.trim();
		if (next) chooseText(next);
	}
</script>

<div
	bind:this={panel}
	use:dialogFocus
	class="absolute inset-x-0 top-0 bottom-[calc(78px+env(safe-area-inset-bottom))] z-30 flex flex-col overflow-hidden bg-[#101010] pt-[env(safe-area-inset-top)] text-[#F3F3F3] outline-none md:bottom-[78px] md:top-[47px] md:pt-0"
	role="dialog"
	aria-modal="true"
	aria-label="Pay"
	tabindex="-1"
>
	<header class="payee-top">
		<button type="button" class="payee-back press" aria-label="Close" onclick={onclose}>
			<ChevronLeft size={22} strokeWidth={1.75} />
		</button>
		<div class="payee-brand">
			<img src="/icons/Full_Logo.svg" alt="NeoBank" width="72" height="20" class="block h-5 w-auto" draggable="false" />
			<span class="payee-brand-rule" aria-hidden="true"></span>
		</div>
		<span aria-hidden="true"></span>
	</header>

	<form
		class="payee-to shrink-0"
		class:payee-to-selected={selected !== null}
		onsubmit={(event) => { event.preventDefault(); submit(); }}
	>
		{#if selected}
			<div class="payee-to-main">
				<span class="payee-to-label">To:</span>
				<span class="payee-chip">
					{@render mark(selected.icon, true)}
					<span class="payee-chip-text">
						<span class="payee-chip-name">{selected.name}</span>
						{#if selected.digits}
							<span class="payee-chip-mask">{selected.mask} {selected.digits}</span>
						{/if}
					</span>
				</span>
			</div>
			<button type="button" class="payee-clear press" aria-label="Clear recipient" onclick={clearRecipient}>
				<img src="/icons/close_icon.svg" alt="" width="22" height="22" class="payee-close" draggable="false" />
			</button>
		{:else}
			<div class="payee-to-main">
				<label class="payee-to-label" for="rent-to">To:</label>
				<input
					id="rent-to"
					bind:value={query}
					type="text"
					placeholder="Paste address or search saved"
					autocomplete="off"
					enterkeyhint="go"
				/>
			</div>
			<button type="button" class="payee-paste press" onclick={paste}><span class="payee-paste__label">Paste</span></button>
		{/if}
	</form>

	<div class="min-h-0 flex-1 overflow-y-auto scroll-none px-4 pt-4 pb-4">
		{#if selected}
			<h2 class="payee-heading payee-assets-heading">Select tokens to pay with</h2>
			<section class="payee-card" aria-label="Payment assets">
				{#each assets as asset (asset.id)}
					<button
						type="button"
						class="payee-asset press"
						aria-pressed={tokenId === asset.id}
						onclick={() => selectFunding(asset.id)}
					>
						<img src={asset.src} alt="" width="24" height="24" class="payee-mark" draggable="false" />
						<span class="payee-asset-copy">
							<span class="payee-ticker">{asset.label}</span>
							<span class="payee-asset-amount">{asset.amount}</span>
						</span>
						<span class="payee-asset-euro num">{formatAsset(asset.euros)}</span>
						<span class="payee-radio" aria-hidden="true"></span>
					</button>
				{/each}
			</section>
		{:else}
		<button type="button" class="payee-card payee-any press" onclick={() => choose({ id: 'any', name: 'Any bank account', detail: '', value: '', icon: 'any' })}>
			<span class="payee-icon" aria-hidden="true">
				<img src="/icons/bank_icon.svg" alt="" width="24" height="24" class="payee-mark" draggable="false" />
			</span>
			<span class="payee-name">Pay to any bank account</span>
		</button>

		{#if shownBanks.length}
			<h2 class="payee-heading">Saved Bank Accounts</h2>
			<section class="payee-card" aria-label="Saved Bank Accounts">
				{#each shownBanks as item (item.id)}
					{@render row(item)}
				{/each}
			</section>
		{/if}

		{#if shownWallets.length}
			<h2 class="payee-heading">Saved Wallets</h2>
			<section class="payee-card" aria-label="Saved Wallets">
				{#each shownWallets as item (item.id)}
					{@render row(item)}
				{/each}
			</section>
		{/if}

		{#if shownRecent.length}
			<h2 class="payee-heading">Recent Wallets</h2>
			<section class="payee-card" aria-label="Recent Wallets">
				{#each shownRecent as item (item.id)}
					{@render row(item)}
				{/each}
			</section>
		{/if}

		{#if none}
			<p class="px-1 pt-6 text-center text-[13px] text-[#A1A1AA]">No saved matches</p>
		{/if}
		{/if}
	</div>
	{#if selected}
		<div class="payee-continue-wrap">
			<button type="button" class="payee-continue press" disabled={!tokenId} onclick={continuePay}>Continue</button>
		</div>
	{/if}
</div>

{#snippet row(item: Payee)}
	<div class="payee-row">
		<button type="button" class="payee-main press" onclick={() => choose(item)}>
			<span class="payee-icon" aria-hidden="true">
				{@render mark(item.icon)}
			</span>
			<span class="payee-text">
				<span class="payee-name">{item.name}</span>
				<span class="payee-detail">{item.detail}</span>
			</span>
		</button>
		<button
			type="button"
			class="payee-copy press"
			aria-label={copiedId === item.id ? `${item.name} copied` : `Copy ${item.name}`}
			onclick={() => copy(item)}
		>
			{#if copiedId === item.id}
				<Check size={16} strokeWidth={2.4} class="text-[#05AD61]" />
			{:else}
				<Copy size={15} strokeWidth={1.75} />
			{/if}
		</button>
	</div>
{/snippet}

{#snippet mark(icon: PayeeIcon, compact = false)}
	<img
		src={icon === 'bank' ? '/icons/balance_dollar.svg' : icon === 'any' ? '/icons/bank_icon.svg' : '/icons/mail_icon.svg'}
		alt=""
		width={compact ? 14 : 24}
		height={compact ? 14 : 24}
		class="payee-mark"
		class:payee-mark-sm={compact}
		class:payee-mark-dark={compact && icon === 'bank'}
		draggable="false"
	/>
{/snippet}

<style>
	.payee-top {
		display: grid;
		grid-template-columns: 44px minmax(0, 1fr) 44px;
		align-items: center;
		padding: 4px 8px 8px;
	}

	.payee-back {
		display: grid;
		width: 44px;
		height: 44px;
		place-items: center;
		border: 0;
		background: transparent;
		padding: 0;
		color: #f3f3f3;
	}

	.payee-brand {
		display: flex;
		flex-direction: column;
		align-items: center;
	}

	.payee-brand-rule {
		display: block;
		width: 28px;
		height: 1px;
		margin-top: 6px;
		background: rgba(243, 243, 243, 0.7);
	}

	.payee-to {
		display: flex;
		height: 35px;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		margin: 4px 16px 0;
		border: 0;
		border-radius: 24px;
		background: #f3f3f3;
		padding: 0 14px;
		color: #101010;
		font-family: 'Founders Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif;
		font-weight: 400;
		font-synthesis: none;
	}

	.payee-to-selected {
		padding-right: 7px;
	}

	.payee-to-selected .payee-to-label {
		display: inline-flex;
		align-items: center;
		line-height: 1;
		transform: translateY(0.5px);
	}

	.payee-to-main {
		display: flex;
		min-width: 0;
		flex: 1;
		align-items: center;
		gap: 8px;
	}

	.payee-to-label {
		flex: none;
		margin: 0;
		color: #101010;
		font-family: 'Founders Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif;
		font-size: 12px;
		font-weight: 400;
		font-style: normal;
		font-synthesis: none;
		letter-spacing: 0.01em;
		line-height: 1.3;
	}

	#rent-to {
		min-width: 0;
		height: 22px;
		flex: 1;
		border: 0;
		background: transparent;
		padding: 0;
		color: #101010;
		font-family: 'Founders Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif;
		font-size: 14px;
		font-weight: 400;
		font-style: normal;
		font-synthesis: none;
		letter-spacing: 0.01em;
		line-height: 22px;
		margin: 0;
		outline: none;
	}

	#rent-to::placeholder {
		color: #bbbbbb;
		font-family: 'Founders Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif;
		font-size: 11px;
		font-weight: 400;
		font-style: normal;
		font-synthesis: none;
		letter-spacing: 0.01em;
		opacity: 1;
	}

	.payee-paste {
		position: relative;
		display: flex;
		width: 47px;
		height: 22px;
		flex: none;
		align-items: center;
		justify-content: center;
		border: 0;
		border-radius: 999px;
		background: #101010;
		padding: 0;
		color: #f3f3f3;
	}

	.payee-paste__label {
		display: block;
		color: #f3f3f3;
		font-family: 'Founders Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif;
		font-size: 11px;
		font-weight: 400;
		font-style: normal;
		font-synthesis: none;
		letter-spacing: 0.01em;
		line-height: 1;
		margin: 0;
	}

	.payee-paste::after {
		content: '';
		position: absolute;
		left: 50%;
		top: 50%;
		width: 44px;
		height: 44px;
		transform: translate(-50%, -50%);
	}

	.payee-heading {
		margin: 22px 0 4px;
		color: #a1a1aa;
		font-size: 13px;
		font-weight: 400;
		font-synthesis: none;
		letter-spacing: 0.01em;
	}

	/* Sections are open lists divided by dotted lines, like Wallet and the card sheets. */
	.payee-card {
		border: 0;
		background: transparent;
	}

	.payee-any {
		display: flex;
		width: 100%;
		min-height: 56px;
		align-items: center;
		gap: 12px;
		border: 0;
		border-bottom: 1px dotted rgba(243, 243, 243, 0.22);
		padding: 10px 0;
		color: #f3f3f3;
		text-align: left;
	}

	.payee-row {
		display: flex;
		min-height: 56px;
		align-items: center;
		border-bottom: 1px dotted rgba(243, 243, 243, 0.22);
	}

	.payee-main {
		display: flex;
		min-width: 0;
		min-height: 55px;
		flex: 1;
		align-items: center;
		gap: 12px;
		border: 0;
		background: transparent;
		padding: 8px 0;
		color: #f3f3f3;
		text-align: left;
	}

	.payee-icon {
		display: grid;
		width: 24px;
		height: 24px;
		flex: none;
		place-items: center;
	}

	.payee-mark {
		display: block;
		width: 24px;
		height: 24px;
	}

	.payee-mark-sm {
		width: 14px;
		height: 14px;
		flex-shrink: 0;
	}

	.payee-mark-dark {
		filter: brightness(0);
	}

	.payee-chip {
		display: flex;
		width: fit-content;
		max-width: 100%;
		min-width: 0;
		flex: 0 1 auto;
		align-items: center;
		gap: 6px;
		border-radius: 999px;
		background: #bbbbbb;
		padding: 2px 25px 2px 3px;
	}

	.payee-chip-text {
		display: inline-flex;
		min-width: 0;
		align-items: center;
		gap: 6px;
		font-family: 'Founders Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif;
		line-height: 1;
		transform: translateY(0.5px);
	}

	.payee-chip-name,
	.payee-chip-mask {
		margin: 0;
		font-family: inherit;
		font-weight: 400;
		font-synthesis: none;
		letter-spacing: 0.01em;
		line-height: 1.35;
	}

	.payee-chip-name {
		min-width: 0;
		overflow: hidden;
		color: #101010;
		font-size: 11px;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.payee-chip-mask {
		flex: none;
		color: #5c5c5c;
		font-size: 12px;
	}

	.payee-clear {
		position: relative;
		display: flex;
		width: 22px;
		height: 22px;
		flex: none;
		align-items: center;
		justify-content: center;
		border: 0;
		background: transparent;
		padding: 0;
	}

	.payee-clear::after {
		content: '';
		position: absolute;
		left: 50%;
		top: 50%;
		width: 44px;
		height: 44px;
		transform: translate(-50%, -50%);
	}

	.payee-close {
		display: block;
		width: 22px;
		height: 22px;
	}

	.payee-continue-wrap {
		display: flex;
		flex: none;
		justify-content: center;
		padding: 16px 16px 22px;
	}

	.payee-continue {
		position: relative;
		width: min(271px, 100%);
		height: 42px;
		border: 0;
		border-radius: 999px;
		background: #f3f3f3;
		color: #101010;
		font-family: 'Founders Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif;
		font-size: 16px;
		font-weight: 400;
		font-synthesis: none;
		letter-spacing: 0.01em;
	}

	.payee-continue::before {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		top: 50%;
		height: 44px;
		transform: translateY(-50%);
	}

	.payee-continue:disabled {
		opacity: 0.4;
	}

	.payee-assets-heading {
		margin-top: 5px;
		margin-bottom: 11px;
		color: #f3f3f3;
		font-family: 'Founders Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif;
		font-size: 16px;
		font-weight: 400;
		font-synthesis: none;
		letter-spacing: 0.01em;
		text-align: center;
	}

	.payee-asset {
		display: flex;
		width: 100%;
		min-height: 56px;
		align-items: center;
		gap: 12px;
		border: 0;
		border-bottom: 1px dotted rgba(243, 243, 243, 0.22);
		background: transparent;
		padding: 10px 0;
		color: #f3f3f3;
		text-align: left;
	}

	/* Selection: a small radio on the right instead of a filled row. */
	.payee-radio {
		display: block;
		width: 16px;
		height: 16px;
		flex: none;
		border-radius: 999px;
		box-shadow: inset 0 0 0 1px #7b7b7b;
	}

	.payee-asset[aria-pressed='true'] .payee-radio {
		background: radial-gradient(circle, #a9d4ff 0 4px, transparent 4.5px);
		box-shadow: inset 0 0 0 1.5px #a9d4ff;
	}

	.payee-asset:focus-visible {
		outline: 0;
	}

	.payee-asset:focus-visible .payee-radio {
		box-shadow: inset 0 0 0 1.5px #a9d4ff, 0 0 0 2px rgba(169, 212, 255, 0.35);
	}

	.payee-asset-copy {
		min-width: 0;
		flex: 1;
	}

	.payee-asset-amount,
	.payee-asset-euro {
		font-family: 'Founders Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif;
		font-weight: 400;
		font-synthesis: none;
		letter-spacing: 0.01em;
	}

	.payee-asset-amount {
		display: block;
		margin-top: 2px;
		overflow: hidden;
		color: #a1a1aa;
		font-size: 12px;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.payee-asset-euro {
		flex: none;
		font-size: 13px;
		white-space: nowrap;
	}

	.payee-ticker {
		display: block;
		font-family: 'Founders Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif;
		font-size: 13px;
		font-weight: 500;
		font-synthesis: none;
		letter-spacing: 0.01em;
		line-height: 1.15;
	}

	.payee-text {
		min-width: 0;
		flex: 1;
	}

	.payee-name,
	.payee-detail {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.payee-name {
		font-family: 'Founders Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif;
		font-size: 13px;
		font-weight: 400;
		font-synthesis: none;
		letter-spacing: 0.01em;
		line-height: 1.15;
	}

	.payee-detail {
		margin-top: 3px;
		color: #a1a1aa;
		font-size: 12px;
		font-weight: 400;
		font-synthesis: none;
		letter-spacing: 0.01em;
		line-height: 1.2;
	}

	.payee-copy {
		display: grid;
		width: 44px;
		height: 44px;
		min-width: 44px;
		min-height: 44px;
		flex: none;
		place-items: center;
		border: 0;
		background: transparent;
		color: #a1a1aa;
	}
</style>
