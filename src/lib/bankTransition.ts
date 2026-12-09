import { isMinor, minor, roundRatio, type Minor } from './money.ts';
import { buyPosition, debitPosition } from './positions.ts';
import { rentAssets, rentAvailableMinor, rentEuro } from './rentFunding.ts';
import type { ActionResult, BankAction, BankState, PaymentAction, RentPlan, RentSchedule, Transaction } from './types.ts';

const maximumMinor = 100_000_000;
const limitMinMinor = 25_000;
const limitMaxMinor = 500_000;

/** Snapshot all external inputs in the store adapter to keep transitions replayable. */
export interface ActivityContext {
	nowMs: number;
	transactionId: string;
	notificationId: string;
	reference: string;
}

export interface Transition {
	state: BankState;
	result: ActionResult;
}

export type BankCommand =
	| Exclude<BankAction, { type: 'confirm' }>
	| (Extract<BankAction, { type: 'confirm' }> & { context: ActivityContext });

const accepted = (state: BankState): Transition => ({ state, result: { ok: true } });
const rejected = (state: BankState, error: string): Transition => ({ state, result: { ok: false, error } });

function postActivity(
	state: BankState,
	patch: Partial<BankState>,
	entry: Omit<Transaction, 'id' | 'reference' | 'status' | 'date'>,
	context: ActivityContext
): Transition {
	const transaction: Transaction = {
		...entry,
		id: context.transactionId,
		reference: context.reference,
		status: 'Completed',
		date: { kind: 'instant', epochMs: context.nowMs }
	};
	return accepted({
		...state,
		...patch,
		transactions: [transaction, ...state.transactions].slice(0, 40),
		notifications: [{
			id: context.notificationId,
			title: entry.title,
			body: entry.detail,
			createdAtMs: context.nowMs,
			unread: true
		}, ...state.notifications].slice(0, 16),
		pulse: state.pulse + 1
	});
}

function spendEuro(state: BankState, amountMinor: Minor) {
	return {
		cash: { ...state.cash, EUR: minor(state.cash.EUR - amountMinor) },
		spendingPowerMinor: minor(Math.max(0, state.spendingPowerMinor - amountMinor))
	};
}

function validSchedule(schedule: RentSchedule): boolean {
	if (schedule?.repeat === false) return true;
	if (schedule?.repeat !== true) return false;
	switch (schedule.frequency) {
		case 'daily':
		case 'weekly': return true;
		case 'monthly': return Number.isInteger(schedule.day) && schedule.day >= 1 && schedule.day <= 31;
		default: return false;
	}
}

function confirm(state: BankState, payment: PaymentAction, context: ActivityContext): Transition {
	const amountMinor = payment.kind === 'rent' ? payment.payment?.debit?.amountMinor : payment.amountMinor;
	if (!isMinor(amountMinor) || amountMinor <= 0) return rejected(state, 'Enter a valid amount');

	if (payment.kind === 'rent') {
		const { debit, payee, schedule, expiresAt } = payment.payment;
		if (!Number.isFinite(expiresAt) || context.nowMs >= expiresAt) return rejected(state, 'Quote expired. Refresh to pay.');
		if (!rentAssets.some(({ id }) => id === debit.asset)) return rejected(state, 'Select a funding asset');
		if (!payee?.id || typeof payee.name !== 'string' || !payee.name.trim()) return rejected(state, 'Select a payee');
		if (!validSchedule(schedule)) return rejected(state, 'Select a valid payment schedule');
		const euroMinor = rentEuro(debit);
		if (euroMinor > maximumMinor) return rejected(state, 'Maximum is 1.000.000 €');
		if (debit.amountMinor > rentAvailableMinor(state, debit.asset)) {
			return rejected(state, `Insufficient ${debit.asset} balance`);
		}

		let patch: Partial<BankState>;
		switch (debit.asset) {
			case 'EUR':
				patch = spendEuro(state, debit.amountMinor);
				break;
			case 'USD':
				patch = { cash: { ...state.cash, USD: minor<'USD'>(state.cash.USD - debit.amountMinor) } };
				break;
			case 'USDC':
			case 'USDT':
				patch = {
					holdings: state.holdings.map((holding) => holding.symbol === debit.asset && holding.position
						? { ...holding, position: debitPosition(holding.position, debit.amountMinor) }
						: holding)
				};
				break;
		}

		const rent: RentPlan = { debit: { ...debit }, payee: { ...payee }, schedule: { ...schedule } };
		return postActivity(state, { ...patch, rent }, {
			brand: 'rent',
			title: 'Rent payment',
			amountMinor: euroMinor,
			direction: 'out',
			channel: 'Account',
			detail: `Paid ${payee.name} in ${debit.asset}.${schedule.repeat ? ' Recurrence saved for this demo only.' : ''}`,
			rent
		}, context);
	}

	if (amountMinor > maximumMinor) return rejected(state, 'Maximum is 1.000.000 €');
	if (payment.kind === 'topup' || payment.kind === 'add') {
		const topup = payment.kind === 'topup';
		return postActivity(state, {
			spendingPowerMinor: minor(state.spendingPowerMinor + payment.amountMinor),
			...(topup ? {} : { cash: { ...state.cash, EUR: minor(state.cash.EUR + payment.amountMinor) } })
		}, {
			brand: topup ? 'topup' : 'deposit',
			title: topup ? 'Card top up' : 'Added money',
			amountMinor: payment.amountMinor,
			direction: 'in',
			channel: topup ? 'Card' : 'Account',
			detail: topup ? 'Spending power increased on your virtual card.' : 'Euro transfer landed in your NeoBank balance.'
		}, context);
	}

	if (payment.amountMinor > state.cash.EUR) return rejected(state, 'Amount exceeds your euro balance');
	const paid = spendEuro(state, payment.amountMinor);
	if (payment.kind === 'withdraw') {
		return postActivity(state, paid, {
			brand: 'withdraw',
			title: 'Withdrawal',
			amountMinor: payment.amountMinor,
			direction: 'out',
			channel: 'Account',
			detail: 'Euros sent out of your NeoBank balance.'
		}, context);
	}

	if (payment.kind === 'buy' || payment.kind === 'swap') {
		const holding = state.holdings.find((item) => item.symbol === payment.symbol);
		if (!holding || holding.unitPriceMinor <= 0) return rejected(state, 'Asset price unavailable');
		const position = buyPosition(holding, payment.amountMinor);
		return postActivity(state, {
			...paid,
			holdings: state.holdings.map((item) => item === holding ? { ...item, position } : item)
		}, {
			brand: payment.symbol.toLowerCase() as Lowercase<typeof payment.symbol>,
			title: payment.kind === 'swap' ? `Swap to ${payment.symbol}` : `Bought ${payment.symbol}`,
			amountMinor: payment.amountMinor,
			direction: 'out',
			channel: 'Market',
			detail: `Converted euros into ${payment.symbol} at the demo rate.`
		}, context);
	}

	return rejected(state, 'Unsupported action');
}

export function transitionBank(state: BankState, action: BankCommand): Transition {
	switch (action.type) {
		case 'confirm': return confirm(state, action.payment, action.context);
		case 'navigate': return accepted({ ...state, tab: action.tab, overlay: null });
		case 'open': return accepted({ ...state, overlay: action.overlay });
		case 'close': return accepted({ ...state, overlay: null });
		case 'toggleReveal': return accepted({ ...state, cardRevealed: !state.cardRevealed });
		case 'toggleHide': return accepted({ ...state, hideBalances: !state.hideBalances });
		case 'setLimit': {
			if (!isMinor(action.limitMinor)) return rejected(state, 'Enter a valid limit');
			const clamped = Math.min(limitMaxMinor, Math.max(limitMinMinor, action.limitMinor));
			return accepted({ ...state, monthlyLimitMinor: minor(Number(roundRatio(BigInt(clamped), 100n)) * 100) });
		}
		case 'toggleFavourite': return accepted({
			...state,
			favourites: state.favourites.includes(action.brand)
				? state.favourites.filter((brand) => brand !== action.brand)
				: [...state.favourites, action.brand]
		});
		case 'markRead': return accepted({
			...state,
			notifications: state.notifications.map((item) => item.id === action.id ? { ...item, unread: false } : item)
		});
		case 'markAllRead': return accepted({
			...state,
			notifications: state.notifications.map((item) => ({ ...item, unread: false }))
		});
		case 'addToApplePay': return accepted({ ...state, applePay: true });
	}
}
