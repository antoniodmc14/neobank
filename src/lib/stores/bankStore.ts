import { writable } from 'svelte/store';
import { createInitialBank } from '../bankFixtures.ts';
import { transitionBank, type BankCommand } from '../bankTransition.ts';
import type { Minor } from '../money.ts';
import type { ActionResult, Overlay, PaymentAction, Tab } from '../types.ts';

interface BankDependencies {
	now: () => number;
	id: () => string;
	reference: () => string;
}

const browserDependencies: BankDependencies = {
	now: () => Date.now(),
	id: () => crypto.randomUUID(),
	reference: () => `NB-${Math.floor(100000 + Math.random() * 900000)}`
};

export function createBank(deps: BankDependencies = browserDependencies) {
	let state = createInitialBank(deps.now());
	const store = writable(state);

	function dispatch(action: BankCommand): ActionResult {
		const next = transitionBank(state, action);
		if (next.state !== state) {
			state = next.state;
			store.set(state);
		}
		return next.result;
	}

	return {
		subscribe: store.subscribe,
		setTab: (tab: Tab) => dispatch({ type: 'navigate', tab }),
		open: (overlay: Overlay) => dispatch({ type: 'open', overlay }),
		close: () => dispatch({ type: 'close' }),
		toggleReveal: () => dispatch({ type: 'toggleReveal' }),
		toggleHide: () => dispatch({ type: 'toggleHide' }),
		setLimit: (limitMinor: Minor) => dispatch({ type: 'setLimit', limitMinor }),
		toggleSubscription: (id: string) => dispatch({ type: 'toggleSubscription', id }),
		markRead: (id: string) => dispatch({ type: 'markRead', id }),
		markAllRead: () => dispatch({ type: 'markAllRead' }),
		addToApplePay: () => dispatch({ type: 'addToApplePay' }),
		confirm: (payment: PaymentAction, nowMs = deps.now()) => dispatch({
			type: 'confirm',
			payment,
			context: { nowMs, transactionId: deps.id(), notificationId: deps.id(), reference: deps.reference() }
		})
	};
}

export const bank = createBank();
