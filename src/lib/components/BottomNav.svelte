<script lang="ts">
	import { bank } from '#lib/stores/bankStore';
	import type { Tab } from '#lib/types';

	const items: { id: Tab; label: string }[] = [
		{ id: 'home', label: 'Home' },
		{ id: 'cards', label: 'Cards' },
		{ id: 'wallet', label: 'Wallet' }
	];
</script>

<!--
	Icons are the Home_menu / Card_menu / Wallet_menu assets inlined so they tint via
	`currentColor` (active #F3F3F3, inactive #F3F3F3 @ 55%). The card's detail lines are
	drawn in #000000 to cut out of the fill, matching the nav background.
-->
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
				<svg class="block" width="24" height="22.4" viewBox="0 0 30 28" fill="none" aria-hidden="true">
					<path
						d="M0 26.18V10.361C0 9.89509 0.122857 9.45406 0.368571 9.0379C0.614286 8.62173 0.952857 8.27897 1.38429 8.00962L12.9236 0.587846C13.5279 0.195949 14.2179 0 14.9936 0C15.7693 0 16.4636 0.195949 17.0764 0.587846L28.6157 8.0078C29.0486 8.27715 29.3871 8.62052 29.6314 9.0379C29.8771 9.45406 30 9.89509 30 10.361V26.18C30 26.6678 29.7864 27.0931 29.3593 27.4558C28.9321 27.8186 28.4314 28 27.8571 28H20.6057C20.1143 28 19.7029 27.8593 19.3714 27.5778C19.04 27.2951 18.8743 26.9456 18.8743 26.5295V17.8501C18.8743 17.434 18.7086 17.0851 18.3771 16.8036C18.0443 16.5209 17.6329 16.3796 17.1429 16.3796H12.8571C12.3671 16.3796 11.9564 16.5209 11.625 16.8036C11.2921 17.0851 11.1257 17.434 11.1257 17.8501V26.5313C11.1257 26.9475 10.96 27.2963 10.6286 27.5778C10.2971 27.8593 9.88643 28 9.39643 28H2.14286C1.56857 28 1.06786 27.8186 0.640714 27.4558C0.213571 27.0931 0 26.6678 0 26.18Z"
						fill="currentColor"
					/>
				</svg>
			{:else if item.id === 'cards'}
				<svg class="block" width="25.5" height="18.75" viewBox="0 0 34 25" fill="none" aria-hidden="true">
					<path d="M0 9H32V20C32 22.7614 29.7614 25 27 25H5C2.23858 25 0 22.7614 0 20V9Z" fill="currentColor" />
					<line x1="2.5" y1="18.5" x2="12.5" y2="18.5" stroke-linecap="round" stroke="#000000" />
					<line x1="14.5" y1="18.5" x2="18.5" y2="18.5" stroke-linecap="round" stroke="#000000" />
					<path d="M0 5C0 2.23858 2.23858 0 5 0H27C29.7614 0 32 2.23858 32 5V6H0V5Z" fill="currentColor" />
				</svg>
			{:else if item.id === 'wallet'}
				<svg class="block" width="24" height="22.5" viewBox="0 0 32 30" fill="none" aria-hidden="true">
					<path
						d="M4.57143 4.19882H27.4286C27.6956 4.19874 27.9623 4.21653 28.2271 4.25207C28.1374 3.59037 27.9209 2.95461 27.5908 2.38313C27.2607 1.81164 26.8238 1.31627 26.3065 0.926872C25.7892 0.537476 25.2021 0.262122 24.5807 0.117413C23.9592 -0.0272955 23.3163 -0.0383622 22.6907 0.0848802L3.89286 3.45478H3.87143C2.69148 3.69172 1.64219 4.39272 0.937857 5.41462C1.999 4.62208 3.26924 4.19705 4.57143 4.19882ZM27.4286 5.9989H4.57143C3.35942 6.00029 2.19742 6.50647 1.3404 7.40639C0.48338 8.3063 0.00132347 9.52645 0 10.7991V25.1998C0.00132347 26.4725 0.48338 27.6926 1.3404 28.5925C2.19742 29.4924 3.35942 29.9986 4.57143 30H27.4286C28.6406 29.9986 29.8026 29.4924 30.6596 28.5925C31.5166 27.6926 31.9987 26.4725 32 25.1998V10.7991C31.9987 9.52645 31.5166 8.3063 30.6596 7.40639C29.8026 6.50647 28.6406 6.00029 27.4286 5.9989ZM24.0357 20.3996C23.5836 20.3996 23.1417 20.2588 22.7658 19.9951C22.39 19.7313 22.097 19.3565 21.924 18.9179C21.751 18.4794 21.7057 17.9968 21.7939 17.5312C21.8821 17.0656 22.0998 16.638 22.4195 16.3023C22.7391 15.9667 23.1464 15.7381 23.5898 15.6455C24.0332 15.5529 24.4928 15.6004 24.9104 15.782C25.3281 15.9637 25.6851 16.2713 25.9362 16.666C26.1874 17.0607 26.3214 17.5248 26.3214 17.9995C26.3214 18.636 26.0806 19.2465 25.652 19.6966C25.2233 20.1467 24.6419 20.3996 24.0357 20.3996Z"
						fill="currentColor"
					/>
				</svg>
			{/if}
		</button>
	{/each}
	<span
		class="pointer-events-none absolute bottom-2 left-1/2 hidden h-[5px] w-[134px] -translate-x-1/2 rounded-full bg-[#F3F3F3]/85 md:block"
		aria-hidden="true"
	></span>
</nav>
