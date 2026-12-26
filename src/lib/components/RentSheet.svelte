<script lang="ts">
	import ArrowDownUp from 'lucide-svelte/icons/arrow-down-up';
	import ChevronDown from 'lucide-svelte/icons/chevron-down';
	import ChevronLeft from 'lucide-svelte/icons/chevron-left';
	import Calendar from 'lucide-svelte/icons/calendar';
	import CircleDollarSign from 'lucide-svelte/icons/circle-dollar-sign';
	import Clock from 'lucide-svelte/icons/clock';
	import FileText from 'lucide-svelte/icons/file-text';
	import Info from 'lucide-svelte/icons/info';
	import { onDestroy, untrack } from 'svelte';
	import { dialogFocus } from '#lib/focusTrap';
	import { formatAsset, formatAssetMinor, formatTransactionDate, round2 } from '#lib/format';
	import { major, minor, minorInput, parseMinor } from '#lib/money';
	import { rentAssetInfo, rentAssets, rentAvailableMinor, rentBalance, rentDebit, rentEuro, rentFromEuro, rentRate } from '#lib/rentFunding';
	import { bank } from '#lib/stores/bankStore';
	import type { PayDraft, RentAsset, RentDebit } from '#lib/types';

	let {
		onclose,
		draft,
		onback
	}: {
		onclose: () => void;
		draft: PayDraft;
		onback?: () => void;
	} = $props();

	const slideThreshold = 0.85;

	const percents = [0.1, 0.25, 0.5, 1];

	const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

	type Entry = { asset: RentAsset; side: 'eur' | 'token'; raw: string };
	type Step =
		| { kind: 'amount'; entry: Entry; error: string }
		| { kind: 'review'; entry: Entry; debit: RentDebit; paidAtMs: number; error: string }
		| { kind: 'complete'; debit: RentDebit };

	let step = $state<Step>(untrack(() => ({
		kind: 'amount', entry: { asset: draft.asset, side: 'token', raw: '0' }, error: ''
	})));
	let panel = $state<HTMLDivElement | null>(null);
	let menu = $state(false);
	let slideX = $state(0);
	let sliding = $state(false);
	let slideTrack = $state<HTMLDivElement | null>(null);
	let slideMax = $state(0);
	let slideOrigin = 0;
	let pointerStartX = 0;
	/** Screen px per local CSS px when an ancestor applies `transform: scale(...)`. */
	let slidePointerScale = 1;
	let activePointer: number | null = null;
	let resetFrame = 0;

	function elementScaleX(el: HTMLElement) {
		return el.clientWidth > 0 ? el.getBoundingClientRect().width / el.clientWidth : 1;
	}

	const debit = $derived(step.kind === 'amount' ? debitFor(step.entry) : step.debit);
	const token = $derived(rentAssetInfo[debit.asset]);
	const rate = $derived(rentRate(token.id));
	const balance = $derived(rentBalance($bank, token.id));
	const tokenAmount = $derived(major(debit.amountMinor));
	const euroAmount = $derived(rentEuro(debit));
	const done = $derived(step.kind === 'complete');
	const error = $derived(step.kind === 'amount' || step.kind === 'review' ? step.error : '');
	const paymentDate = $derived(
		step.kind === 'review' ? formatTransactionDate({ kind: 'instant', epochMs: step.paidAtMs }) : ''
	);
	/** Which currency the keypad is typing into. The other side is the live equivalent. */
	const side = $derived(step.kind === 'complete' ? 'token' : step.entry.side);
	/** EUR is both the funding asset and the quote, so there is no pair to reverse. */
	const paired = $derived(token.id !== 'EUR');
	const primaryId = $derived(side === 'eur' ? 'EUR' : token.id);
	const primaryInfo = $derived(rentAssetInfo[primaryId]);
	const primaryAmount = $derived(side === 'eur' ? major(euroAmount) : tokenAmount);
	const primaryBalance = $derived(rentBalance($bank, primaryId));
	const equivalentAmount = $derived(side === 'eur' ? tokenAmount : major(euroAmount));
	const equivalentId = $derived(side === 'eur' ? token.id : 'EUR');
	/** Header subtitle under "Paying to": masked account when there is one, otherwise the payee name. */
	const payeeLabel = $derived(
		draft.payee.digits ? `${draft.payee.mask} ${draft.payee.digits}` : draft.payee.name
	);
	const payeeIcon = $derived(
		draft.payee.icon === 'mail' ? '/icons/mail_icon.svg' : draft.payee.icon === 'any' ? '/icons/bank_icon.svg' : '/icons/balance_dollar.svg'
	);

	$effect(() => {
		panel?.focus();
	});

	function formatQuote(value: number) {
		if (Number.isInteger(round2(value))) return formatAsset(value);
		const body = new Intl.NumberFormat('de-DE', {
			minimumFractionDigits: 2,
			maximumFractionDigits: 4
		}).format(value);
		return `€ ${body}`;
	}

	function units(value: number) {
		const rounded = round2(value);
		const digits = Number.isInteger(rounded) ? 0 : 2;
		return new Intl.NumberFormat('de-DE', {
			minimumFractionDigits: digits,
			maximumFractionDigits: digits
		}).format(rounded);
	}

	function debitFor(entry: Entry): RentDebit {
		const typed = parseMinor(entry.raw) ?? minor(0);
		return entry.side === 'eur' ? rentFromEuro(entry.asset, typed) : rentDebit(entry.asset, typed);
	}

	function push(key: string) {
		if (step.kind !== 'amount') return;
		step.error = '';
		const { raw } = step.entry;
		const decimals = raw.split(',')[1];
		if (decimals && decimals.length >= 2) return;
		if (raw.replace(',', '').length >= 7) return;
		step.entry.raw = raw === '0' ? key : `${raw}${key}`;
	}

	function back() {
		if (step.kind !== 'amount') return;
		step.error = '';
		const next = step.entry.raw.slice(0, -1);
		step.entry.raw = next === '' || next === ',' ? '0' : next;
	}

	/** Reverse which currency is primary. The payment still debits `entry.asset`. */
	function swapSides() {
		if (step.kind !== 'amount' || step.entry.asset === 'EUR') return;
		const { entry } = step;
		const next = entry.side === 'eur' ? debit.amountMinor : euroAmount;
		entry.side = entry.side === 'eur' ? 'token' : 'eur';
		entry.raw = minorInput(next);
		menu = false;
	}

	function applyPercent(pct: number) {
		if (step.kind !== 'amount') return;
		step.error = '';
		const available = rentAvailableMinor($bank, step.entry.asset, pct * 100);
		step.entry.raw = step.entry.side === 'eur'
			? minorInput(rentEuro(rentDebit(step.entry.asset, available)))
			: minorInput(available);
		menu = false;
	}

	/** Keep the euro value when the funding asset changes, then rewrite `raw` in the active side. */
	function convertEntryToAsset(entry: Entry, id: RentAsset): Entry {
		const current = debitFor(entry);
		const euro = current.amountMinor > 0 ? rentEuro(current) : minor(0);
		if (id === 'EUR') {
			return { asset: id, side: 'token', raw: euro > 0 ? minorInput(euro) : '0' };
		}
		if (entry.side === 'eur') {
			return { asset: id, side: 'eur', raw: euro > 0 ? entry.raw : '0' };
		}
		if (euro <= 0) return { asset: id, side: 'token', raw: '0' };
		return { asset: id, side: 'token', raw: minorInput(rentFromEuro(id, euro).amountMinor) };
	}

	function fundingError(next: RentDebit): string {
		if (next.amountMinor > rentAvailableMinor($bank, next.asset)) {
			return `Insufficient ${next.asset} balance`;
		}
		return '';
	}

	function pickToken(id: RentAsset) {
		if (step.kind !== 'amount' && step.kind !== 'review') return;
		const changed = id !== step.entry.asset;
		if (changed) step.entry = convertEntryToAsset(step.entry, id);
		menu = false;
		step.error = '';
		if (step.kind === 'review' && changed) {
			step.debit = debitFor(step.entry);
			step.error = fundingError(step.debit);
		}
	}

	function openReview() {
		if (step.kind !== 'amount') return;
		if (euroAmount <= 0) {
			step.error = 'Enter an amount';
			return;
		}
		if (euroAmount > 100_000_000) {
			step.error = 'Maximum is 1.000.000 €';
			return;
		}
		const nextDebit = debitFor(step.entry);
		const shortfall = fundingError(nextDebit);
		if (shortfall) {
			step.error = shortfall;
			return;
		}
		endDrag();
		stopSlideReset();
		slideX = 0;
		menu = false;
		step = { kind: 'review', entry: step.entry, debit: nextDebit, paidAtMs: Date.now(), error: '' };
	}

	function returnToAmount() {
		if (step.kind !== 'review') return;
		endDrag();
		step = { kind: 'amount', entry: step.entry, error: '' };
	}

	function pay() {
		if (step.kind !== 'review') return;
		const { debit } = step;
		const paidAtMs = Date.now();
		step.paidAtMs = paidAtMs;
		const result = bank.confirm({
			kind: 'rent', payment: { debit, payee: draft.payee }
		}, paidAtMs);
		if (!result.ok) {
			step.error = result.error;
			slideX = 0;
			return;
		}
		step = { kind: 'complete', debit };
	}

	function ease(t: number) {
		const x1 = 0.22;
		const y1 = 0.8;
		const x2 = 0.32;
		const y2 = 1;
		const sample = (u: number, a1: number, a2: number) => {
			const a = 1 - 3 * a2 + 3 * a1;
			const b = 3 * a2 - 6 * a1;
			return ((a * u + b) * u + 3 * a1) * u;
		};
		const slope = (u: number, a1: number, a2: number) => {
			const a = 1 - 3 * a2 + 3 * a1;
			const b = 3 * a2 - 6 * a1;
			return 3 * a * u * u + 2 * b * u + 3 * a1;
		};
		let u = t;
		for (let i = 0; i < 5; i += 1) {
			const s = slope(u, x1, x2);
			if (Math.abs(s) < 1e-4) break;
			u = Math.min(1, Math.max(0, u - (sample(u, x1, x2) - t) / s));
		}
		return sample(u, y1, y2);
	}

	function releaseSlide() {
		cancelAnimationFrame(resetFrame);
		const from = slideX;
		const started = performance.now();
		const frame = (now: number) => {
			resetFrame = 0;
			if (sliding) return;
			const t = Math.min(1, (now - started) / 240);
			slideX = from * (1 - ease(t));
			if (t < 1) resetFrame = requestAnimationFrame(frame);
		};
		resetFrame = requestAnimationFrame(frame);
	}

	function stopSlideReset() {
		if (!resetFrame) return;
		cancelAnimationFrame(resetFrame);
		resetFrame = 0;
		slideX = 0;
	}

	function slideDown(event: PointerEvent) {
		if (!slideTrack || step.kind !== 'review' || activePointer !== null || event.button !== 0) return;
		slideMax = Math.max(0, slideTrack.clientWidth - 36 - 8);
		if (slideMax <= 0) return;
		stopSlideReset();
		activePointer = event.pointerId;
		sliding = true;
		pointerStartX = event.clientX;
		slideOrigin = slideX;
		slidePointerScale = elementScaleX(slideTrack);
		try {
			slideTrack.setPointerCapture(event.pointerId);
		} catch {
			/* Drag still follows the move events. */
		}
	}

	function slideMove(event: PointerEvent) {
		if (event.pointerId !== activePointer) return;
		slideX = Math.max(0, Math.min(slideMax, slideOrigin + (event.clientX - pointerStartX) / slidePointerScale));
	}

	function endDrag() {
		const pointer = activePointer;
		activePointer = null; // Ignore lost capture from our own release.
		sliding = false;
		if (pointer !== null && slideTrack?.hasPointerCapture(pointer)) slideTrack.releasePointerCapture(pointer);
	}

	function cancelSlide(event: PointerEvent) {
		if (event.pointerId !== activePointer) return;
		endDrag();
		releaseSlide();
	}

	function slideUp(event: PointerEvent) {
		if (event.pointerId !== activePointer) return;
		endDrag();
		if (slideMax > 0 && slideX >= slideMax * slideThreshold) {
			slideX = slideMax;
			pay();
			return;
		}
		releaseSlide();
	}

	onDestroy(() => {
		if (resetFrame) cancelAnimationFrame(resetFrame);
	});

	function dismiss() {
		if (onback) onback();
		else onclose();
	}

	function onkeydown(event: KeyboardEvent) {
		if (step.kind === 'complete') {
			if (event.key === 'Escape') onclose();
			return;
		}
		const target = event.target as HTMLElement | null;
		if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
		if (step.kind === 'review') {
			if (event.key === 'Escape') returnToAmount();
			return;
		}
		if (event.key >= '0' && event.key <= '9') push(event.key);
		else if (event.key === 'Backspace') back();
		else if (event.key === 'Enter') openReview();
		else if (event.key === 'Escape') {
			if (menu) menu = false;
			else dismiss();
		} else return;
		event.preventDefault();
	}
</script>

<svelte:window onkeydown={onkeydown} />

<div
	bind:this={panel}
	use:dialogFocus
	class="pay absolute inset-x-0 top-0 bottom-[calc(78px+env(safe-area-inset-bottom))] z-30 flex flex-col overflow-hidden pt-[env(safe-area-inset-top)] text-[#F3F3F3] outline-none md:bottom-[78px] md:top-[47px] md:pt-0 bg-[#101010]"
	role="dialog"
	aria-modal="true"
	aria-label="Pay amount"
	tabindex="-1"
>
	{#if done}
		<div class="pay-done">
			<img
				class="pay-done-logo"
				src="/icons/Full_Logo.svg"
				alt="NeoBank"
				width="87"
				height="24"
				draggable="false"
			/>
			<div class="pay-done-body">
				<svg class="pay-done-mark" viewBox="0 0 120 120" aria-hidden="true">
					<circle cx="60" cy="60" r="52" />
					<path d="M36 62.5 53.5 80 86 44" />
				</svg>
				<p class="pay-done-euro num">{formatAssetMinor(euroAmount)}</p>
				<p class="pay-done-token num">{units(tokenAmount)} {token.id}</p>
				<p class="pay-done-badge">
					<svg viewBox="0 0 16 16" aria-hidden="true">
						<circle cx="8" cy="8" r="8" />
						<path d="M4.6 8.2 6.8 10.4 11.4 5.6" />
					</svg>
					<span>Rent Paid</span>
				</p>
				<p class="pay-done-note">Your transfer has been successfully completed</p>
			</div>
			<button type="button" class="pay-done-go press" onclick={onclose}>Done</button>
		</div>
	{:else}
		<header class="pay-top shrink-0">
			<button
				type="button"
				class="pay-back press"
				aria-label="Back"
				onclick={step.kind === 'amount' ? dismiss : returnToAmount}
			>
				<ChevronLeft size={22} strokeWidth={1.75} />
			</button>
			<h1 class="pay-title">
				<span>Paying to</span>
				<span class="pay-title-sub">
					<img src={payeeIcon} alt="" width="14" height="14" draggable="false" />
					<span class="pay-title-text">{payeeLabel}</span>
				</span>
			</h1>
			<span aria-hidden="true"></span>
		</header>

		{#if step.kind === 'review'}
			<div class="pay-review">
				<div class="pay-token-wrap">
					<button
						type="button"
						class="pay-token press pay-token-review"
						aria-haspopup="listbox"
						aria-expanded={menu}
						onclick={() => (menu = !menu)}
					>
						<img src={token.src} alt="" width="22" height="22" class="pay-token-icon" draggable="false" />
						<span class="pay-token-label">{token.label}</span>
						<span class="pay-chevron" class:is-open={menu}>
							<ChevronDown size={16} strokeWidth={2} />
						</span>
					</button>
					{#if menu}
						<div class="pay-menu" role="listbox" aria-label="Payment token">
							{#each rentAssets as item (item.id)}
								<button
									type="button"
									class="pay-option press"
									role="option"
									aria-selected={item.id === token.id}
									onclick={() => pickToken(item.id)}
								>
									<img src={item.src} alt="" width="20" height="20" draggable="false" />
									<span>{item.label}</span>
								</button>
							{/each}
						</div>
					{/if}
				</div>

				<div class="pay-review-upper">
				<p class="pay-review-token num">{units(tokenAmount)} {token.id}</p>
				<img
					class="pay-review-arrow"
					src="/icons/large_arrow.svg"
					alt=""
					width="14"
					height="23"
					draggable="false"
				/>
				<p class="pay-review-euro num">{formatAssetMinor(euroAmount)}</p>
				</div>

				<section class="pay-summary" aria-label="Payment summary">
					<div class="pay-summary-body">
					<div class="pay-sum-row">
						<span class="pay-sum-label">
							<FileText size={14} strokeWidth={1.75} />
							Final Quote
							<Info size={14} strokeWidth={1.75} />
						</span>
						<span class="pay-sum-value is-quote">1 {token.id} = {formatQuote(rate)}</span>
					</div>
					<div class="pay-sum-row">
						<span class="pay-sum-label">
							<CircleDollarSign size={14} strokeWidth={1.75} />
							Network Fees
						</span>
						<span class="pay-sum-value">Free</span>
					</div>
					<div class="pay-sum-row">
						<span class="pay-sum-label">
							<Clock size={14} strokeWidth={1.75} />
							Est Time
						</span>
						<span class="pay-sum-value">5 Minutes</span>
					</div>
					<div class="pay-sum-row">
						<span class="pay-sum-label">
							<Calendar size={14} strokeWidth={1.75} />
							Date
						</span>
						<span class="pay-sum-value">{paymentDate}</span>
					</div>
					</div>
				</section>

				<div class="pay-slide-wrap">
					{#if error}
						<p class="pay-error" role="alert">{error}</p>
					{/if}
					<div
						class="pay-slide"
						class:is-dragging={sliding}
						bind:this={slideTrack}
						role="slider"
						tabindex="0"
						aria-valuemin="0"
						aria-valuemax="100"
						aria-valuenow={slideMax === 0 ? 0 : Math.round((slideX / slideMax) * 100)}
						aria-label="Slide to continue"
						onpointerdown={slideDown}
						onpointermove={slideMove}
						onpointerup={slideUp}
						onpointercancel={cancelSlide}
						onlostpointercapture={cancelSlide}
						onkeydown={(event) => {
							if (!slideTrack || step.kind !== 'review' || activePointer !== null) return;
							slideMax = Math.max(0, slideTrack.clientWidth - 36 - 8);
							if (slideMax <= 0) return;
							if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') stopSlideReset();
							if (event.key === 'ArrowRight') {
								slideX = Math.min(slideMax, slideX + slideMax * 0.25);
								if (slideX >= slideMax * slideThreshold) {
									slideX = slideMax;
									pay();
								}
								event.preventDefault();
							} else if (event.key === 'ArrowLeft') {
								slideX = Math.max(0, slideX - slideMax * 0.25);
								event.preventDefault();
							}
						}}
					>
						<span class="pay-slide-label" style:opacity={slideMax === 0 ? 1 : 1 - slideX / Math.max(slideMax, 1)}>
							Slide to continue
						</span>
						<span
							class="pay-slide-handle"
							class:is-ready={sliding && slideMax > 0 && slideX >= slideMax * slideThreshold}
							style:transform="translateX({slideX}px)"
						>
							<img src="/icons/slide_icon.svg" alt="" width="11" height="11" draggable="false" />
						</span>
					</div>
				</div>
			</div>
		{:else}
		<div class="pay-main">
			<div class="pay-stage" class:has-flip={paired}>
				<div class="pay-card">
					<p class="pay-figure">
						<span class="num">{units(primaryAmount)}</span><span class="pay-caret" aria-hidden="true"></span>
					</p>
					{#if side === 'eur' && paired}
						<span class="pay-pill is-static">
							<img src={primaryInfo.src} alt="" width="22" height="22" draggable="false" />
							<span>EUR</span>
						</span>
					{:else}
						<div class="pay-pick">
							<button
								type="button"
								class="pay-pill press"
								aria-haspopup="listbox"
								aria-expanded={menu}
								onclick={() => (menu = !menu)}
							>
								<img src={primaryInfo.src} alt="" width="22" height="22" draggable="false" />
								<span>{primaryId}</span>
								<span class="pay-chevron" class:is-open={menu}>
									<ChevronDown size={14} strokeWidth={1.75} />
								</span>
							</button>
							{#if menu}
								<div class="pay-menu pay-menu-end" role="listbox" aria-label="Payment token">
									{#each rentAssets as item (item.id)}
										<button
											type="button"
											class="pay-option press"
											role="option"
											aria-selected={item.id === token.id}
											onclick={() => pickToken(item.id)}
										>
											<img src={item.src} alt="" width="20" height="20" draggable="false" />
											<span>{item.label}</span>
										</button>
									{/each}
								</div>
							{/if}
						</div>
					{/if}
				</div>
				{#if paired}
					<button type="button" class="pay-flip" aria-label="Reverse conversion" onclick={swapSides}>
						<ArrowDownUp size={16} strokeWidth={1.75} />
					</button>
				{/if}
			</div>

			{#if paired}
				<p class="pay-equivalent">
					<span aria-hidden="true">≈</span>
					<span class="num">{units(equivalentAmount)}</span>
					<span>{equivalentId}</span>
				</p>
			{/if}

			<p class="pay-balance">
				<span class="pay-balance-text">
					<span>Balance</span>
					<span class="num">{units(primaryBalance)} {primaryId}</span>
				</span>
			</p>
			{#if error}
				<p class="pay-error" role="alert">{error}</p>
			{/if}

			<div class="pay-spacer"></div>

			<button type="button" class="pay-continue press" onclick={openReview}>Continue</button>

			<div class="pay-percents">
				{#each percents as pct (pct)}
					<button
						type="button"
						class="pay-percent press"
						aria-pressed={Math.abs(tokenAmount - balance * pct) < 0.02}
						onclick={() => applyPercent(pct)}
					>
						<span class="pay-percent-label">{pct * 100}%</span>
					</button>
				{/each}
			</div>
		</div>

		<div class="keypad">
			{#each keys as key (key)}
				<button type="button" class="keypad-key key-face" onclick={() => push(key)}>
					<span class="keypad-key-label">{key}</span>
				</button>
			{/each}
			<span aria-hidden="true"></span>
			<button type="button" class="keypad-key key-face" onclick={() => push('0')}>
				<span class="keypad-key-label">0</span>
			</button>
			<button type="button" class="keypad-key key-face" aria-label="Delete" onclick={back}>
				<img src="/icons/borrar_icon.svg" alt="" width="26" height="20" draggable="false" />
			</button>
		</div>
		{/if}
	{/if}
</div>

<style>
	.pay {
		font-family: 'Founders Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif;
		font-weight: 400;
		font-synthesis: none;
		/* Amount-step tokens follow the original Swap screen. Review still uses the outlined pills. */
		--pay-surface: #101010;
		--pay-outline: #7b7b7b;
		--pay-ink: #c8c8c8;
		--pay-line: rgba(49, 49, 49, 0.28);
	}

	.pay-done {
		display: flex;
		min-height: 0;
		flex: 1;
		flex-direction: column;
		align-items: center;
		padding: 14px 24px 18px;
	}

	.pay-done-logo {
		display: block;
		height: 20px;
		width: auto;
		flex: none;
	}

	.pay-done-body {
		display: flex;
		width: 100%;
		min-height: 0;
		flex: 1;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		padding-bottom: 28px;
	}

	.pay-done-mark {
		display: block;
		width: 112px;
		height: 112px;
		flex: none;
		fill: none;
		stroke: #f3f3f3;
		stroke-width: 6;
		stroke-linecap: round;
		stroke-linejoin: round;
		transform-origin: center;
		animation: pay-done-pop 680ms cubic-bezier(0.22, 0.8, 0.32, 1);
	}

	.pay-done-mark circle {
		stroke-dasharray: 327;
		stroke-dashoffset: 327;
		animation: pay-done-draw 680ms cubic-bezier(0.22, 0.8, 0.32, 1) forwards;
	}

	.pay-done-mark path {
		stroke-dasharray: 74;
		stroke-dashoffset: 74;
		animation: pay-done-draw 420ms cubic-bezier(0.22, 0.8, 0.32, 1) 320ms forwards;
	}

	@keyframes pay-done-pop {
		from {
			transform: scale(0.94);
		}
	}

	@keyframes pay-done-draw {
		to {
			stroke-dashoffset: 0;
		}
	}

	.pay-done-euro {
		margin: 28px 0 0;
		color: #f3f3f3;
		font-size: 36px;
		font-weight: 400;
		letter-spacing: -0.03em;
		line-height: 1;
	}

	.pay-done-token {
		margin: 8px 0 0;
		color: #c8c8c8;
		font-size: 16px;
		font-weight: 400;
		letter-spacing: -0.03em;
		line-height: 1;
	}

	.pay-done-badge {
		display: inline-flex;
		height: 32px;
		align-items: center;
		gap: 8px;
		margin: 28px 0 0;
		border-radius: 999px;
		background: #ffffff;
		padding: 0 14px 0 8px;
		color: #05ad61;
		font-size: 15px;
		font-weight: 500;
		letter-spacing: 0.01em;
	}

	.pay-done-badge span {
		display: block;
		transform: translateY(3.5px);
	}

	.pay-done-badge svg {
		display: block;
		width: 18px;
		height: 18px;
		flex: none;
		fill: #05ad61;
		stroke: #ffffff;
		stroke-width: 1.6;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.pay-done-badge svg circle {
		stroke: none;
	}

	.pay-done-badge svg path {
		fill: none;
	}

	.pay-done-note {
		margin: 12px 0 0;
		color: #a1a1aa;
		font-size: 13px;
		font-weight: 400;
		letter-spacing: 0.01em;
		text-align: center;
	}

	.pay-done-go {
		width: 100%;
		height: 48px;
		flex: none;
		border: 0;
		border-radius: 999px;
		background: #f3f3f3;
		color: #101010;
		font: inherit;
		font-size: 16px;
		font-weight: 500;
		letter-spacing: 0.01em;
	}

	@media (prefers-reduced-motion: reduce) {
		.pay-done-mark,
		.pay-done-mark circle,
		.pay-done-mark path {
			animation: none;
			stroke-dashoffset: 0;
		}
	}

	/* Header: same grid as the Swap screen (back · title · control). */
	.pay-top {
		display: grid;
		grid-template-columns: 96px minmax(0, 1fr) 96px;
		align-items: center;
		padding: 4px 8px 0;
	}

	.pay-back {
		display: grid;
		width: 44px;
		height: 44px;
		place-items: center;
		border: 0;
		background: transparent;
		padding: 0;
		color: #f3f3f3;
	}

	.pay-title {
		display: flex;
		min-width: 0;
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

	.pay-title-sub {
		display: flex;
		max-width: 100%;
		align-items: center;
		gap: 5px;
		color: #c8c8c8;
		font-size: 12px;
		font-weight: 400;
	}

	.pay-title-sub img {
		display: block;
		width: 14px;
		height: 14px;
		flex: none;
	}

	.pay-title-text {
		display: block;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		transform: translateY(1px);
	}

	.pay-main {
		display: flex;
		min-height: 0;
		flex: 1;
		flex-direction: column;
		padding: 22px 16px 0;
	}

	.pay-stage {
		position: relative;
	}

	.pay-stage.has-flip {
		padding-bottom: 16px;
	}

	.pay-card {
		display: flex;
		min-height: 76px;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		border: 1px solid var(--pay-line);
		border-radius: 10px;
		background: #101010;
		padding: 14px 12px 14px 18px;
	}

	.pay-figure {
		display: flex;
		min-width: 0;
		align-items: center;
		margin: 0;
		color: #f3f3f3;
		font-size: 37px;
		font-weight: 400;
		letter-spacing: -0.03em;
		line-height: 1;
		white-space: nowrap;
	}

	.pay-caret {
		width: 1.5px;
		height: 0.82em;
		flex: none;
		margin-left: 3px;
		background: #f3f3f3;
		animation: pay-caret 1.05s steps(1) infinite;
	}

	@keyframes pay-caret {
		50% {
			opacity: 0;
		}
	}

	.pay-pick {
		position: relative;
		flex: none;
	}

	.pay-pill {
		display: inline-flex;
		height: 36px;
		align-items: center;
		gap: 6px;
		border: 1px solid var(--pay-line);
		border-radius: 999px;
		background: #101010;
		padding: 0 10px 0 6px;
		color: #f3f3f3;
		font: inherit;
		font-size: 14px;
		font-weight: 500;
		letter-spacing: 0.01em;
	}

	.pay-pill.is-static {
		padding-right: 12px;
	}

	.pay-pill > span:not(.pay-chevron) {
		display: block;
		transform: translateY(2px);
	}

	.pay-pill :global(svg) {
		color: #c8c8c8;
	}

	.pay-pill img {
		display: block;
		width: 22px;
		height: 22px;
		flex: none;
	}

	.pay-flip {
		position: absolute;
		left: 50%;
		bottom: 16px;
		z-index: 1;
		display: grid;
		width: 32px;
		height: 32px;
		place-items: center;
		transform: translate(-50%, 50%);
		border: 1px solid var(--pay-line);
		border-radius: 999px;
		background: #101010;
		padding: 0;
		color: #f3f3f3;
	}

	.pay-flip::before {
		content: '';
		position: absolute;
		width: 44px;
		height: 44px;
	}

	.pay-equivalent {
		display: flex;
		align-items: baseline;
		justify-content: center;
		gap: 6px;
		margin: 10px 0 0;
		color: #c8c8c8;
		font-size: 14px;
		letter-spacing: 0.01em;
		line-height: 1;
	}

	.pay-equivalent .num {
		color: #f3f3f3;
		letter-spacing: -0.03em;
	}

	.pay-spacer {
		flex: 1 1 auto;
		min-height: 12px;
	}

	.pay-token-wrap {
		position: relative;
	}

	.pay-token {
		position: relative;
		display: inline-flex;
		height: 35px;
		align-items: center;
		gap: 8px;
		border: 0;
		border-radius: 999px;
		background: var(--pay-surface);
		box-shadow: inset 0 0 0 1px var(--pay-outline);
		padding: 0 8px;
		color: var(--pay-ink);
		font: inherit;
		font-size: 16px;
		letter-spacing: 0.01em;
	}

	.pay-token::before {
		content: '';
		position: absolute;
		left: 50%;
		top: 50%;
		width: max(100%, 44px);
		height: 44px;
		transform: translate(-50%, -50%);
	}

	.pay-token-icon {
		display: block;
		width: 22px;
		height: 22px;
		flex: none;
	}

	.pay-token-label {
		display: inline-flex;
		align-items: center;
		line-height: 1;
		transform: translateY(2.75px);
	}

	.pay-token-review {
		height: 30px; /* review step keeps its original pill height */
		font-size: 15px;
	}

	.pay-token-review .pay-token-label {
		font-size: 15px;
		font-weight: 500;
		transform: translateY(3px);
	}

	.pay-chevron {
		display: grid;
		flex: none;
		place-items: center;
		transition: transform 140ms ease;
	}

	.pay-chevron.is-open {
		transform: rotate(180deg);
	}

	.pay-menu {
		position: absolute;
		z-index: 2;
		top: calc(100% + 8px);
		left: 50%;
		width: max-content;
		min-width: 148px;
		overflow: hidden;
		transform: translateX(-50%);
		border-radius: 10px;
		border: 1px solid var(--pay-line);
		background: #101010;
	}

	.pay-option {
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

	.pay-option[aria-selected='true'],
	.pay-option:hover {
		background: #2a2a2a;
	}

	/* Token menu opened from a card pill: right-aligned under it, like the Swap menus. */
	.pay-menu-end {
		left: auto;
		right: 0;
		min-width: 132px;
		transform: none;
	}

	.pay-balance {
		display: inline-flex;
		height: 25.2px;
		align-items: center;
		align-self: center;
		flex: none;
		margin: 12px 0 0;
		border-radius: 999px;
		background: var(--pay-surface);
		box-shadow: inset 0 0 0 1px var(--pay-outline);
		padding: 0 12px;
		color: var(--pay-ink);
		font-family: 'Founders Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif;
		font-size: 12px;
		font-weight: 500;
		font-synthesis: none;
		letter-spacing: 0.01em;
		line-height: 1;
	}

	.pay-balance-text {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-family: inherit;
		line-height: 1;
		transform: translateY(3.25px);
	}

	.pay-balance .num {
		color: #f3f3f3;
		font-weight: 400;
	}

	.pay-continue {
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

	.pay-continue::before {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		top: 50%;
		height: 44px;
		transform: translateY(-50%);
	}

	.pay-error {
		margin: 10px 0 0;
		color: #fb7185;
		font-size: 12px;
		letter-spacing: 0.01em;
		text-align: center;
	}

	.pay-percents {
		display: flex;
		gap: 8px;
		margin-bottom: 8px;
	}

	.pay-percent {
		position: relative;
		height: 22px;
		flex: 1;
		border: 0;
		border-radius: 999px;
		background: #101010;
		box-shadow: inset 0 0 0 1px #7b7b7b;
		color: #c8c8c8;
		font: inherit;
		font-size: 11px;
		font-weight: 400;
		letter-spacing: 0.01em;
		line-height: 1;
	}

	.pay-percent-label {
		display: block;
		line-height: 1;
		transform: translateY(3px);
	}

	.pay-percent::after {
		content: '';
		position: absolute;
		left: 50%;
		top: 50%;
		width: 44px;
		height: 44px;
		transform: translate(-50%, -50%);
	}

	.pay-percent[aria-pressed='true'] {
		background: #1a1a1a;
		color: #f3f3f3;
		box-shadow: inset 0 0 0 1px #a9d4ff;
	}

	.pay-review {
		display: flex;
		min-height: 0;
		flex: 1;
		flex-direction: column;
		align-items: center;
		padding: 12px 16px 16px;
	}

	.pay-review-token,
	.pay-review-euro {
		margin: 0;
		color: #f3f3f3;
		font-size: 32px;
		font-weight: 400;
		letter-spacing: -0.03em;
		line-height: 1;
	}

	.pay-review-upper {
		display: flex;
		width: 100%;
		min-height: 0;
		flex: 1;
		flex-direction: column;
		align-items: center;
		justify-content: flex-start;
	}

	.pay-review-upper::before,
	.pay-review-upper::after {
		content: '';
		min-height: 0;
	}

	.pay-review-upper::before {
		flex: 1.25 1 0;
	}

	.pay-review-upper::after {
		flex: 1 1 0;
	}

	.pay-review-arrow {
		display: block;
		width: 14px;
		height: 23px;
		margin: 8px 0 19.5px;
	}

	.pay-summary {
		width: 100%;
		flex: none;
		overflow: hidden;
		border: 1px solid rgba(49, 49, 49, 0.28);
		border-radius: 10px;
		background: #101010;
	}

	.pay-summary-body {
		padding: 16px;
	}

	.pay-sum-row {
		display: flex;
		min-height: 28px;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.pay-sum-label {
		display: inline-flex;
		min-width: 0;
		align-items: center;
		gap: 6px;
		color: #f3f3f3;
		font-size: 14px;
		font-weight: 400;
		letter-spacing: 0.01em;
	}

	.pay-sum-label :global(svg) {
		flex: none;
	}

	.pay-sum-value {
		flex: none;
		color: #f3f3f3;
		font-size: 14px;
		font-weight: 400;
		letter-spacing: 0.01em;
	}

	.pay-sum-value.is-quote {
		color: #05ad61;
	}

	.pay-slide-wrap {
		width: 100%;
		flex: none;
		padding-top: 16px;
	}

	.pay-slide {
		position: relative;
		display: grid;
		height: 44px;
		align-items: center;
		border-radius: 999px;
		background: #f3f3f3;
		padding: 4px;
		touch-action: none;
		user-select: none;
	}

	.pay-slide-label {
		grid-area: 1 / 1;
		color: #101010;
		font-size: 15px;
		font-weight: 500;
		letter-spacing: 0.01em;
		text-align: center;
		pointer-events: none;
	}

	.pay-slide-handle {
		grid-area: 1 / 1;
		display: grid;
		width: 36px;
		height: 36px;
		justify-self: start;
		place-items: center;
		border-radius: 999px;
		background: #101010;
	}

	.pay-slide-handle.is-ready {
		box-shadow: inset 0 0 0 1px rgba(243, 243, 243, 0.5);
	}

	.pay-slide-handle img {
		display: block;
		width: 11px;
		height: 11px;
	}
</style>
