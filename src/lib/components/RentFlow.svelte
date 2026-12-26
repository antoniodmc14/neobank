<script lang="ts">
	import RentPayees from '#lib/components/RentPayees.svelte';
	import RentSheet from '#lib/components/RentSheet.svelte';
	import type { PayDraft } from '#lib/types';

	let { onclose }: { onclose: () => void } = $props();

	let step = $state<{ kind: 'payees' } | { kind: 'amount'; draft: PayDraft }>({ kind: 'payees' });
</script>

{#if step.kind === 'payees'}
	<RentPayees {onclose} onchoose={(draft) => (step = { kind: 'amount', draft })} />
{:else}
	<RentSheet {onclose} draft={step.draft} onback={() => (step = { kind: 'payees' })} />
{/if}
