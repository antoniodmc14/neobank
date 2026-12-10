<script lang="ts">
	import CreditCard from 'lucide-svelte/icons/credit-card';
	import House from 'lucide-svelte/icons/house';
	import Wallet from 'lucide-svelte/icons/wallet';
	import { bank } from '#lib/stores/bankStore';
	import type { Tab } from '#lib/types';

	const items: { id: Tab; label: string }[] = [
		{ id: 'home', label: 'Home' },
		{ id: 'cards', label: 'Cards' },
		{ id: 'wallet', label: 'Wallet' }
	];
</script>

<nav
	class="relative z-20 grid min-h-[calc(78px+env(safe-area-inset-bottom))] shrink-0 grid-cols-3 bg-[#000000] px-3 pt-2 pb-[max(16px,env(safe-area-inset-bottom))] md:h-[78px] md:min-h-[78px] md:pb-5"
	aria-label="Primary"
>
	{#each items as item (item.id)}
		{@const active = $bank.tab === item.id}
		<button
			type="button"
			class="press flex min-h-11 items-center justify-center {active ? 'text-[#F3F3F3]' : 'text-[#F3F3F3]/55'}"
			aria-label={item.label}
			aria-current={active ? 'page' : undefined}
			onclick={() => bank.setTab(item.id)}
		>
			{#if item.id === 'home'}
				<House size={24} strokeWidth={active ? 2 : 1.75} fill={active ? 'currentColor' : 'none'} />
			{:else if item.id === 'cards'}
				<CreditCard size={24} strokeWidth={active ? 2.1 : 1.75} />
			{:else if item.id === 'wallet'}
				<Wallet size={24} strokeWidth={active ? 2.1 : 1.75} />
			{/if}
		</button>
	{/each}
	<span
		class="pointer-events-none absolute bottom-2 left-1/2 hidden h-[5px] w-[134px] -translate-x-1/2 rounded-full bg-[#F3F3F3]/85 md:block"
		aria-hidden="true"
	></span>
</nav>
