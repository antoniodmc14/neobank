<script lang="ts">
	import ChevronDown from 'lucide-svelte/icons/chevron-down';
	import CircleDollarSign from 'lucide-svelte/icons/circle-dollar-sign';
	import Clock from 'lucide-svelte/icons/clock';
	import FileText from 'lucide-svelte/icons/file-text';
	import Info from 'lucide-svelte/icons/info';
	import Repeat from 'lucide-svelte/icons/repeat';
	import { onDestroy, untrack } from 'svelte';
	import { formatAsset, formatAssetMinor, round2 } from '#lib/format';
	import { major, minor, minorInput, parseMinor } from '#lib/money';
	import { rentAssetInfo, rentAssets, rentAvailableMinor, rentBalance, rentDebit, rentEuro, rentFromEuro, rentRate } from '#lib/rentFunding';
	import { bank } from '#lib/stores/bankStore';
	import RentFrequencySheet from '#lib/components/RentFrequency.svelte';
	import type { PayDraft, RentAsset, RentDebit, RentSchedule } from '#lib/types';

	let {
		onclose,
		draft,
		onback
	}: {
		onclose: () => void;
		draft: PayDraft;
		onback?: () => void;
	} = $props();

	const quoteDuration = 20;
	const slideThreshold = 0.85;

	const percents = [0.1, 0.25, 0.5, 1];

	const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

	type Entry = { asset: RentAsset; side: 'eur' | 'token'; raw: string; repeat: boolean };
	type Step =
		| { kind: 'amount'; entry: Entry; error: string }
		| { kind: 'frequency'; entry: Entry }
		| { kind: 'review'; entry: Entry; debit: RentDebit; schedule: RentSchedule; expiresAt: number; error: string }
		| { kind: 'complete'; debit: RentDebit };

	let step = $state<Step>(untrack(() => ({
		kind: 'amount', entry: { asset: draft.asset, side: 'eur', raw: '0', repeat: false }, error: ''
	})));
	let panel = $state<HTMLDivElement | null>(null);
	let menu = $state(false);
	let quoteClock = $state(0);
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

	const debit = $derived(step.kind === 'amount' || step.kind === 'frequency' ? debitFor(step.entry) : step.debit);
	const token = $derived(rentAssetInfo[debit.asset]);
	const rate = $derived(rentRate(token.id));
	const balance = $derived(rentBalance($bank, token.id));
	const tokenAmount = $derived(major(debit.amountMinor));
	const euroAmount = $derived(rentEuro(debit));
	const done = $derived(step.kind === 'complete');
	const review = $derived(step.kind === 'review');
	const repeat = $derived(step.kind !== 'complete' && step.entry.repeat);
	const error = $derived(step.kind === 'amount' || step.kind === 'review' ? step.error : '');
	const seconds = $derived(step.kind === 'review' ? Math.max(0, Math.ceil((step.expiresAt - quoteClock) / 1000)) : 0);
	const paying = $derived(
		draft.payee.digits ? `Paying to ${draft.payee.mask} ${draft.payee.digits}` : `Paying to ${draft.payee.name}`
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

	function swapSides() {
		if (step.kind !== 'amount') return;
		const { entry } = step;
		const next = entry.side === 'eur' ? debit.amountMinor : euroAmount;
		entry.side = entry.side === 'eur' ? 'token' : 'eur';
		entry.raw = minorInput(next);
	}

	function applyPercent(pct: number) {
		if (step.kind !== 'amount') return;
		step.error = '';
		step.entry.side = 'token';
		step.entry.raw = minorInput(rentAvailableMinor($bank, step.entry.asset, pct * 100));
		menu = false;
	}

	function pickToken(id: RentAsset) {
		if (step.kind !== 'amount' && step.kind !== 'review') return;
		const changed = id !== step.entry.asset;
		step.entry.asset = id;
		menu = false;
		step.error = '';
		if (step.kind === 'review' && changed) refreshQuote();
	}

	function askFrequency() {
		if (step.kind !== 'amount') return;
		if (euroAmount <= 0) {
			step.error = 'Enter an amount';
			return;
		}
		if (euroAmount > 100_000_000) {
			step.error = 'Maximum is 1.000.000 €';
			return;
		}
		step = { kind: 'frequency', entry: step.entry };
	}

	function returnToAmount() {
		if (step.kind === 'review') endDrag();
		if (step.kind === 'frequency' || step.kind === 'review') step = { kind: 'amount', entry: step.entry, error: '' };
	}

	function setRepeat(value: boolean) {
		if (step.kind === 'amount' || step.kind === 'frequency') step.entry.repeat = value;
	}

	function ordinal(day: number) {
		const mod100 = day % 100;
		if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
		if (day % 10 === 1) return `${day}st`;
		if (day % 10 === 2) return `${day}nd`;
		if (day % 10 === 3) return `${day}rd`;
		return `${day}th`;
	}

	const repeatsLabel = $derived.by(() => {
		if (step.kind !== 'review' || !step.schedule.repeat) return 'Once';
		const schedule = step.schedule;
		if (schedule.frequency === 'monthly') return `${ordinal(schedule.day)} of every month`;
		return schedule.frequency === 'daily' ? 'Every day' : 'Every week';
	});

	function openQuote(entry: Entry, schedule: RentSchedule) {
		endDrag();
		stopSlideReset();
		slideX = 0;
		quoteClock = Date.now();
		step = { kind: 'review', entry, debit: debitFor(entry), schedule, expiresAt: quoteClock + quoteDuration * 1000, error: '' };
	}

	function refreshQuote() {
		if (step.kind === 'review') openQuote(step.entry, step.schedule);
	}

	function confirm(schedule: RentSchedule) {
		if (step.kind !== 'frequency') return;
		menu = false;
		openQuote(step.entry, schedule);
	}

	function pay() {
		if (step.kind !== 'review') return;
		const { debit, schedule, expiresAt } = step;
		const result = bank.confirm({
			kind: 'rent', payment: { debit, payee: draft.payee, schedule, expiresAt }
		});
		if (!result.ok) {
			step.error = result.error;
			quoteClock = Date.now();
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
		if (!slideTrack || step.kind !== 'review' || Date.now() >= step.expiresAt || activePointer !== null || event.button !== 0) return;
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

	$effect(() => {
		if (step.kind !== 'review') return;
		const deadline = step.expiresAt;
		const update = () => {
			quoteClock = Date.now();
			if (quoteClock >= deadline && activePointer !== null) {
				endDrag();
				releaseSlide();
			}
		};
		const timer = setInterval(update, 1000);
		return () => clearInterval(timer);
	});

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
		if (step.kind === 'frequency') {
			if (event.key === 'Escape') returnToAmount();
			else return;
			event.preventDefault();
			return;
		}
		if (event.key >= '0' && event.key <= '9') push(event.key);
		else if (event.key === 'Backspace') back();
		else if (event.key === 'Enter') askFrequency();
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
			<span aria-hidden="true"></span>
			<span class="pay-recipient">
				<img
					src={draft.payee.icon === 'mail' ? '/icons/mail_icon.svg' : draft.payee.icon === 'any' ? '/icons/bank_icon.svg' : '/icons/balance_dollar.svg'}
					alt=""
					width="16"
					height="16"
					class="pay-recipient-icon"
					class:pay-mark-dark={draft.payee.icon === 'bank'}
					draggable="false"
				/>
				<span class="pay-recipient-text">
					<span class="pay-recipient-label">{paying}</span>
				</span>
			</span>
			<button type="button" class="pay-close press" aria-label="Close" onclick={dismiss}>
				<img src="/icons/close_icon.svg" alt="" width="22" height="22" draggable="false" />
			</button>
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
					<div class="pay-summary-head">
						<span class="pay-summary-title">Summary Valid For</span>
						<span class="pay-summary-badge">
							<span class="pay-summary-badge-sizer" aria-hidden="true">00 Sec</span>
							<span class="pay-summary-badge-sizer" aria-hidden="true">Expired</span>
							<span>{seconds === 0 ? 'Expired' : `${seconds} Sec`}</span>
						</span>
					</div>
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
							<Repeat size={14} strokeWidth={1.75} />
							Repeats
						</span>
						<span class="pay-sum-value">{repeatsLabel}</span>
					</div>
					</div>
				</section>

				<div class="pay-slide-wrap">
					{#if error}
						<p class="pay-error" role="alert">{error}</p>
					{/if}
					{#if seconds === 0}
						<button type="button" class="pay-slide w-full" onclick={refreshQuote}>
							<span class="pay-slide-label">Refresh quote</span>
							<span class="pay-slide-handle">
								<img src="/icons/slide_icon.svg" alt="" width="11" height="11" draggable="false" />
							</span>
						</button>
					{:else}
					<div
						class="pay-slide"
						class:is-dragging={sliding}
						bind:this={slideTrack}
						role="slider"
						tabindex="0"
						aria-valuemin="0"
						aria-valuemax="100"
						aria-valuenow={slideMax === 0 ? 0 : Math.round((slideX / slideMax) * 100)}
						aria-label="Slide to pay"
						onpointerdown={slideDown}
						onpointermove={slideMove}
						onpointerup={slideUp}
						onpointercancel={cancelSlide}
						onlostpointercapture={cancelSlide}
						onkeydown={(event) => {
							if (!slideTrack || step.kind !== 'review' || activePointer !== null || Date.now() >= step.expiresAt) return;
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
							Slide to pay
						</span>
						<span
							class="pay-slide-handle"
							class:is-ready={sliding && slideMax > 0 && slideX >= slideMax * slideThreshold}
							style:transform="translateX({slideX}px)"
						>
							<img src="/icons/slide_icon.svg" alt="" width="11" height="11" draggable="false" />
						</span>
					</div>
					{/if}
				</div>
			</div>
		{:else}
		<div class="pay-body shrink-0">
			<div class="pay-token-wrap">
				<button
					type="button"
					class="pay-token press"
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

			<p class="pay-euro num">{formatAssetMinor(euroAmount)}</p>
			<button type="button" class="pay-swap press" aria-label="Swap amount" onclick={swapSides}>
				<img src="/icons/directional_arrows.svg" alt="" width="15" height="21" draggable="false" />
			</button>
			<p class="pay-token-amount num">{units(tokenAmount)} {token.id}</p>
			<p class="pay-balance">
				<span class="pay-balance-text">
					<span>Balance</span>
					<span class="num">{units(balance)} {token.id}</span>
				</span>
			</p>
		</div>

		<div class="pay-spacer"></div>

		<div class="pay-repeat shrink-0">
			<p class="pay-repeat-label">Repeat Payment</p>
			<button
				type="button"
				class="pay-switch press"
				role="switch"
				aria-checked={repeat}
				aria-label="Repeat Payment"
				onclick={() => setRepeat(!repeat)}
			>
				<span class="pay-switch-track" class:is-on={repeat}>
					<span class="pay-switch-thumb"></span>
				</span>
			</button>
		</div>

		<div class="pay-actions shrink-0">
			<div class="pay-continue-wrap">
				<button type="button" class="pay-continue press" onclick={askFrequency}>Continue</button>
			</div>
			{#if error}
				<p class="pay-error" role="alert">{error}</p>
			{/if}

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

			<div class="pay-keys">
			{#each keys as key (key)}
				<button type="button" class="pay-key key-face" onclick={() => push(key)}>
					<span class="pay-key-label">{key}</span>
				</button>
			{/each}
			<span aria-hidden="true"></span>
			<button type="button" class="pay-key key-face" onclick={() => push('0')}>
				<span class="pay-key-label">0</span>
			</button>
			<button type="button" class="pay-key key-face" aria-label="Delete" onclick={back}>
				<img src="/icons/borrar_icon.svg" alt="" width="26" height="20" draggable="false" />
			</button>
			</div>
		</div>
		{/if}
		{#if step.kind === 'frequency'}
			<RentFrequencySheet bind:repeat={() => repeat, setRepeat} oncontinue={confirm} ondismiss={returnToAmount} />
		{/if}
	{/if}
</div>

<style>
	.pay {
		font-family: 'Founders Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif;
		font-weight: 400;
		font-synthesis: none;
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

	.pay-top {
		display: grid;
		grid-template-columns: 44px minmax(0, 1fr) 44px;
		align-items: center;
		padding: 8px 8px 0;
	}

	.pay-recipient {
		display: inline-flex;
		width: fit-content;
		min-width: 0;
		max-width: 100%;
		height: 20.2px;
		align-items: center;
		justify-self: center;
		gap: 10px;
		border-radius: 999px;
		background: #f3f3f3;
		padding: 0 8px 0 6px;
		color: #101010;
	}

	.pay-recipient-text {
		display: block;
		min-width: 0;
		overflow: hidden;
		line-height: 1;
		transform: translateY(0.5px);
	}

	.pay-recipient-icon {
		display: block;
		width: 16px;
		height: 16px;
		flex-shrink: 0;
	}

	.pay-mark-dark {
		filter: brightness(0);
	}

	.pay-recipient-label {
		display: block;
		overflow: hidden;
		font-size: 13px;
		letter-spacing: 0.01em;
		line-height: 1.35;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.pay-close {
		display: grid;
		width: 44px;
		height: 44px;
		min-width: 44px;
		min-height: 44px;
		justify-self: end;
		place-items: center;
		border: 0;
		background: transparent;
		padding: 0;
	}

	.pay-body {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 12px 16px 0;
	}

	.pay-spacer {
		flex: 1;
		min-height: 8px;
	}

	.pay-actions {
		display: flex;
		width: 100%;
		flex-direction: column;
		align-items: center;
		margin-top: 8px;
	}

	.pay-token-wrap {
		position: relative;
	}

	.pay-token {
		position: relative;
		display: inline-flex;
		height: 30px;
		align-items: center;
		gap: 8px;
		border: 0;
		border-radius: 999px;
		background: #f3f3f3;
		padding: 0 8px;
		color: #101010;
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
		transform: translateY(0.5px);
	}

	.pay-token-review {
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
		border: 1px solid rgba(49, 49, 49, 0.28);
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

	.pay-euro {
		margin: 10px 0 0;
		color: #f3f3f3;
		font-size: 37px;
		letter-spacing: -0.03em;
		line-height: 1;
	}

	.pay-swap {
		position: relative;
		display: grid;
		width: 15px;
		height: 21px;
		margin: 4px 0 4px;
		place-items: center;
		border: 0;
		background: transparent;
		padding: 0;
	}

	.pay-swap::after {
		content: '';
		position: absolute;
		left: 50%;
		top: 50%;
		width: 44px;
		height: 44px;
		transform: translate(-50%, -50%);
	}

	.pay-swap img {
		display: block;
		width: 15px;
		height: 21px;
	}

	.pay-token-amount {
		margin: 8px 0 0;
		color: #f3f3f3;
		font-size: 16px;
		letter-spacing: -0.03em;
		line-height: 1.2;
	}

	.pay-balance {
		display: inline-flex;
		height: 20.2px;
		align-items: center;
		margin: 12px 0 0;
		border-radius: 999px;
		background: #f3f3f3;
		padding: 0 12px;
		color: #5c5c5c;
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
		transform: translateY(0.5px);
	}

	.pay-balance .num {
		color: #101010;
		font-weight: 400;
	}

	.pay-repeat {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		padding-left: 3px;
	}

	.pay-repeat-label {
		margin: 0;
		color: #f3f3f3;
		font-size: 14px;
		letter-spacing: 0.01em;
		line-height: 1;
	}

	.pay-switch {
		display: grid;
		width: 44px;
		height: 44px;
		min-width: 44px;
		min-height: 44px;
		flex: none;
		place-items: center;
		border: 0;
		background: transparent;
		padding: 0;
	}

	.pay-switch-track {
		position: relative;
		width: 38px;
		height: 19px;
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.18);
	}

	.pay-switch-track.is-on {
		background: #f3f3f3;
	}

	.pay-switch-thumb {
		position: absolute;
		top: 50%;
		left: 2px;
		width: 14px;
		height: 14px;
		border-radius: 999px;
		background: #f3f3f3;
		transform: translateY(-50%);
		transition: transform 160ms ease;
	}

	.pay-switch-track.is-on .pay-switch-thumb {
		background: #101010;
		transform: translate(20px, -50%);
	}

	.pay-continue-wrap {
		display: flex;
		width: 100%;
		justify-content: center;
		padding: 0 16px;
	}

	.pay-continue {
		position: relative;
		width: min(271px, 100%);
		height: 36px;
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
		margin: 8px 0 0;
		color: #fb7185;
		font-size: 12px;
		letter-spacing: 0.01em;
	}

	.pay-percents {
		display: flex;
		width: 100%;
		justify-content: center;
		gap: 12px;
		margin-top: 8px;
		margin-bottom: 8px;
	}

	.pay-percent {
		position: relative;
		width: 47px;
		height: 22px;
		flex: none;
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
		background: #2a2a2a;
		color: #f3f3f3;
	}

	.pay-keys {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 7px;
		width: 100%;
		padding: 4px 16px 16px;
	}

	.pay-key {
		--key-press-tint: #dfdfdf;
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

	.pay-key-label {
		display: block;
		line-height: 1;
		transform: translateY(4px);
	}

	/* Hit area tiles the grid exactly (27px key + 7px gap = 34px pitch): a taller zone would
	   overlap the neighbouring row and the later key would steal taps on touch devices. */
	.pay-key::before {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		top: -3.5px;
		bottom: -3.5px;
	}

	.pay-key img {
		display: block;
		width: 26px;
		height: 20px;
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

	.pay-summary-head {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		border-bottom: 1px solid #000000;
		padding: 16px 16px 14px;
		color: #c8c8c8;
		font-size: 13px;
		font-weight: 400;
		letter-spacing: 0.01em;
	}

	.pay-summary-title,
	.pay-summary-badge span {
		display: inline-block;
		transform: translateY(2.5px);
	}

	.pay-summary-badge span {
		grid-area: 1 / 1;
		white-space: nowrap;
	}

	.pay-summary-badge-sizer {
		visibility: hidden;
	}

	.pay-summary-body {
		padding: 10px 16px 16px;
	}

	.pay-summary-badge {
		display: inline-grid;
		height: 20px;
		place-items: center;
		border-radius: 999px;
		background: #2a2a2a;
		padding: 0 8px;
		color: #f3f3f3;
		font-size: 13px;
		font-variant-numeric: tabular-nums;
		font-weight: 500;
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
		color: #3ddc84;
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
