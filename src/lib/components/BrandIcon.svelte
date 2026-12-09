<script lang="ts">
	import type { BrandName } from '#lib/types';

	let {
		name,
		size = 36,
		class: className = ''
	}: {
		name: BrandName;
		size?: number;
		class?: string;
	} = $props();
</script>

{#if name === 'mastercard'}
	<svg
		class={className}
		width={size * 1.55}
		height={size}
		viewBox="0 0 56 36"
		fill="none"
		aria-hidden="true"
	>
		<circle cx="20" cy="18" r="14" fill="#EB001B" />
		<circle cx="36" cy="18" r="14" fill="#F79E1B" />
		<path
			fill="#FF5F00"
			d="M28 6.4a14 14 0 0 1 0 23.2 14 14 0 0 1 0-23.2z"
		/>
	</svg>
{:else}
	<svg
		class="shrink-0 {className}"
		width={size}
		height={size}
		viewBox="0 0 36 36"
		aria-hidden="true"
	>
		{#if name === 'nba'}
			<circle cx="18" cy="18" r="18" fill="#F3F3F3" />
			<circle cx="14.2" cy="11.2" r="2.15" fill="#1D428A" />
			<path
				fill="#1D428A"
				d="M12.4 13.6c2 .2 3.1 1.3 3.6 2.6l3.2-1.5c.6-.3 1.3.2 1.2.9l-.9 3.4 2.2.8c.7.3.7 1.3 0 1.6l-3.6 1.3-.2 3.6c0 .7-.7 1.2-1.4 1l-2-.5c-.6-.2-1-.8-.9-1.5l.6-2.8-2.4-2.2c-.6-.5-.4-1.5.4-1.8l1.8-.7-.4-1.6c-.2-.8.3-1.5 1.1-1.6z"
			/>
			<circle cx="25.2" cy="23.2" r="3.35" fill="#C8102E" />
			<path
				d="M25.2 20.4v5.6M22.4 23.2h5.6M23.2 21.2l4 4M23.2 25.2l4-4"
				stroke="#F3F3F3"
				stroke-width="0.55"
				stroke-linecap="round"
			/>
		{:else if name === 'hbo'}
			<circle cx="18" cy="18" r="18" fill="#0A0A0A" />
			<circle cx="18" cy="18" r="17.2" fill="none" stroke="#3A3A3C" stroke-width="1" />
			<text
				x="18"
				y="21"
				text-anchor="middle"
				fill="#F3F3F3"
				font-family="Arial Black, Helvetica, sans-serif"
				font-size="9"
				font-weight="800"
				letter-spacing="-0.4">HBO</text
			>
		{:else if name === 'netflix'}
			<circle cx="18" cy="18" r="18" fill="#0A0A0A" />
			<circle cx="18" cy="18" r="17.2" fill="none" stroke="#3A3A3C" stroke-width="1" />
			<path fill="#E50914" d="M12.4 10h3.1l5 11.2V10H24v16h-3.1l-5-11.2V26h-3.5V10z" />
		{:else if name === 'steam'}
			<circle cx="18" cy="18" r="18" fill="#E7EEF5" />
			<circle cx="14.2" cy="14.6" r="6" fill="none" stroke="#171A21" stroke-width="1.7" />
			<circle cx="14.2" cy="14.6" r="2" fill="#171A21" />
			<path
				d="M18.8 18.4 22.2 21.2"
				stroke="#171A21"
				stroke-width="1.7"
				stroke-linecap="round"
			/>
			<circle cx="24.4" cy="23.2" r="3.15" fill="#E7EEF5" stroke="#171A21" stroke-width="1.6" />
			<circle cx="24.4" cy="23.2" r="1.1" fill="#171A21" />
		{:else if name === 'deposit'}
			<circle cx="18" cy="18" r="18" fill="#F4F4F5" />
			<path
				d="M18 10v12M13 16.5 18 22l5-5.5"
				fill="none"
				stroke="#111112"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		{:else if name === 'withdraw'}
			<circle cx="18" cy="18" r="18" fill="#F4F4F5" />
			<path
				d="M18 26V14M13 19.5 18 14l5 5.5"
				fill="none"
				stroke="#111112"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		{:else if name === 'swap'}
			<circle cx="18" cy="18" r="18" fill="#F4F4F5" />
			<path
				d="M12 15h11M20 12l3 3-3 3M24 21H13M16 18l-3 3 3 3"
				fill="none"
				stroke="#111112"
				stroke-width="1.8"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		{:else if name === 'topup'}
			<circle cx="18" cy="18" r="18" fill="#F4F4F5" />
			<path
				d="M18 11v14M11 18h14"
				stroke="#111112"
				stroke-width="2"
				stroke-linecap="round"
			/>
		{:else}
			<circle cx="18" cy="18" r="18" fill="#F4F4F5" />
			<path
				d="M8.5 16.2 18 9.2l9.5 7v10.2a1.4 1.4 0 0 1-1.4 1.4H9.9a1.4 1.4 0 0 1-1.4-1.4V16.2z"
				fill="none"
				stroke="#111112"
				stroke-width="1.8"
				stroke-linejoin="round"
			/>
			<path d="M15 27.8v-6.2h6v6.2" fill="none" stroke="#111112" stroke-width="1.8" />
		{/if}
	</svg>
{/if}
