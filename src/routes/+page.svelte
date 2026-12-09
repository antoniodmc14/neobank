<script lang="ts">
	import { fade } from 'svelte/transition';
	import BottomNav from '#lib/components/BottomNav.svelte';
	import CardsScreen from '#lib/components/CardsScreen.svelte';
	import HomeScreen from '#lib/components/HomeScreen.svelte';
	import Overlays from '#lib/components/Overlays.svelte';
	import StatusBar from '#lib/components/StatusBar.svelte';
	import WalletScreen from '#lib/components/WalletScreen.svelte';
	import { bank } from '#lib/stores/bankStore';

	function onkeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && $bank.overlay) bank.close();
	}
</script>

<svelte:window onkeydown={onkeydown} />

<div class="flex min-h-dvh items-center justify-center bg-[#E5E5E5] p-0 md:p-6">
	<div class="flex w-full flex-col items-center">
		<div
			class="relative h-dvh w-full bg-transparent md:aspect-[410/864] md:h-auto md:max-h-[calc(100dvh-88px)] md:w-[min(410px,calc((100dvh-88px)*410/864))] md:rounded-[48px] md:bg-[#0a0a0a] md:p-[10px] md:shadow-[0_30px_80px_rgba(0,0,0,0.28),inset_0_0_0_1px_rgba(255,255,255,0.12)]"
		>
			<span class="absolute -left-[3px] top-[126px] hidden h-7 w-[3px] rounded-l-sm bg-[#2a2a2a] md:block" aria-hidden="true"></span>
			<span class="absolute -left-[3px] top-[168px] hidden h-12 w-[3px] rounded-l-sm bg-[#2a2a2a] md:block" aria-hidden="true"></span>
			<span class="absolute -left-[3px] top-[228px] hidden h-12 w-[3px] rounded-l-sm bg-[#2a2a2a] md:block" aria-hidden="true"></span>
			<span class="absolute -right-[3px] top-[188px] hidden h-16 w-[3px] rounded-r-sm bg-[#2a2a2a] md:block" aria-hidden="true"></span>

			<div class="relative flex h-full min-h-0 flex-col overflow-hidden bg-[#101010] text-[#F3F3F3] md:rounded-[38px]">
				<span
					class="absolute left-1/2 top-0 z-30 hidden h-[30px] w-[126px] -translate-x-1/2 rounded-b-[18px] bg-[#000000] md:block"
					aria-hidden="true"
				></span>
				<div class="hidden md:block">
					<StatusBar />
				</div>
				<div class="relative min-h-0 flex-1 overflow-hidden">
					{#key $bank.tab}
						<div
							class="absolute inset-0 flex flex-col max-md:pt-[env(safe-area-inset-top)]"
							in:fade={{ duration: 140 }}
							out:fade={{ duration: 140 }}
						>
							<div class="h-0 min-h-0 flex-1">
								{#if $bank.tab === 'home'}
									<HomeScreen />
								{:else if $bank.tab === 'cards'}
									<CardsScreen />
								{:else}
									<WalletScreen />
								{/if}
							</div>
						</div>
					{/key}
				</div>
				<BottomNav />
				<Overlays />
			</div>
		</div>
		<p class="mt-4 hidden text-[12px] text-black/45 md:block">
			Interactive prototype · client-side only · no real money
		</p>
	</div>
</div>
