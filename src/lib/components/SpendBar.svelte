<script lang="ts">
	let { spent, limit, color = '#05AD61' }: { spent: number; limit: number; color?: string } = $props();
	const ratio = $derived(Math.min(1, spent / Math.max(limit, 1)));
</script>

<div class="h-[4px] overflow-hidden rounded-full bg-[#3A3A3C]" aria-hidden="true">
	<div class="h-full rounded-full transition-[width] duration-200" style="width: {ratio * 100}%; background: {color}"></div>
</div>
