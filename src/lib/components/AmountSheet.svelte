<script lang="ts">
	import Check from 'lucide-svelte/icons/check';
	import { onDestroy } from 'svelte';
	import Sheet from '#lib/components/Sheet.svelte';
	import { formatBalanceMinor } from '#lib/format';
	import { minor, parseMinor, type Minor } from '#lib/money';
	import { bank } from '#lib/stores/bankStore';

	let { onclose }: { onclose: () => void } = $props();

	type TopUpStep =
		| { kind: 'editing'; raw: string; error: string }
		| { kind: 'complete'; amountMinor: Minor };
	let step = $state<TopUpStep>({ kind: 'editing', raw: '0', error: '' });
	let closeTimer: ReturnType<typeof setTimeout> | undefined;

	onDestroy(() => clearTimeout(closeTimer));

	const amountMinor = $derived(step.kind === 'editing' ? parseMinor(step.raw) : null);
	const preview = $derived(minor($bank.spendingPowerMinor + (amountMinor ?? 0)));

	function push(key: string) {
		if (step.kind !== 'editing') return;
		step.error = '';
		const { raw } = step;
		if (key === ',') {
			if (raw.includes(',')) return;
			step.raw = `${raw},`;
			return;
		}
		const decimals = raw.split(',')[1];
		if (decimals && decimals.length >= 2) return;
		if (raw.replace(',', '').length >= 7) return;
		step.raw = raw === '0' ? key : `${raw}${key}`;
	}

	function back() {
		if (step.kind !== 'editing') return;
		step.error = '';
		const next = step.raw.slice(0, -1);
		step.raw = next === '' || next === ',' ? '0' : next;
	}

	function confirm() {
		if (step.kind !== 'editing') return;
		if (amountMinor === null) {
			step.error = 'Enter a valid amount';
			return;
		}
		const result = bank.confirm({ kind: 'topup', amountMinor });
		if (!result.ok) {
			step.error = result.error;
			return;
		}
		step = { kind: 'complete', amountMinor };
		const overlay = $bank.overlay;
		closeTimer = setTimeout(() => {
			if ($bank.overlay === overlay) onclose();
		}, 680);
	}

	function onkeydown(event: KeyboardEvent) {
		if (step.kind === 'complete') return;
		const target = event.target as HTMLElement | null;
		if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
		if (event.key >= '0' && event.key <= '9') push(event.key);
		else if (event.key === ',' || event.key === '.') push(',');
		else if (event.key === 'Backspace') back();
		else if (event.key === 'Enter') confirm();
		else if (event.key === 'Escape') onclose();
		else return;
		event.preventDefault();
	}
</script>

<svelte:window onkeydown={onkeydown} />

<Sheet {onclose} label="Top up" surface="#101010" framed={false}>
	<div class="topup">
		<button type="button" class="sheet-handle" aria-label="Close top up" onclick={onclose}></button>
		{#if step.kind === 'complete'}
			<div class="topup-done">
				<span class="topup-done-mark">
					<Check size={26} strokeWidth={2.6} />
				</span>
				<p class="topup-done-title">Confirmed</p>
				<p class="topup-done-note">
					{formatBalanceMinor(step.amountMinor)} · Top up
				</p>
			</div>
		{:else}
			<h2 class="cards-section-title">Top up</h2>
			<p class="limit-note">Increase spending power on your card.</p>

			<p class="topup-figure num">{step.raw} €</p>
			<p class="topup-preview">
				Spending power after {formatBalanceMinor(preview)}
			</p>
			{#if step.error}
				<p class="topup-error" role="alert">{step.error}</p>
			{/if}

			<div class="topup-presets scroll-none">
				{#each [50, 100, 250, 500, 1000] as preset (preset)}
					<button
						type="button"
						class="topup-preset press"
						onclick={() => {
							if (step.kind === 'editing') {
								step.error = '';
								step.raw = String(preset);
							}
						}}
					>
						<span>{preset === 1000 ? '1.000' : preset} €</span>
					</button>
				{/each}
			</div>

			<div class="keypad" style:padding="8px 0 0">
				{#each ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'del'] as key (key)}
					{#if key === 'del'}
						<button type="button" class="keypad-key key-face" aria-label="Delete" onclick={back}>
							<img src="/icons/borrar_icon.svg" alt="" width="26" height="20" draggable="false" />
						</button>
					{:else}
						<button type="button" class="keypad-key key-face" onclick={() => push(key)}>
							<span class="keypad-key-label">{key}</span>
						</button>
					{/if}
				{/each}
			</div>

			<button
				type="button"
				class="sheet-done press"
				disabled={amountMinor === null}
				onclick={confirm}
			>
				Confirm
			</button>
		{/if}
	</div>
</Sheet>

<style>
	.topup {
		padding: 12px 20px 28px;
		font-family: 'Founders Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif;
		font-weight: 400;
		font-synthesis: none;
	}

	.topup-figure {
		margin: 22px 0 0;
		color: #f3f3f3;
		font-size: 32px;
		font-weight: 400;
		letter-spacing: -0.03em;
		line-height: 1;
		text-align: center;
	}

	.topup-preview {
		margin: 8px 0 0;
		color: #a1a1aa;
		font-size: 12px;
		letter-spacing: 0.01em;
		text-align: center;
	}

	.topup-error {
		margin: 8px 0 0;
		color: #fb7185;
		font-size: 12px;
		letter-spacing: 0.01em;
		text-align: center;
	}

	.topup-presets {
		display: flex;
		gap: 8px;
		margin-top: 16px;
		overflow-x: auto;
	}

	.topup-preset {
		position: relative;
		height: 22px;
		flex: none;
		border: 0;
		border-radius: 999px;
		background: #101010;
		box-shadow: inset 0 0 0 1px #7b7b7b;
		padding: 0 12px;
		color: #c8c8c8;
		font: inherit;
		font-size: 11px;
		letter-spacing: 0.01em;
		line-height: 1;
	}

	.topup-preset span {
		display: block;
		transform: translateY(3px);
	}

	.topup-preset::after {
		content: '';
		position: absolute;
		left: 50%;
		top: 50%;
		width: 44px;
		height: 44px;
		transform: translate(-50%, -50%);
	}

	.topup-done {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 40px 16px;
		text-align: center;
	}

	.topup-done-mark {
		display: grid;
		width: 56px;
		height: 56px;
		place-items: center;
		border-radius: 999px;
		background: #05ad61;
		color: #101010;
	}

	.topup-done-title {
		margin: 16px 0 0;
		color: #f3f3f3;
		font-size: 20px;
		letter-spacing: 0.01em;
	}

	.topup-done-note {
		margin: 4px 0 0;
		color: #a1a1aa;
		font-size: 13px;
		letter-spacing: 0.01em;
	}

	.sheet-done:disabled {
		opacity: 0.4;
	}
</style>
