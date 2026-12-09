<script lang="ts">
	import Check from 'lucide-svelte/icons/check';
	import Copy from 'lucide-svelte/icons/copy';

	let { value, label, size = 14 }: { value: string; label: string; size?: number } = $props();

	let copied = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;

	async function copy() {
		try {
			await navigator.clipboard.writeText(value);
		} catch {
			const field = document.createElement('textarea');
			field.value = value;
			field.setAttribute('readonly', '');
			field.style.position = 'fixed';
			field.style.left = '-9999px';
			document.body.appendChild(field);
			field.select();
			document.execCommand('copy');
			field.remove();
		}
		copied = true;
		clearTimeout(timer);
		timer = setTimeout(() => {
			copied = false;
		}, 1400);
	}
</script>

<button
	type="button"
	class="press relative grid h-6 w-6 place-items-center rounded-full text-[#A1A1AA] before:absolute before:left-1/2 before:top-1/2 before:h-11 before:w-11 before:-translate-x-1/2 before:-translate-y-1/2 before:content-['']"
	aria-label={copied ? `${label} copied` : `Copy ${label}`}
	onclick={copy}
>
	{#if copied}
		<Check size={size} strokeWidth={2.6} class="text-[#05AD61]" />
	{:else}
		<Copy size={size} strokeWidth={2} />
	{/if}
</button>
