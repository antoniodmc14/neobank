<script lang="ts">
	import Check from 'lucide-svelte/icons/check';
	import Delete from 'lucide-svelte/icons/delete';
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

<Sheet {onclose} label="Top up">
	<div class="px-5 pb-6 pt-3">
		<div class="mx-auto mb-4 h-1 w-10 rounded-full bg-[#F3F3F3]/20"></div>
		{#if step.kind === 'complete'}
			<div class="flex flex-col items-center px-4 py-10 text-center">
				<span class="grid h-14 w-14 place-items-center rounded-full bg-[#22C55E] text-[#111112]">
					<Check size={26} strokeWidth={2.6} />
				</span>
				<p class="mt-4 text-[20px]">Confirmed</p>
				<p class="mt-1 text-[13px] text-[#A1A1AA]">
					{formatBalanceMinor(step.amountMinor)} · Top up
				</p>
			</div>
		{:else}
			<h2 class="text-[20px]">Top up</h2>
			<p class="mt-1 text-[13px] text-[#A1A1AA]">Increase spending power on your card.</p>

			<p class="num mt-5 text-center text-[44px] leading-none">
				{step.raw} €
			</p>
			<p class="mt-2 text-center text-[12px] text-[#A1A1AA]">
				Spending power after {formatBalanceMinor(preview)}
			</p>
			{#if step.error}
				<p class="mt-2 text-center text-[12px] text-[#FB7185]" role="alert">{step.error}</p>
			{/if}

			<div class="mt-4 flex gap-2 overflow-x-auto scroll-none">
				{#each [50, 100, 250, 500, 1000] as preset (preset)}
					<button
						type="button"
						class="press shrink-0 rounded-full bg-[#F3F3F3]/10 px-3 py-1.5 text-[13px]"
						onclick={() => {
							if (step.kind === 'editing') {
								step.error = '';
								step.raw = String(preset);
							}
						}}
					>
						{preset === 1000 ? '1.000' : preset} €
					</button>
				{/each}
			</div>

			<div class="mt-4 grid grid-cols-3 gap-2">
				{#each ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'del'] as key (key)}
					{#if key === 'del'}
						<button
							type="button"
							class="key-face grid h-12 place-items-center rounded-2xl bg-[#F3F3F3]/[0.06] text-[#F3F3F3]"
							aria-label="Delete"
							onclick={back}
						>
							<Delete size={18} />
						</button>
					{:else}
						<button
							type="button"
							class="key-face h-12 rounded-2xl bg-[#F3F3F3]/[0.06] text-[20px]"
							onclick={() => push(key)}
						>
							{key}
						</button>
					{/if}
				{/each}
			</div>

			<button
				type="button"
				class="press mt-4 h-12 w-full rounded-full bg-[#F3F3F3] text-[15px] text-[#111112] disabled:opacity-40"
				disabled={amountMinor === null}
				onclick={confirm}
			>
				Confirm
			</button>
		{/if}
	</div>
</Sheet>
