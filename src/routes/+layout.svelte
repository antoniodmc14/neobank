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

{@render children()}
