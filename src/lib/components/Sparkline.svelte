<script lang="ts">
	let {
		data,
		positive = true,
		width = 112,
		height = 36
	}: {
		data: number[];
		positive?: boolean;
		width?: number;
		height?: number;
	} = $props();

	const line = $derived.by(() => {
		if (data.length < 2) return '';
		const min = Math.min(...data);
		const max = Math.max(...data);
		const span = max - min || 1;
		return data
			.map((value, index) => {
				const x = (index / (data.length - 1)) * width;
				const y = height - ((value - min) / span) * (height - 6) - 3;
				return `${index === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`;
			})
			.join(' ');
	});

	const color = $derived(positive ? '#05AD61' : '#FB7185');
</script>

<svg {width} {height} viewBox="0 0 {width} {height}" fill="none" aria-hidden="true">
	<path d={line} stroke={color} stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
</svg>
