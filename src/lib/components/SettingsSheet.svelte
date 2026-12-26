<script lang="ts">
	import ChevronLeft from 'lucide-svelte/icons/chevron-left';
	import ChevronRight from 'lucide-svelte/icons/chevron-right';
	import CircleDollarSign from 'lucide-svelte/icons/circle-dollar-sign';
	import Clock from 'lucide-svelte/icons/clock';
	import Eye from 'lucide-svelte/icons/eye';
	import Globe from 'lucide-svelte/icons/globe';
	import Moon from 'lucide-svelte/icons/moon';
	import Type from 'lucide-svelte/icons/type';
	import Vibrate from 'lucide-svelte/icons/vibrate';
	import { dialogFocus } from '#lib/focusTrap';
	import { bank } from '#lib/stores/bankStore';

	let { onclose }: { onclose: () => void } = $props();

	let panel = $state<HTMLDivElement | null>(null);
	let haptic = $state(true);

	$effect(() => {
		panel?.focus();
	});
</script>

<div
	bind:this={panel}
	use:dialogFocus
	class="pref absolute inset-x-0 top-0 bottom-[calc(78px+env(safe-area-inset-bottom))] z-30 flex flex-col overflow-hidden bg-[#101010] pt-[env(safe-area-inset-top)] text-[#F3F3F3] outline-none md:bottom-[78px] md:top-[47px] md:pt-0"
	role="dialog"
	aria-modal="true"
	aria-label="Preferences"
	tabindex="-1"
>
	<header class="pref-top">
		<button type="button" class="pref-icon press" aria-label="Back" onclick={onclose}>
			<ChevronLeft size={22} strokeWidth={1.75} />
		</button>
		<h1>Preferences</h1>
	</header>

	<div class="pref-list">
		<div class="pref-row">
			<CircleDollarSign size={18} strokeWidth={1.75} />
			<span class="pref-label">Currency</span>
			<span class="pref-value">EUR</span>
			<ChevronRight size={14} strokeWidth={1.75} />
		</div>
		<div class="pref-row">
			<Globe size={18} strokeWidth={1.75} />
			<span class="pref-label">Language</span>
			<span class="pref-value">Spanish (Spain)</span>
			<ChevronRight size={14} strokeWidth={1.75} />
		</div>
		<div class="pref-row">
			<Moon size={18} strokeWidth={1.75} />
			<span class="pref-label">Theme</span>
			<span class="pref-value">Dark</span>
			<ChevronRight size={14} strokeWidth={1.75} />
		</div>
		<div class="pref-row">
			<Type size={18} strokeWidth={1.75} />
			<span class="pref-label">Number format</span>
			<span class="pref-value num">1.234.567,89 €</span>
			<ChevronRight size={14} strokeWidth={1.75} />
		</div>
		<button
			type="button"
			class="pref-row is-toggle press"
			aria-pressed={$bank.hideBalances}
			onclick={() => bank.toggleHide()}
		>
			<Eye size={18} strokeWidth={1.75} />
			<span class="pref-label">Hide balances</span>
			<span class="pref-switch" class:is-on={$bank.hideBalances}><span></span></span>
		</button>
		<div class="pref-row">
			<Clock size={18} strokeWidth={1.75} />
			<span class="pref-label">Enable loan</span>
			<span class="pref-value">Activated</span>
			<ChevronRight size={14} strokeWidth={1.75} />
		</div>
		<button
			type="button"
			class="pref-row is-toggle press"
			aria-pressed={haptic}
			onclick={() => (haptic = !haptic)}
		>
			<Vibrate size={18} strokeWidth={1.75} />
			<span class="pref-label">Haptic feedback</span>
			<span class="pref-switch" class:is-on={haptic}><span></span></span>
		</button>
	</div>
</div>

<style>
	.pref {
		font-family: 'Founders Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif;
		font-weight: 400;
		font-synthesis: none;
	}

	.pref-top {
		display: flex;
		align-items: center;
		padding: 4px 8px 0;
	}

	.pref-top h1 {
		margin: 0;
		color: #f3f3f3;
		font-size: 15px;
		font-weight: 500;
		letter-spacing: 0.01em;
		line-height: 1;
		transform: translateY(1px);
	}

	.pref-icon {
		display: grid;
		width: 44px;
		height: 44px;
		flex: none;
		place-items: center;
		border: 0;
		background: transparent;
		padding: 0;
		color: #f3f3f3;
	}

	.pref-list {
		padding: 12px 16px 16px;
	}

	.pref-row {
		display: grid;
		width: 100%;
		min-height: 56px;
		grid-template-columns: 18px minmax(0, 1fr) auto 14px;
		align-items: center;
		gap: 12px;
		border: 0;
		border-bottom: 1px dotted rgba(243, 243, 243, 0.35);
		background: transparent;
		padding: 10px 0;
		color: #f3f3f3;
		font: inherit;
		text-align: left;
	}

	.pref-row.is-toggle {
		grid-template-columns: 18px minmax(0, 1fr) auto;
	}

	.pref-row :global(svg) {
		flex: none;
	}

	.pref-label,
	.pref-value {
		display: block;
		font-size: 14px;
		font-weight: 400;
		letter-spacing: 0.01em;
		line-height: 1;
		transform: translateY(2px);
	}

	.pref-value {
		color: #f3f3f3;
	}

	.pref-row :global(svg:last-child) {
		color: #a1a1aa;
	}

	.pref-switch {
		position: relative;
		display: block;
		width: 38px;
		height: 19px;
		border-radius: 999px;
		background: #3a3a3a;
	}

	.pref-switch span {
		position: absolute;
		top: 50%;
		left: 2px;
		width: 14px;
		height: 14px;
		border-radius: 999px;
		background: #8e8e93;
		transform: translateY(-50%);
		transition: transform 160ms ease;
	}

	.pref-switch.is-on {
		background: #f3f3f3;
	}

	.pref-switch.is-on span {
		background: #101010;
		transform: translate(20px, -50%);
	}

	@media (prefers-reduced-motion: reduce) {
		.pref-switch span {
			transition: none;
		}
	}
</style>
