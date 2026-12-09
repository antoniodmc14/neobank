import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialBank } from '../src/lib/bankFixtures.ts';
import { transitionBank } from '../src/lib/bankTransition.ts';
import {
	formatBalanceMinor, formatNotificationAge, formatTransactionDate
} from '../src/lib/format.ts';
import { minor, minorInput, parseMinor, roundRatio } from '../src/lib/money.ts';
import { marketValueMinor, quantity } from '../src/lib/positions.ts';
import { rentAvailableMinor, rentDebit, rentEuro, rentFromEuro } from '../src/lib/rentFunding.ts';
import { createBank } from '../src/lib/stores/bankStore.ts';

const nowMs = Date.UTC(2026, 11, 8, 12);
const context = { nowMs, transactionId: 'tx-new', notificationId: 'notice-new', reference: 'NB-123456' };
const payee = { id: 'rent-guy', name: 'Rent Guy', icon: 'bank', destination: '5538', mask: '••••', digits: '5538' };
const monthly = { repeat: true, frequency: 'monthly', day: 15 };
const business = (state, payment) => transitionBank(state, { type: 'confirm', payment, context });
const getHolding = (state, symbol) => state.holdings.find((holding) => holding.symbol === symbol);

test('decimal input is exact, locale-aware, rounded once, and never accepts notation', () => {
	for (const [text, cents] of [
		['0,01', 1], ['0.1', 10], ['00,010', 1], ['1.005', 101], ['2.675', 268],
		['9,999', 1000], ['1,', 100], ['000050', 5000], ['90071992547409,91', Number.MAX_SAFE_INTEGER]
	]) assert.equal(parseMinor(text), cents, text);

	for (const text of [
		'', '0', '-1', '+1', '0,0049', 'NaN', 'Infinity', '1e3', '1E+3', '0x10', '1.000,23',
		'1\n', ' 12', '12 ', '90071992547409,92', '90071992547409,915'
	]) assert.equal(parseMinor(text), null, text);

	assert.equal(roundRatio(-5n, 2n), -3n);
	assert.equal(minorInput(minor(120)), '1,2');
	assert.equal(minorInput(minor(105)), '1,05');
	assert.equal(formatBalanceMinor(minor(Number.MAX_SAFE_INTEGER)), '90.071.992.547.409,91 €');
});

test('FX rounds one exact ratio and preserves the prototype EUR and USD-family rates', () => {
	assert.equal(rentEuro(rentDebit('USD', minor(1250))), 1156);
	assert.equal(rentEuro(rentDebit('EUR', minor(1250))), 1250);
	const debit = rentFromEuro('USDC', minor(5000));
	assert.deepEqual(debit, { asset: 'USDC', amountMinor: 5409 });
	assert.equal(rentEuro(debit), 5000);
});

test('replaying a transition with supplied time and identities is deterministic', () => {
	const state = createInitialBank(nowMs);
	const before = structuredClone(state);
	const action = { kind: 'topup', amountMinor: minor(101) };
	const first = business(state, action);
	assert.deepEqual(first, business(state, action));
	assert.deepEqual(state, before);
	assert.equal(first.state.spendingPowerMinor, 8_465_423);
	assert.equal(first.state.cash, state.cash);
	assert.deepEqual(first.state.transactions[0].date, { kind: 'instant', epochMs: nowMs });
	assert.equal(first.state.transactions[0].id, context.transactionId);
	assert.equal(first.state.transactions[0].reference, context.reference);
	assert.equal(first.state.notifications[0].id, context.notificationId);
	assert.equal(first.state.notifications[0].createdAtMs, nowMs);
	assert.equal(formatNotificationAge(nowMs, nowMs), 'Now');
	assert.equal(formatNotificationAge(state.notifications[0].createdAtMs, nowMs), '2m');
	assert.equal(formatTransactionDate(state.transactions[0].date), '22 Nov, 2025');
});

test('invalid submissions and business-rule rejections return the original state', () => {
	const state = createInitialBank(nowMs);
	for (const amountMinor of ['1e3', NaN, Infinity, -Infinity, 0, -1, 0.1, Number.MAX_SAFE_INTEGER + 1]) {
		const result = business(state, { kind: 'topup', amountMinor });
		assert.equal(result.state, state);
		assert.deepEqual(result.result, { ok: false, error: 'Enter a valid amount' });
	}
	const excessive = business(state, { kind: 'buy', symbol: 'NVDA', amountMinor: minor(state.cash.EUR + 1) });
	assert.equal(excessive.state, state);
	assert.deepEqual(excessive.result, { ok: false, error: 'Amount exceeds your euro balance' });
	const cap = business(state, { kind: 'topup', amountMinor: minor(100_000_001) });
	assert.equal(cap.state, state);
	assert.equal(cap.result.ok, false);
});

test('buy posts the exact lot, leaves the quote unchanged, and conserves cash plus market value', () => {
	const seed = createInitialBank(nowMs);
	const initialValue = seed.holdings.reduce((sum, item) => sum + marketValueMinor(item), seed.cash.EUR);
	assert.equal(initialValue, 8_314_025);
	assert.equal(getHolding(seed, 'NVDA').position, null);
	const after = business(seed, { kind: 'buy', symbol: 'NVDA', amountMinor: minor(10_001) }).state;
	const next = business(after, { kind: 'buy', symbol: 'NVDA', amountMinor: minor(1) }).state;
	const holding = getHolding(next, 'NVDA');
	assert.deepEqual(holding.position.quantity, quantity(10_002n, 12_053n));
	assert.equal(holding.unitPriceMinor, 12_053);
	assert.equal(holding.position.costBasisMinor, 10_002);
	assert.equal(marketValueMinor(holding), 10_002);
	assert.equal(next.cash.EUR, seed.cash.EUR - 10_002);
	assert.equal(next.holdings.reduce((sum, item) => sum + marketValueMinor(item), next.cash.EUR), initialValue);
});

test('rent charges only the chosen asset and saves the payee and monthly day', () => {
	const assets = ['EUR', 'USD', 'USDC', 'USDT'];
	for (const asset of assets) {
		const seed = createInitialBank(nowMs);
		const debit = rentDebit(asset, minor(1250));
		const { state, result } = business(seed, { kind: 'rent', payment: { debit, payee, schedule: monthly, expiresAt: nowMs + 1 } });
		assert.equal(result.ok, true, asset);
		for (const other of assets) {
			assert.equal(rentAvailableMinor(state, other), rentAvailableMinor(seed, other) - (other === asset ? 1250 : 0));
		}
		assert.deepEqual(state.rent, { debit, payee, schedule: monthly });
		assert.deepEqual(state.transactions[0].rent, state.rent);
		assert.equal(state.transactions[0].amountMinor, asset === 'EUR' ? 1250 : 1156);
		if (asset === 'USDC' || asset === 'USDT') {
			const before = getHolding(seed, asset);
			const after = getHolding(state, asset);
			assert.equal(after.unitPriceMinor, before.unitPriceMinor);
			assert.ok(after.position.costBasisMinor < before.position.costBasisMinor);
		}
	}
});

test('rent rejects expired quotes, invalid schedule days and insufficient funding without posting', () => {
	const state = createInitialBank(nowMs);
	const debit = rentDebit('USDC', minor(500));
	const payment = { debit, payee, schedule: monthly, expiresAt: nowMs + 100 };
	for (const [patch, error] of [
		[{ expiresAt: nowMs }, 'Quote expired. Refresh to pay.'],
		[{ schedule: { ...monthly, day: 32 } }, 'Select a valid payment schedule'],
		[{ debit: rentDebit('USDC', minor(rentAvailableMinor(state, 'USDC') + 1)) }, 'Insufficient USDC balance']
	]) {
		const attempted = business(state, { kind: 'rent', payment: { ...payment, ...patch } });
		assert.equal(attempted.state, state);
		assert.deepEqual(attempted.result, { ok: false, error });
	}
	const drain = rentDebit('USDC', rentAvailableMinor(state, 'USDC'));
	const settled = business(state, { kind: 'rent', payment: { ...payment, debit: drain, schedule: { repeat: false } } });
	assert.equal(settled.result.ok, true);
	assert.equal(getHolding(settled.state, 'USDC').position, null);
});

test('navigation clears overlays and limits update in whole euros', () => {
	const seed = createInitialBank(nowMs);
	const open = transitionBank(seed, { type: 'open', overlay: { kind: 'limits' } }).state;
	assert.equal(open.overlay.kind, 'limits');
	const adjusted = transitionBank(open, { type: 'setLimit', limitMinor: minor(150_050) }).state;
	assert.equal(adjusted.monthlyLimitMinor, 150_100);
	const navigated = transitionBank(adjusted, { type: 'navigate', tab: 'wallet' }).state;
	assert.equal(navigated.overlay, null);
	assert.equal(navigated.tab, 'wallet');
	assert.equal(navigated.monthlyLimitMinor, 150_100);
});

test('store uses an injected clock and generator, and does not publish rejected transitions', () => {
	let serial = 0;
	const bank = createBank({ now: () => nowMs, id: () => `test-${++serial}`, reference: () => 'NB-fixed' });
	const published = [];
	const unsubscribe = bank.subscribe((state) => published.push(state));
	assert.equal(bank.confirm({ kind: 'topup', amountMinor: minor(0) }).ok, false);
	assert.equal(published.length, 1);
	assert.equal(bank.confirm({ kind: 'topup', amountMinor: minor(1) }).ok, true);
	assert.equal(published.length, 2);
	assert.match(published.at(-1).transactions[0].id, /^test-\d+$/);
	assert.equal(published.at(-1).transactions[0].reference, 'NB-fixed');
	assert.deepEqual(published.at(-1).transactions[0].date, { kind: 'instant', epochMs: nowMs });
	unsubscribe();
});
