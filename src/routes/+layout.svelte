<script lang="ts">
	import '#lib/styles/fonts.css';
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>NeoBank</title>
	<meta
		name="description"
		content="NeoBank is an interactive mobile fintech prototype. Click through balances, cards, and markets — no real money."
	/>
</svelte:head>

<div class="viewport-gate">
	<p class="viewport-gate-message">This project can only be viewed on desktop for now ;)</p>
	<div class="viewport-gate-app">
		{@render children()}
	</div>
</div>

<style>
	.viewport-gate-message {
		display: none;
		box-sizing: border-box;
		min-height: 100dvh;
		margin: 0;
		align-items: center;
		justify-content: center;
		padding: 24px;
		background: #101010;
		color: #f3f3f3;
		font-family: 'Founders Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif;
		font-size: 16px;
		font-weight: 400;
		letter-spacing: 0.01em;
		line-height: 1.4;
		text-align: center;
	}

	@media (max-width: 519px) {
		.viewport-gate {
			min-height: 100dvh;
		}

		.viewport-gate-message {
			display: flex;
		}

		.viewport-gate-app {
			display: none;
		}
	}

	@media (min-width: 520px) {
		.viewport-gate-message {
			display: none;
		}

		/* Restore pre-wrapper height chain: body (100%) → app shell h-full / absolute sheets */
		.viewport-gate {
			height: 100%;
			min-height: 100%;
		}

		/* Drop the extra box from layout so % heights and flex-1 match the old tree */
		.viewport-gate-app {
			display: contents;
		}
	}
</style>
