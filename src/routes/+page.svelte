<script lang="ts">
	import { fade } from 'svelte/transition';
	import BottomNav from '#lib/components/BottomNav.svelte';
	import CardsScreen from '#lib/components/CardsScreen.svelte';
	import HomeScreen from '#lib/components/HomeScreen.svelte';
	import Overlays from '#lib/components/Overlays.svelte';
	import StatusBar from '#lib/components/StatusBar.svelte';
	import WalletScreen from '#lib/components/WalletScreen.svelte';
	import { bank } from '#lib/stores/bankStore';

	const PHONE_W = 326.475;
	const PHONE_H = 687.975;
	/** Matches `md:p-6` (24px) on each side. */
	const PAGE_PAD = 24;
	/** Caption `mt-4` (16px) + 12px text line + breathing room. */
	const CAPTION_SPACE = 40;

	let phoneScale = $state(1);
	let desktop = $state(false);

	function updatePhoneScale() {
		desktop = window.matchMedia('(min-width: 520px)').matches;
		if (!desktop) {
			phoneScale = 1;
			return;
		}
		const viewportH = Math.min(window.innerHeight, window.visualViewport?.height ?? window.innerHeight);
		const availH = Math.max(0, viewportH - PAGE_PAD * 2 - CAPTION_SPACE);
		const availW = Math.max(0, window.innerWidth - PAGE_PAD * 2);
		phoneScale = Math.min(1, availH / PHONE_H, availW / PHONE_W);
	}

	$effect(() => {
		updatePhoneScale();
		const mq = window.matchMedia('(min-width: 520px)');
		window.addEventListener('resize', updatePhoneScale);
		window.visualViewport?.addEventListener('resize', updatePhoneScale);
		mq.addEventListener('change', updatePhoneScale);
		return () => {
			window.removeEventListener('resize', updatePhoneScale);
			window.visualViewport?.removeEventListener('resize', updatePhoneScale);
			mq.removeEventListener('change', updatePhoneScale);
		};
	});

	function onkeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && $bank.overlay) bank.close();
	}
</script>

<svelte:window onkeydown={onkeydown} />

<div class="flex min-h-dvh items-center justify-center bg-[#E5E5E5] p-0 md:p-6">
	<div class="flex w-full flex-col items-center">
		<!-- Layout box = scaled phone size, so the page stays centered with no overflow. -->
		<div
			class="relative max-md:w-full"
			style:width={desktop ? `${PHONE_W * phoneScale}px` : undefined}
			style:height={desktop ? `${PHONE_H * phoneScale}px` : undefined}
		>
		<div
			class="relative h-dvh w-full bg-transparent md:aspect-[410/864] md:h-[687.975px] md:w-[326.475px] md:rounded-[48px] md:bg-[#0a0a0a] md:p-[10px] md:shadow-[0_30px_80px_rgba(0,0,0,0.28),inset_0_0_0_1px_rgba(255,255,255,0.12)]"
			style:transform={desktop ? `scale(${phoneScale})` : undefined}
			style:transform-origin={desktop ? 'top left' : undefined}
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
		</div>
		<p class="mt-4 hidden text-[12px] text-black/45 md:block">
			Interactive prototype · client-side only · no real money
		</p>
	</div>
</div>
