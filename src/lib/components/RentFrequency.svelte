<script lang="ts">
	import type { RentFrequency, RentSchedule } from '#lib/types';

	let {
		repeat = $bindable(),
		oncontinue,
		ondismiss
	}: {
		repeat: boolean;
		oncontinue: (schedule: RentSchedule) => void;
		ondismiss: () => void;
	} = $props();

	const options: { id: RentFrequency; label: string }[] = [
		{ id: 'daily', label: 'Daily' },
		{ id: 'monthly', label: 'Monthly' },
		{ id: 'weekly', label: 'Weekly' }
	];

	const STEP = 48;
	const CENTER = 154;
	const SIDE = 107;
	const SLOTS = [-2, -1, 0, 1, 2];
	const ease = cubicBezier(0.22, 0.8, 0.32, 1);

	function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
		const a = (a1: number, a2: number) => 1 - 3 * a2 + 3 * a1;
		const b = (a1: number, a2: number) => 3 * a2 - 6 * a1;
		const c = (a1: number) => 3 * a1;
		const sample = (t: number, a1: number, a2: number) => ((a(a1, a2) * t + b(a1, a2)) * t + c(a1)) * t;
		const slope = (t: number, a1: number, a2: number) => 3 * a(a1, a2) * t * t + 2 * b(a1, a2) * t + c(a1);
		return (x: number) => {
			let t = x;
			for (let i = 0; i < 6; i += 1) {
				const s = slope(t, x1, x2);
				if (Math.abs(s) < 1e-6) break;
				t = Math.min(1, Math.max(0, t - (sample(t, x1, x2) - x) / s));
			}
			return sample(t, y1, y2);
		};
	}

	let learn = $state(false);
	let step = $state<{ kind: 'frequency'; preferredDay: number } | { kind: 'day'; day: number }>({
		kind: 'frequency', preferredDay: 30
	});
	let index = $state(1);
	let offset = $state(0);
	const TAP = 5;

	let originY = 0;
	let pointerY = 0;
	let pressSlot: number | null = null;
	let moved = false;
	let tracking = false;
	let wheel = $state<HTMLDivElement | null>(null);
	let anim = 0;
	let settleTimer = 0;
	let gestureId = 0;
	let blockedGesture = 0;

	const selected = $derived(options[index].id);

	function wrap(value: number) {
		return ((value % options.length) + options.length) % options.length;
	}

	function shift(delta: number) {
		offset += delta;
		while (offset > STEP / 2) {
			offset -= STEP;
			index = wrap(index - 1);
		}
		while (offset < -STEP / 2) {
			offset += STEP;
			index = wrap(index + 1);
		}
	}

	function stopMotion() {
		cancelAnimationFrame(anim);
		clearTimeout(settleTimer);
	}

	function animateBy(distance: number) {
		stopMotion();
		if (distance === 0) return;
		const started = performance.now();
		let applied = 0;
		const frame = (now: number) => {
			const t = Math.min(1, (now - started) / 240);
			const eased = distance * ease(t);
			shift(eased - applied);
			applied = eased;
			if (t < 1) anim = requestAnimationFrame(frame);
			else if (Math.abs(offset) < 0.5) offset = 0;
		};
		anim = requestAnimationFrame(frame);
	}

	function settleSlot(slot: number) {
		const distance = -(slot * STEP + offset);
		if (Math.abs(distance) < 0.5) {
			offset = 0;
			return;
		}
		animateBy(distance);
	}

	function slotFromTarget(target: EventTarget | null) {
		if (!(target instanceof Element)) return null;
		const node = target.closest('[data-slot]');
		if (!node) return null;
		const value = Number(node.getAttribute('data-slot'));
		return Number.isInteger(value) ? value : null;
	}

	function armClickBlock() {
		gestureId += 1;
		const id = gestureId;
		blockedGesture = id;
		requestAnimationFrame(() => {
			requestAnimationFrame(() => {
				if (blockedGesture === id) blockedGesture = 0;
			});
		});
	}

	function choose(slot: number) {
		if (blockedGesture !== 0) return;
		settleSlot(slot);
	}

	function elementScaleY(el: HTMLElement) {
		return el.clientHeight > 0 ? el.getBoundingClientRect().height / el.clientHeight : 1;
	}

	function pointerDown(event: PointerEvent) {
		if (!wheel) return;
		stopMotion();
		tracking = true;
		moved = false;
		originY = event.clientY;
		pointerY = event.clientY;
		pressSlot = slotFromTarget(event.target);
		try {
			wheel.setPointerCapture(event.pointerId);
		} catch {
			/* The pointer can already be gone. Drag still tracks the move events. */
		}
	}

	function pointerMove(event: PointerEvent) {
		if (!tracking || !wheel) return;
		const scale = elementScaleY(wheel);
		if (!moved) {
			if (Math.abs(event.clientY - originY) / scale < TAP) return;
			moved = true;
			shift((event.clientY - originY) / scale);
			pointerY = event.clientY;
			return;
		}
		const dy = (event.clientY - pointerY) / scale;
		pointerY = event.clientY;
		shift(dy);
	}

	function pointerUp(event: PointerEvent) {
		if (!tracking || !wheel) return;
		tracking = false;
		const scale = elementScaleY(wheel);
		try {
			if (wheel.hasPointerCapture(event.pointerId)) wheel.releasePointerCapture(event.pointerId);
		} catch {
			/* Capture was not held. */
		}
		const distance = Math.abs(event.clientY - originY) / scale;
		if (distance < TAP && !moved) {
			armClickBlock();
			if (pressSlot !== null) settleSlot(pressSlot);
			return;
		}
		if (!moved) shift((event.clientY - originY) / scale);
		else if (event.clientY !== pointerY) shift((event.clientY - pointerY) / scale);
		armClickBlock();
		animateBy(-offset);
	}

	function wheelInput(node: HTMLDivElement) {
		const onWheel = (event: WheelEvent) => {
			event.preventDefault();
			const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? node.clientHeight : 1;
			stopMotion();
			shift(-event.deltaY * scale);
			settleTimer = window.setTimeout(() => animateBy(-offset), 80);
		};
		node.addEventListener('wheel', onWheel, { passive: false });
		return {
			destroy() {
				node.removeEventListener('wheel', onWheel);
				cancelAnimationFrame(anim);
				clearTimeout(settleTimer);
			}
		};
	}

	const days = Array.from({ length: 31 }, (_, index) => index + 1);

	function submit() {
		if (!repeat) {
			oncontinue({ repeat: false });
		} else if (step.kind === 'day') {
			oncontinue({ repeat: true, frequency: 'monthly', day: step.day });
		} else if (selected !== 'monthly') {
			oncontinue({ repeat: true, frequency: selected });
		} else {
			step = { kind: 'day', day: step.preferredDay };
		}
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.key !== 'Enter') return;
		if (event.target instanceof HTMLButtonElement) return;
		event.preventDefault();
		submit();
	}
</script>

<svelte:window onkeydown={onkeydown} />

<div class="freq">
	<section class="freq-card" aria-label="Recurring payment">
		<div class="freq-head">
			<p id="freq-repeat-label" class="freq-question" aria-hidden="true">
				Repeat this payment automatically?
			</p>
			<button
				type="button"
				class="freq-switch press"
				role="switch"
				aria-checked={repeat}
				aria-labelledby="freq-repeat-label"
				onclick={() => {
					repeat = !repeat;
					if (!repeat && step.kind === 'day') step = { kind: 'frequency', preferredDay: step.day };
				}}
			>
				<span class="freq-track" class:is-on={repeat}>
					<span class="freq-thumb"></span>
				</span>
			</button>
		</div>

		<p id="freq-step-label" class="freq-hint">
			{step.kind === 'day' ? 'Select day of the month to repeat' : 'Select frequency'}
		</p>
		{#if step.kind === 'day'}
			<div
				class="freq-days"
				role="radiogroup"
				aria-labelledby="freq-step-label"
				tabindex="0"
			>
				{#each days as number (number)}
					<button
						type="button"
						class="freq-day"
						class:is-on={step.day === number}
						role="radio"
						aria-checked={step.day === number}
						onclick={() => {
							if (step.kind === 'day') step.day = number;
						}}
					>
						<span class="freq-day-face"><span class="freq-day-num">{number}</span></span>
					</button>
				{/each}
			</div>
		{:else}
		<div
			class="freq-wheel"
			role="radiogroup"
			aria-label="Select frequency"
			tabindex="0"
			bind:this={wheel}
			use:wheelInput
			onpointerdown={pointerDown}
			onpointermove={pointerMove}
			onpointerup={pointerUp}
			onpointercancel={pointerUp}
		>
			{#each SLOTS as slot (slot)}
				{@const item = options[wrap(index + slot)]}
				{@const y = slot * STEP + offset}
				{@const dist = Math.min(1, Math.abs(y) / STEP)}
				<button
					type="button"
					class="freq-slot"
					class:is-on={Math.abs(y) < STEP / 2}
					data-slot={slot}
					role="radio"
					aria-checked={Math.abs(y) < STEP / 2}
					style:transform="translate(-50%, calc(-50% + {y}px))"
					onclick={() => choose(slot)}
				>
					<span class="freq-pill" style:width="{CENTER - (CENTER - SIDE) * dist}px">{item.label}</span>
				</button>
			{/each}
		</div>
		{/if}

		<div class="freq-footer">
			{#if step.kind !== 'day'}
				<button
					type="button"
					class="freq-learn press"
					aria-expanded={learn}
					onclick={() => (learn = !learn)}
				>
					Learn more about recurring payments
				</button>
				{#if learn}
					<p class="freq-note">
						The schedule is saved in this prototype. No future payments run automatically.
					</p>
				{/if}
			{/if}
			<button type="button" class="freq-go press" onclick={submit}>
				{step.kind === 'day' ? 'Done' : 'Continue'}
			</button>
		</div>
	</section>
	<button type="button" class="freq-dim" aria-label="Back to amount" onclick={ondismiss}></button>
</div>

<style>
	.freq {
		position: absolute;
		inset: 0;
		z-index: 5;
		display: flex;
		flex-direction: column;
		font-family: 'Founders Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif;
		font-weight: 400;
		font-synthesis: none;
	}

	.freq-card {
		display: flex;
		min-height: 0;
		flex: 1 1 auto;
		flex-direction: column;
		align-items: center;
		margin: 0 8px;
		border-radius: 5px;
		background: #f3f3f3;
		padding: 16px 16px 22px;
		color: #101010;
	}

	.freq-head {
		display: flex;
		width: 100%;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.freq-question {
		margin: 0;
		min-width: 0;
		font-size: 12px;
		font-weight: 400;
		letter-spacing: 0.01em;
		line-height: 1;
		white-space: nowrap;
	}

	.freq-switch {
		display: grid;
		width: 44px;
		height: 44px;
		min-width: 44px;
		min-height: 44px;
		flex: none;
		place-items: center;
		border: 0;
		background: transparent;
		padding: 0;
	}

	.freq-track {
		position: relative;
		width: 38px;
		height: 19px;
		border-radius: 999px;
		background: #c8c8c8;
		transition: background-color 240ms cubic-bezier(0.22, 0.8, 0.32, 1);
	}

	.freq-track.is-on {
		background: #101010;
	}

	.freq-thumb {
		position: absolute;
		top: 50%;
		left: 2px;
		width: 14px;
		height: 14px;
		border-radius: 999px;
		background: #f3f3f3;
		transform: translateX(0) translateY(-50%);
		transition: transform 240ms cubic-bezier(0.22, 0.8, 0.32, 1);
	}

	.freq-track.is-on .freq-thumb {
		transform: translateX(20px) translateY(-50%);
	}

	.freq-hint {
		margin: 14px 0 0;
		color: #8e8e93;
		font-size: 12px;
		font-weight: 400;
		letter-spacing: 0.01em;
		line-height: 1;
	}

	.freq-wheel {
		position: relative;
		width: 100%;
		height: 144px;
		margin-top: 12px;
		overflow: hidden;
		touch-action: none;
		user-select: none;
	}

	.freq-slot {
		position: absolute;
		top: 50%;
		left: 50%;
		display: flex;
		height: 48px;
		width: 100%;
		align-items: center;
		justify-content: center;
		border: 0;
		background: transparent;
		padding: 0;
		color: #101010;
		font: inherit;
		font-size: 14px;
		font-weight: 400;
		letter-spacing: 0.01em;
		transition: none;
	}

	.freq-pill {
		display: grid;
		height: 36px;
		place-items: center;
		border-radius: 999px;
		background: #dbdbdb;
		color: #101010;
		transition: none;
	}

	.freq-slot.is-on .freq-pill {
		background: #101010;
		color: #f3f3f3;
		font-weight: 500;
	}

	.freq-days {
		display: grid;
		width: 100%;
		margin-top: 40px;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 6px 8px;
		justify-items: center;
	}

	.freq-day {
		display: grid;
		width: 100%;
		max-width: 32px;
		height: 24px;
		min-width: 0;
		place-items: center;
		border: 0;
		border-radius: 5px;
		background: #ffffff;
		padding: 0;
		color: #101010;
		font: inherit;
		font-size: 12px;
		font-weight: 400;
		letter-spacing: 0.01em;
	}

	.freq-day-face {
		display: grid;
		width: 18px;
		height: 18px;
		max-width: 18px;
		max-height: 18px;
		place-items: center;
		background: transparent;
		color: inherit;
	}

	.freq-day-num {
		display: block;
		line-height: 1;
		transform: translateY(2px);
	}

	.freq-day.is-on {
		background: #101010;
		color: #f3f3f3;
		font-weight: 500;
	}

	.freq-footer {
		display: flex;
		width: 100%;
		flex-direction: column;
		align-items: center;
		gap: 12px;
		margin-top: auto;
	}

	.freq-learn {
		position: relative;
		margin-top: 0;
		border: 0;
		background: transparent;
		padding: 0 8px;
		color: #101010;
		font: inherit;
		font-size: 13px;
		font-weight: 400;
		letter-spacing: 0.01em;
		line-height: 1.2;
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.freq-learn::before {
		content: '';
		position: absolute;
		left: 50%;
		top: 50%;
		width: 100%;
		height: 44px;
		transform: translate(-50%, -50%);
	}

	.freq-note {
		max-width: 260px;
		margin: 0;
		color: #5c5c5c;
		font-size: 12px;
		font-weight: 400;
		letter-spacing: 0.01em;
		line-height: 1.35;
		text-align: center;
	}

	.freq-go {
		width: min(200px, 100%);
		height: 44px;
		flex: none;
		margin-top: 0;
		border: 0;
		border-radius: 999px;
		background: #101010;
		color: #f3f3f3;
		font: inherit;
		font-size: 15px;
		font-weight: 500;
		letter-spacing: 0.01em;
	}

	.freq-dim {
		height: 149px;
		min-height: 149px;
		flex: 0 0 149px;
		border: 0;
		background: rgba(16, 16, 16, 0.42);
		padding: 0;
	}
</style>
