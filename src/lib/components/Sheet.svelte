<script lang="ts">
	import type { Snippet } from 'svelte';
	import { fade, fly } from 'svelte/transition';
	import { dialogFocus } from '#lib/focusTrap';
	import { motionDuration } from '#lib/motion';

	let {
		onclose,
		children,
		label,
		anchor = 'bottom',
		surface = '#101010',
		framed = true
	}: {
		onclose: () => void;
		children: Snippet;
		label: string;
		anchor?: 'bottom' | 'top';
		surface?: string;
		framed?: boolean;
	} = $props();

	let panel = $state<HTMLDivElement | null>(null);
	let fadeMs = $state(160);
	let flyMs = $state(280);

	$effect(() => {
		const syncMotion = () => {
			fadeMs = motionDuration(160);
			flyMs = motionDuration(280);
		};
		syncMotion();
		const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
		motion.addEventListener('change', syncMotion);
		return () => motion.removeEventListener('change', syncMotion);
	});

	$effect(() => {
		panel?.focus();
	});
</script>

<div class="absolute inset-0 z-40" transition:fade={{ duration: fadeMs }}>
	<button
		type="button"
		class="absolute inset-0 bg-black/55"
		aria-label="Close"
		onclick={onclose}
	></button>
	<div
		bind:this={panel}
		use:dialogFocus
		class="absolute inset-x-0 {anchor === 'bottom'
			? 'bottom-0 rounded-t-[24px] pb-[env(safe-area-inset-bottom)]'
			: 'top-0 rounded-b-[24px]'} max-h-[92%] overflow-y-auto text-[#F3F3F3] shadow-2xl outline-none scroll-none {framed
			? 'border border-[rgba(49,49,49,0.28)]'
			: ''}"
		style:background={surface}
		role="dialog"
		aria-modal="true"
		aria-label={label}
		tabindex="-1"
		transition:fly={{ y: anchor === 'bottom' ? 320 : -280, duration: flyMs }}
	>
		{@render children()}
	</div>
</div>
