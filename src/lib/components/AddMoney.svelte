<script lang="ts">
	import ChevronDown from 'lucide-svelte/icons/chevron-down';
	import ChevronLeft from 'lucide-svelte/icons/chevron-left';
	import CircleDollarSign from 'lucide-svelte/icons/circle-dollar-sign';
	import CircleHelp from 'lucide-svelte/icons/circle-help';
	import Clock from 'lucide-svelte/icons/clock';
	import Info from 'lucide-svelte/icons/info';
	import User from 'lucide-svelte/icons/user';
	import Landmark from 'lucide-svelte/icons/landmark';
	import Search from 'lucide-svelte/icons/search';
	import X from 'lucide-svelte/icons/x';
	import ArrowLeftRight from 'lucide-svelte/icons/arrow-left-right';
	import { onDestroy, untrack } from 'svelte';
	import BrandIcon from '#lib/components/BrandIcon.svelte';
	import { reveal } from '#lib/format';
	import { major, parseMinor, type Minor } from '#lib/money';
	import { virtualCard } from '#lib/card';
	import { bank } from '#lib/stores/bankStore';
	import type { AssetSymbol } from '#lib/types';

	type Flow = { kind: 'add' | 'withdraw' } | { kind: 'buy'; symbol: AssetSymbol };
	let { onclose, flow }: {
		onclose: () => void;
		flow: Flow;
	} = $props();
	const purpose = $derived(flow.kind);
	const asset = $derived(flow.kind === 'buy' ? flow.symbol : undefined);

	type Step =
		| { kind: 'currency' }
		| { kind: 'method'; currency: string }
		| { kind: 'amount'; currency: string; raw: string }
		| { kind: 'summary'; currency: string; raw: string; amountMinor: Minor; error: string }
		| { kind: 'complete'; currency: string; amountMinor: Minor };

	type Cash = {
		code: string;
		name: string;
		amount: number;
		digits: number;
		symbol: string;
	};

	const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
	const slideThreshold = 0.85;
	const symbolFor: Record<string, string> = {
		USD: '$',
		GBP: '£',
		EUR: '€',
		CAD: 'CA$',
		CHF: 'CHF',
		JPY: '¥'
	};
	const depositLimit = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 }).format(184700);

	let panel = $state<HTMLDivElement | null>(null);
	let query = $state('');
	let step = $state<Step>(untrack(() => flow.kind === 'buy'
		? { kind: 'amount', currency: 'EUR', raw: '0' }
		: { kind: 'currency' }));
	const place = $derived(step.kind);
	const picked = $derived(step.kind === 'currency' ? 'EUR' : step.currency);
	let slideX = $state(0);
	let sliding = $state(false);
	let slideMax = $state(0);
	let slideTrack = $state<HTMLDivElement | null>(null);
	const deposited = $derived(step.kind === 'complete');
	const error = $derived(step.kind === 'summary' ? step.error : '');
	let slideOrigin = 0;
	let pointerStartX = 0;
	/** Screen px per local CSS px when an ancestor applies `transform: scale(...)`. */
	let slidePointerScale = 1;
	let activePointer: number | null = null;
	let resetFrame = 0;

	function elementScaleX(el: HTMLElement) {
		return el.clientWidth > 0 ? el.getBoundingClientRect().width / el.clientWidth : 1;
	}

	const methods = [
		{
			id: 'easy',
			title: 'Easy bank transfer',
			body: 'Add funds easily and securely, straight from your bank account.',
			tags: ['0–3 business days', 'No fees', 'Up to €184.700 a day'],
			recommended: true
		},
		{
			id: 'manual',
			title: 'Manual bank transfer',
			body: 'Check the details to transfer from your bank account.',
			tags: ['0–5 business days', 'Fee: €0–€3', 'Up to €184.700 a day'],
			recommended: false
		},
		{
			id: 'paypal',
			title: 'PayPal',
			body: 'Send funds from your verified PayPal account.',
			tags: ['Almost instant', 'Fee: 2,40%', 'Up to €15.000 a week'],
			recommended: false
		},
		{
			id: 'apple',
			title: 'Apple Pay',
			body: 'Debit and credit cards are accepted.',
			tags: ['Almost instant', 'Fee: 0,25% + 3,75%', 'Up to €13.000 a week'],
			recommended: false
		}
	] as const;

	function choose(code: string) {
		if (flow.kind === 'add' && step.kind === 'currency') step = { kind: 'method', currency: code };
	}

	function openAmount() {
		if (step.kind === 'method') step = { kind: 'amount', currency: step.currency, raw: '0' };
	}

	function openSummary() {
		if (step.kind !== 'amount') return;
		const amountMinor = parseMinor(step.raw);
		if (amountMinor === null) return;
		endDrag();
		stopSlideReset();
		slideX = 0;
		step = { ...step, kind: 'summary', amountMinor, error: '' };
	}

	function back() {
		endDrag();
		switch (step.kind) {
			case 'summary':
				step = { kind: 'amount', currency: step.currency, raw: step.raw };
				break;
			case 'amount':
				if (flow.kind === 'add') step = { kind: 'method', currency: step.currency };
				else onclose();
				break;
			case 'method': step = { kind: 'currency' }; break;
			default: onclose();
		}
	}

	function push(key: string) {
		if (step.kind !== 'amount' || step.raw.replace(',', '').length >= 7) return;
		step.raw = step.raw === '0' ? key : `${step.raw}${key}`;
	}

	function erase() {
		if (step.kind === 'amount') step.raw = step.raw.slice(0, -1) || '0';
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

	function finishDeposit() {
		if (step.kind !== 'summary') return;
		const { amountMinor, currency } = step;
		if (flow.kind === 'buy') {
			const result = bank.confirm({ kind: 'buy', amountMinor, symbol: flow.symbol });
			if (!result.ok) {
				step.error = result.error;
				releaseSlide();
				return;
			}
		}
		step = { kind: 'complete', currency, amountMinor };
	}

	function slideDown(event: PointerEvent) {
		if (!slideTrack || step.kind !== 'summary' || activePointer !== null || event.button !== 0) return;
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
			finishDeposit();
			return;
		}
		releaseSlide();
	}

	onDestroy(() => {
		if (resetFrame) cancelAnimationFrame(resetFrame);
	});

	const symbol = $derived(symbolFor[picked] ?? picked);
	const amountMinor = $derived(step.kind === 'amount'
		? parseMinor(step.raw) : step.kind === 'summary' || step.kind === 'complete' ? step.amountMinor : null);
	const amount = $derived(amountMinor === null ? 0 : major(amountMinor));
	const amountLabel = $derived(
		new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 }).format(amount)
	);
	const summaryAmount = $derived(
		new Intl.NumberFormat('de-DE', {
			minimumFractionDigits: picked === 'JPY' ? 0 : 2,
			maximumFractionDigits: picked === 'JPY' ? 0 : 2
		}).format(amount)
	);

	const currencies = $derived<Cash[]>([
		{ code: 'USD', name: 'US Dollar', amount: major($bank.cash.USD), digits: 2, symbol: '$' },
		{ code: 'GBP', name: 'British Pound', amount: 0, digits: 2, symbol: '£' },
		{ code: 'EUR', name: 'Euro', amount: major($bank.cash.EUR), digits: 2, symbol: '€' },
		{ code: 'CAD', name: 'Canadian Dollar', amount: 0, digits: 2, symbol: 'CA$' },
		{ code: 'CHF', name: 'Swiss Franc', amount: 0, digits: 2, symbol: 'CHF ' },
		{ code: 'JPY', name: 'Japanese Yen', amount: 0, digits: 0, symbol: '¥' }
	]);

	const needle = $derived(query.trim().toLowerCase());
	const shown = $derived(
		currencies.filter((item) => !needle || `${item.name} ${item.code}`.toLowerCase().includes(needle))
	);

	function money(item: Cash) {
		const body = new Intl.NumberFormat('de-DE', {
			minimumFractionDigits: item.digits,
			maximumFractionDigits: item.digits
		}).format(item.amount);
		return `${item.symbol}${body}`;
	}

	$effect(() => {
		panel?.focus();
	});
</script>

{#snippet flag(code: string)}
	<svg class="add-flag" viewBox="0 0 24 24" aria-hidden="true">
		<defs>
			<clipPath id="flag-{code}"><circle cx="12" cy="12" r="12" /></clipPath>
		</defs>
		<g clip-path="url(#flag-{code})">
			{#if code === 'USD'}
				<rect width="24" height="24" fill="#B22234" />
				<g fill="#fff">
					<rect y="1.85" width="24" height="1.85" />
					<rect y="5.54" width="24" height="1.85" />
					<rect y="9.23" width="24" height="1.85" />
					<rect y="12.92" width="24" height="1.85" />
					<rect y="16.62" width="24" height="1.85" />
					<rect y="20.31" width="24" height="1.85" />
				</g>
				<rect width="11" height="11" fill="#3C3B6E" />
			{:else if code === 'GBP'}
				<rect width="24" height="24" fill="#012169" />
				<path d="M0 0 L24 24 M24 0 L0 24" stroke="#fff" stroke-width="4" />
				<path d="M0 0 L24 24 M24 0 L0 24" stroke="#C8102E" stroke-width="1.6" />
				<rect x="10" width="4" height="24" fill="#fff" />
				<rect y="10" width="24" height="4" fill="#fff" />
				<rect x="11" width="2" height="24" fill="#C8102E" />
				<rect y="11" width="24" height="2" fill="#C8102E" />
			{:else if code === 'EUR'}
				<rect width="24" height="24" fill="#003399" />
				<g fill="#FC0">
					{#each [0, 45, 90, 135, 180, 225, 270, 315] as turn (turn)}
						<circle cx="12" cy="4.2" r="1.05" transform="rotate({turn} 12 12)" />
					{/each}
				</g>
			{:else if code === 'CAD'}
				<rect width="24" height="24" fill="#fff" />
				<rect width="7" height="24" fill="#FF0000" />
				<rect x="17" width="7" height="24" fill="#FF0000" />
				<path d="M12 6.2 13.1 9.4 16.2 9.5 13.8 11.5 14.7 14.8 12 12.8 9.3 14.8 10.2 11.5 7.8 9.5 10.9 9.4 Z" fill="#FF0000" />
			{:else if code === 'CHF'}
				<rect width="24" height="24" fill="#D52B1E" />
				<rect x="10.2" y="5" width="3.6" height="14" fill="#fff" />
				<rect x="5" y="10.2" width="14" height="3.6" fill="#fff" />
			{:else}
				<rect width="24" height="24" fill="#fff" />
				<circle cx="12" cy="12" r="4.6" fill="#BC002D" />
			{/if}
		</g>
	</svg>
{/snippet}

<div
	bind:this={panel}
	class="add absolute inset-x-0 top-0 bottom-[calc(78px+env(safe-area-inset-bottom))] z-30 flex flex-col overflow-hidden bg-[#101010] pt-[env(safe-area-inset-top)] text-[#F3F3F3] outline-none md:bottom-[78px] md:top-[47px] md:pt-0"
	role="dialog"
	aria-modal="true"
	aria-label={deposited
		? purpose === 'buy'
			? 'Purchase complete'
			: 'Deposit preview complete'
		: place === 'summary'
			? purpose === 'buy'
				? `Buy ${asset}`
				: 'Deposit preview summary'
			: place === 'amount'
				? purpose === 'buy'
					? `Buy ${asset}`
					: `Deposit ${picked}`
				: place === 'method'
					? 'Select a method'
					: purpose === 'withdraw' ? 'Withdrawal preview' : 'Select currency'}
	tabindex="-1"
>
	{#if deposited}
		<div class="add-done">
			<img
				class="add-done-logo"
				src="/icons/Full_Logo.svg"
				alt="NeoBank"
				width="87"
				height="24"
				draggable="false"
			/>
			<div class="add-done-body">
				<svg class="add-done-mark" viewBox="0 0 120 120" aria-hidden="true">
					<circle cx="60" cy="60" r="52" />
					<path d="M36 62.5 53.5 80 86 44" />
				</svg>
				<p class="add-done-amount num">{symbol}{summaryAmount}</p>
				<p class="add-done-via">{purpose === 'buy' ? virtualCard.number : 'Easy bank transfer'}</p>
				<p class="add-done-badge">
					<svg viewBox="0 0 16 16" aria-hidden="true">
						<circle cx="8" cy="8" r="8" />
						<path d="M4.6 8.2 6.8 10.4 11.4 5.6" />
					</svg>
					<span>{purpose === 'buy' ? 'Bought' : 'Preview complete'}</span>
				</p>
				<p class="add-done-note">
					{purpose === 'buy'
						? 'Your purchase has been successfully completed'
						: 'No money was added to your balance.'}
				</p>
			</div>
			<button type="button" class="add-done-go press" onclick={onclose}>Done</button>
		</div>
	{:else}
	<header class="add-top" class:is-deposit={place === 'amount'}>
		<button type="button" class="add-icon press" aria-label="Back" onclick={back}>
			<ChevronLeft size={22} strokeWidth={1.75} />
		</button>
		<h1 class:is-deposit={place === 'amount'}>
			{#if place === 'amount'}
				{#if purpose === 'buy'}
					<span>Buy</span>
					<span>{asset}</span>
				{:else}
					<span>Deposit</span>
					<span>{picked}</span>
				{/if}
			{:else if place !== 'summary'}
				{place === 'method' ? 'Select a method' : purpose === 'withdraw' ? 'Withdrawal preview' : 'Select currency'}
			{/if}
		</h1>
		{#if place === 'amount'}
			<div class="add-tools">
				<button type="button" class="add-icon press" aria-label="Help">
					<CircleHelp size={20} strokeWidth={1.75} />
				</button>
				<button type="button" class="add-icon press" aria-label="Close" onclick={onclose}>
					<X size={20} strokeWidth={1.75} />
				</button>
			</div>
		{:else if place === 'method' || place === 'summary'}
			<button type="button" class="add-icon press" aria-label="Close" onclick={onclose}>
				<X size={20} strokeWidth={1.75} />
			</button>
		{:else}
			<button type="button" class="add-icon press" aria-label="Help">
				<CircleHelp size={20} strokeWidth={1.75} />
			</button>
		{/if}
	</header>

	{#if place === 'summary'}
		<div class="add-summary">
			<div class="add-summary-main">
				<div class="add-summary-mark">
					{@render flag(picked)}
				</div>
				<h2 class="add-summary-title">
					{#if purpose === 'buy'}
						Buy {asset} <span class="num">{symbol}{summaryAmount}</span>
					{:else}
						Preview <span class="num">{symbol}{summaryAmount}</span>
					{/if}
				</h2>
				<section class="add-summary-rows" aria-label="Transfer details">
					<div class="add-sum-row">
							<span class="add-sum-label">
								<CircleDollarSign size={14} strokeWidth={1.75} />
								Fee
							</span>
							<span class="add-sum-value">Free</span>
						</div>
						<div class="add-sum-row">
							<span class="add-sum-label">
								<ArrowLeftRight size={14} strokeWidth={1.75} />
								{purpose === 'buy' ? 'Pay with' : 'Deposit from'}
							</span>
							<span class="add-sum-value">{purpose === 'buy' ? virtualCard.number : 'Easy bank transfer'}</span>
						</div>
						<div class="add-sum-row">
							<span class="add-sum-label">
								<User size={14} strokeWidth={1.75} />
								Account name
							</span>
							<span class="add-sum-value">{virtualCard.holder}</span>
						</div>
						<div class="add-sum-row">
							{#if error}
								<span class="add-sum-label" role="alert">{error}</span>
							{:else}
							<span class="add-sum-label is-wrap">
								<Clock size={14} strokeWidth={1.75} />
								Available to trade
							</span>
							<span class="add-sum-value">0–3 business days</span>
							{/if}
						</div>
				</section>
			</div>
			<div class="add-slide-wrap">
				<div
					class="add-slide"
					class:is-dragging={sliding}
					bind:this={slideTrack}
					role="slider"
					tabindex="0"
					aria-valuemin="0"
					aria-valuemax="100"
					aria-valuenow={slideMax === 0 ? 0 : Math.round((slideX / slideMax) * 100)}
					aria-label={purpose === 'buy' ? 'Slide to buy' : 'Slide to preview'}
					onpointerdown={slideDown}
					onpointermove={slideMove}
					onpointerup={slideUp}
					onpointercancel={cancelSlide}
					onlostpointercapture={cancelSlide}
					onkeydown={(event) => {
						if (!slideTrack || step.kind !== 'summary' || activePointer !== null) return;
						slideMax = Math.max(0, slideTrack.clientWidth - 36 - 8);
						if (slideMax <= 0) return;
						if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') stopSlideReset();
						if (event.key === 'ArrowRight') {
							slideX = Math.min(slideMax, slideX + slideMax * 0.25);
							if (slideX >= slideMax * slideThreshold) {
								slideX = slideMax;
								finishDeposit();
							}
							event.preventDefault();
						} else if (event.key === 'ArrowLeft') {
							slideX = Math.max(0, slideX - slideMax * 0.25);
							event.preventDefault();
						}
					}}
				>
					<span class="add-slide-label" style:opacity={slideMax === 0 ? 1 : 1 - slideX / Math.max(slideMax, 1)}>
						{purpose === 'buy' ? 'Slide to buy' : 'Slide to preview'}
					</span>
					<span
						class="add-slide-handle"
						class:is-ready={sliding && slideMax > 0 && slideX >= slideMax * slideThreshold}
						style:transform="translateX({slideX}px)"
					>
						<img src="/icons/slide_icon.svg" alt="" width="11" height="11" draggable="false" />
					</span>
				</div>
			</div>
		</div>
	{:else if place === 'amount'}
		<div class="add-deposit">
			<div class="add-deposit-main">
				<p class="add-figure">
					<span class="add-symbol">{symbol}</span><span class="num">{amountLabel}</span>
				</p>
				<p class="add-limit">
					<span class="num">€{depositLimit}</span>
					<span>deposit limit</span>
					<Info size={14} strokeWidth={1.75} />
				</p>
			</div>
			<hr class="add-rule" />
			<div class="add-picked">
				{#if purpose === 'buy'}
					<BrandIcon name="mastercard" size={16} />
				{:else}
					<ArrowLeftRight size={16} strokeWidth={1.75} />
				{/if}
				<span class:num={purpose === 'buy'}>{purpose === 'buy' ? virtualCard.number : 'Easy bank transfer'}</span>
				<ChevronDown size={16} strokeWidth={1.75} />
			</div>
			<button type="button" class="add-review" disabled={amount === 0} onclick={openSummary}>Review</button>
			<div class="add-keys">
				{#each keys as key (key)}
					<button type="button" class="add-key key-face" onclick={() => push(key)}>
						<span class="add-key-label">{key}</span>
					</button>
				{/each}
				<span aria-hidden="true"></span>
				<button type="button" class="add-key key-face" onclick={() => push('0')}>
					<span class="add-key-label">0</span>
				</button>
				<button type="button" class="add-key key-face" aria-label="Delete" onclick={erase}>
					<img src="/icons/borrar_icon.svg" alt="" width="26" height="20" draggable="false" />
				</button>
			</div>
		</div>
	{:else if place === 'method'}
		<div class="add-methods scroll-none">
			{#each methods as method (method.id)}
				<button
					type="button"
					class="add-method press"
					onclick={method.id === 'easy' ? openAmount : undefined}
				>
					{#if method.recommended}
						<span class="add-recommend"><span>Recommended</span></span>
					{/if}
					<span class="add-method-title">
						{#if method.id === 'easy'}
							<ArrowLeftRight size={18} strokeWidth={1.75} />
						{:else if method.id === 'manual'}
							<Landmark size={18} strokeWidth={1.75} />
						{:else if method.id === 'paypal'}
							<svg class="add-paypal" viewBox="0 0 24 24" aria-hidden="true">
								<circle cx="12" cy="12" r="12" fill="#003087" />
								<path
									d="M9.2 6.4h4.05c1.85 0 3.05 1.05 2.8 2.75-.28 1.9-1.7 2.85-3.55 2.85H10.7l-.45 2.85H8.15L9.2 6.4Zm1.15 4.15h1.7c.85 0 1.45-.4 1.55-1.2.12-.75-.35-1.15-1.15-1.15h-1.55l-.55 2.35Z"
									fill="#fff"
								/>
								<path
									d="M13.05 8.55h1.15c.7 0 1.15.35 1.05.95-.12.7-.6 1.05-1.3 1.05h-1.15l.25-2Z"
									fill="#009cde"
								/>
							</svg>
						{:else}
							<img src="/icons/apple_icon.svg" alt="" width="18" height="18" draggable="false" />
						{/if}
						{method.title}
					</span>
					<span class="add-method-body">{method.body}</span>
					<span class="add-tags">
						{#each method.tags as tag (tag)}
							<span><span>{tag}</span></span>
						{/each}
					</span>
				</button>
			{/each}
		</div>
	{:else}
	<label class="add-search">
		<Search size={16} strokeWidth={1.75} />
		<input bind:value={query} type="search" placeholder="Search" autocomplete="off" enterkeyhint="search" />
	</label>

	<div class="add-section">
		<span>Cash</span>
		<span>Available balance</span>
	</div>

	<div class="add-list scroll-none">
		{#if shown.length === 0}
			<p class="add-empty">No currencies</p>
		{:else}
			{#each shown as item (item.code)}
				<button
					type="button"
					class="add-row press"
					onclick={() => choose(item.code)}
				>
					{@render flag(item.code)}
					<span class="add-copy">
						<span class="add-name">{item.name}</span>
						<span class="add-code">{item.code}</span>
					</span>
					<span class="add-balance num">{reveal(money(item), $bank.hideBalances)}</span>
				</button>
			{/each}
		{/if}
	</div>
	{/if}
	{/if}
</div>

<style>
	.add {
		font-family: 'Founders Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif;
		font-weight: 400;
		font-synthesis: none;
	}

	.add-done {
		display: flex;
		min-height: 0;
		flex: 1;
		flex-direction: column;
		align-items: center;
		padding: 14px 24px 18px;
	}

	.add-done-logo {
		display: block;
		height: 20px;
		width: auto;
		flex: none;
	}

	.add-done-body {
		display: flex;
		width: 100%;
		min-height: 0;
		flex: 1;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		padding-bottom: 28px;
	}

	.add-done-mark {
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
		animation: add-done-pop 680ms cubic-bezier(0.22, 0.8, 0.32, 1);
	}

	.add-done-mark circle {
		stroke-dasharray: 327;
		stroke-dashoffset: 327;
		animation: add-done-draw 680ms cubic-bezier(0.22, 0.8, 0.32, 1) forwards;
	}

	.add-done-mark path {
		stroke-dasharray: 74;
		stroke-dashoffset: 74;
		animation: add-done-draw 420ms cubic-bezier(0.22, 0.8, 0.32, 1) 320ms forwards;
	}

	@keyframes add-done-pop {
		from {
			transform: scale(0.94);
		}
	}

	@keyframes add-done-draw {
		to {
			stroke-dashoffset: 0;
		}
	}

	.add-done-amount {
		margin: 28px 0 0;
		color: #f3f3f3;
		font-size: 36px;
		font-weight: 400;
		letter-spacing: -0.03em;
		line-height: 1;
	}

	.add-done-via {
		margin: 8px 0 0;
		color: #c8c8c8;
		font-size: 16px;
		font-weight: 400;
		letter-spacing: 0.01em;
		line-height: 1;
	}

	.add-done-badge {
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

	.add-done-badge span {
		display: block;
		transform: translateY(3.5px);
	}

	.add-done-badge svg {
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

	.add-done-badge svg circle {
		stroke: none;
	}

	.add-done-badge svg path {
		fill: none;
	}

	.add-done-note {
		margin: 12px 0 0;
		color: #a1a1aa;
		font-size: 13px;
		font-weight: 400;
		letter-spacing: 0.01em;
		text-align: center;
	}

	.add-done-go {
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
		.add-done-mark,
		.add-done-mark circle,
		.add-done-mark path {
			animation: none;
			stroke-dashoffset: 0;
		}
	}

	.add-top {
		display: grid;
		grid-template-columns: 44px minmax(0, 1fr) 44px;
		align-items: center;
		padding: 4px 8px 0;
	}

	.add-top.is-deposit {
		grid-template-columns: 44px minmax(0, 1fr) auto;
	}

	.add-top h1 {
		margin: 0;
		color: #f3f3f3;
		font-size: 16px;
		font-weight: 500;
		letter-spacing: 0.01em;
		line-height: 1;
		text-align: center;
	}

	.add-top h1.is-deposit {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		justify-self: start;
		gap: 2px;
		line-height: 1.05;
		text-align: left;
	}

	.add-top h1.is-deposit span:first-child {
		font-size: 12px;
		font-weight: 400;
	}

	.add-tools {
		display: flex;
		align-items: center;
	}

	.add-icon {
		display: grid;
		width: 44px;
		height: 44px;
		place-items: center;
		border: 0;
		background: transparent;
		padding: 0;
		color: #f3f3f3;
	}

	.add-search {
		display: flex;
		height: 35px;
		align-items: center;
		gap: 8px;
		margin: 8px 16px 0;
		border-radius: 24px;
		background: #f3f3f3;
		padding: 0 14px;
		color: #101010;
	}

	.add-search input {
		min-width: 0;
		height: 22px;
		flex: 1;
		border: 0;
		background: transparent;
		padding: 0;
		color: #101010;
		font: inherit;
		font-size: 14px;
		letter-spacing: 0.01em;
		line-height: 22px;
		outline: none;
	}

	.add-search input::placeholder {
		color: #bbbbbb;
		font-size: 14px;
		opacity: 1;
	}

	.add-section {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-top: 18px;
		padding: 0 16px 8px;
		color: #8e8e93;
		font-size: 13px;
		letter-spacing: 0.01em;
	}

	.add-list {
		min-height: 0;
		flex: 1;
		overflow-y: auto;
		padding: 0 16px 16px;
	}

	.add-row {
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

	.add-flag {
		display: block;
		width: 24px;
		height: 24px;
		flex: none;
	}

	.add-copy {
		display: flex;
		min-width: 0;
		flex: 1;
		flex-direction: column;
		gap: 2px;
	}

	.add-name {
		font-size: 15px;
		letter-spacing: 0.01em;
		line-height: 1.15;
	}

	.add-code {
		color: #8e8e93;
		font-size: 13px;
		letter-spacing: 0.01em;
		line-height: 1.15;
	}

	.add-balance {
		flex: none;
		font-size: 15px;
		letter-spacing: -0.03em;
		line-height: 1;
	}

	.add-empty {
		margin: 24px 0 0;
		color: #8e8e93;
		font-size: 14px;
		letter-spacing: 0.01em;
		text-align: center;
	}

	.add-methods {
		display: flex;
		min-height: 0;
		flex: 1;
		flex-direction: column;
		gap: 10px;
		overflow-y: auto;
		padding: 12px 16px 16px;
	}

	.add-method {
		display: flex;
		width: 100%;
		flex-direction: column;
		align-items: flex-start;
		border: 1px solid rgba(49, 49, 49, 0.28);
		border-radius: 10px;
		background: #101010;
		padding: 16px 14px 14px;
		color: #f3f3f3;
		text-align: left;
	}

	.add-recommend {
		display: inline-flex;
		height: 20px;
		align-items: center;
		margin-bottom: 12px;
		border-radius: 999px;
		background: rgba(5, 173, 97, 0.16);
		padding: 0 8px;
		color: #05ad61;
		font-size: 12px;
		font-weight: 400;
		letter-spacing: 0.01em;
	}

	.add-recommend > span {
		display: inline-block;
		transform: translateY(3px);
	}

	.add-method-title {
		display: flex;
		align-items: center;
		gap: 10px;
		font-size: 14px;
		font-weight: 500;
		letter-spacing: 0.01em;
		line-height: 1.2;
	}

	.add-method-title :global(svg),
	.add-method-title img,
	.add-paypal {
		display: block;
		width: 18px;
		height: 18px;
		flex: none;
	}

	.add-method-body {
		margin-top: 10px;
		color: #c8c8c8;
		font-size: 12px;
		font-weight: 400;
		letter-spacing: 0.01em;
		line-height: 1.35;
	}

	.add-tags {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-top: 14px;
	}

	.add-tags > span {
		display: inline-flex;
		height: 20px;
		align-items: center;
		border: 1px solid #7b7b7b;
		border-radius: 999px;
		background: #101010;
		padding: 0 8px;
		color: #c8c8c8;
		font-size: 9px;
		letter-spacing: 0.01em;
	}

	.add-tags > span > span {
		display: inline-block;
		transform: translateY(1.5px);
	}

	.add-deposit {
		display: flex;
		min-height: 0;
		flex: 1;
		flex-direction: column;
	}

	.add-deposit-main {
		display: flex;
		min-height: 0;
		flex: 1;
		flex-direction: column;
		align-items: center;
		justify-content: flex-end;
		padding: 24px 16px 36px;
	}

	.add-figure {
		margin: 0;
		color: #f3f3f3;
		font-size: 37px;
		letter-spacing: -0.03em;
		line-height: 1;
	}

	.add-figure .num {
		letter-spacing: -0.03em;
	}

	.add-symbol {
		color: #8e8e93;
	}

	.add-limit {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		margin: 16px 0 0;
		color: #a1a1aa;
		font-size: 13px;
		letter-spacing: 0.01em;
	}

	.add-limit .num {
		color: #f3f3f3;
	}

	.add-limit span {
		display: inline-block;
		transform: translateY(1.5px);
	}

	.add-limit :global(svg) {
		flex: none;
	}

	.add-rule {
		width: calc(100% - 40px);
		height: 0;
		margin: 0 20px;
		border: 0;
		border-top: 1px dotted rgba(243, 243, 243, 0.35);
	}

	.add-picked {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		margin-top: 18px;
		color: #f3f3f3;
		font-size: 14px;
		font-weight: 500;
		letter-spacing: 0.01em;
	}

	.add-picked :global(svg) {
		flex: none;
	}

	.add-picked :global(svg:last-child) {
		color: #c8c8c8;
	}

	.add-review {
		position: relative;
		width: min(271px, 100%);
		height: 36px;
		align-self: center;
		margin: 16px 0 16px;
		border: 0;
		border-radius: 999px;
		background: #f3f3f3;
		color: #101010;
		font: inherit;
		font-size: 16px;
		letter-spacing: 0.01em;
	}

	.add-review::before {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		top: 50%;
		height: 44px;
		transform: translateY(-50%);
	}

	.add-review:disabled {
		background: #3a3a3a;
		color: #9a9a9a;
	}

	.add-keys {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 7px;
		width: 100%;
		padding: 4px 16px 16px;
	}

	.add-key {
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

	.add-key-label {
		display: block;
		line-height: 1;
		transform: translateY(4px);
	}

	/* Hit area tiles the grid exactly (27px key + 7px gap = 34px pitch): a taller zone would
	   overlap the neighbouring row and the later key would steal taps on touch devices. */
	.add-key::before {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		top: -3.5px;
		bottom: -3.5px;
	}

	.add-key img {
		display: block;
		width: 26px;
		height: 20px;
	}

	.add-summary {
		display: flex;
		min-height: 0;
		flex: 1;
		flex-direction: column;
		padding: 12px 16px 22px;
	}

	.add-summary-main {
		display: flex;
		min-height: 0;
		flex: 1;
		flex-direction: column;
		justify-content: center;
	}

	.add-summary-mark .add-flag {
		width: 35px;
		height: 35px;
	}

	.add-summary-title {
		margin: 18px 0 20px;
		color: #f3f3f3;
		font-size: 24px;
		font-weight: 500;
		letter-spacing: 0.01em;
		line-height: 1.15;
	}

	.add-summary-title .num {
		letter-spacing: -0.03em;
	}

	.add-summary-rows {
		width: 100%;
	}

	.add-sum-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 14px 0;
		border-bottom: 1px dotted rgba(243, 243, 243, 0.35);
	}

	.add-sum-row:last-child {
		border-bottom: 0;
	}

	.add-sum-label {
		display: inline-flex;
		min-width: 0;
		align-items: center;
		gap: 6px;
		color: #f3f3f3;
		font-size: 14px;
		font-weight: 400;
		letter-spacing: 0.01em;
	}

	.add-sum-label.is-wrap {
		align-items: flex-start;
	}

	.add-sum-label :global(svg) {
		flex: none;
	}

	.add-sum-label.is-wrap :global(svg) {
		margin-top: 3px;
	}

	.add-sum-value {
		flex: none;
		color: #f3f3f3;
		font-size: 14px;
		font-weight: 400;
		letter-spacing: 0.01em;
	}

	.add-slide-wrap {
		width: 100%;
		flex: none;
		padding-top: 16px;
	}

	.add-slide {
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

	.add-slide-label {
		grid-area: 1 / 1;
		color: #101010;
		font-size: 15px;
		font-weight: 500;
		letter-spacing: 0.01em;
		text-align: center;
		pointer-events: none;
	}

	.add-slide-handle {
		grid-area: 1 / 1;
		display: grid;
		width: 36px;
		height: 36px;
		justify-self: start;
		place-items: center;
		border-radius: 999px;
		background: #101010;
	}

	.add-slide-handle.is-ready {
		box-shadow: inset 0 0 0 1px rgba(243, 243, 243, 0.5);
	}

	.add-slide-handle img {
		display: block;
		width: 11px;
		height: 11px;
	}
</style>
