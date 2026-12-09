<script lang="ts">
	import { assetIcons } from '#lib/assetIcons';
	import type { AssetSymbol } from '#lib/types';

	let { symbol, size = 32 }: { symbol: AssetSymbol; size?: number } = $props();

	const icon = $derived(assetIcons[symbol]);
</script>

<span class="grid shrink-0 place-items-center" style:width="{size}px" style:height="{size}px">
	<img
		src={icon.src}
		alt=""
		width={size}
		height={size}
		class="block h-full w-full"
		draggable="false"
	/>
</span>
