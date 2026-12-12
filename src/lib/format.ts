import { minor, roundRatio, type Minor } from './money.ts';
import type { TransactionDate } from './types.ts';

export function round2(value: number): number {
	return Math.round(value * 100) / 100;
}

function grouped(value: number, digits: number): string {
	return new Intl.NumberFormat('de-DE', {
		minimumFractionDigits: digits,
		maximumFractionDigits: digits
	}).format(value);
}

function whole(value: number): boolean {
	return Number.isInteger(round2(value));
}

/** 42.300 € */
export function formatBalance(value: number): string {
	return `${grouped(value, whole(value) ? 0 : 2)} €`;
}

/** € 90,37 or € 107.050 */
export function formatAsset(value: number): string {
	return `€ ${grouped(value, whole(value) ? 0 : 2)}`;
}

/** +1,63 € or -1,63 €. The sign stays on the amount so it does not collide with the euro sign. */
export function formatMove(value: number): string {
	const core = `${grouped(Math.abs(value), whole(value) ? 0 : 2)} €`;
	if (value > 0) return `+${core}`;
	if (value < 0) return `-${core}`;
	return core;
}

export function formatChange(value: number): string {
	const sign = value > 0 ? '+' : '';
	return `${sign}${value.toFixed(2).replace('.', ',')}%`;
}

export function reveal(text: string, hidden: boolean): string {
	return hidden ? '••••••' : text;
}

const wholeEuro = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });

function minorText(amount: Minor, forceDecimals = false) {
	const abs = BigInt(Math.abs(amount));
	const cents = abs % 100n;
	const whole = wholeEuro.format(abs / 100n);
	const fraction = forceDecimals || cents !== 0n ? `,${String(cents).padStart(2, '0')}` : '';
	return `${amount < 0 ? '-' : ''}${whole}${fraction}`;
}

export const formatBalanceMinor = (amount: Minor) => `${minorText(amount)} €`;
export const formatPowerMinor = (amount: Minor) => `${minorText(amount, true)} €`;
export const formatAssetMinor = (amount: Minor) => `€ ${minorText(amount)}`;
export const formatMoveMinor = (amount: Minor) => `${amount > 0 ? '+' : ''}${formatBalanceMinor(amount)}`;
export const formatSpentMinor = (amount: Minor) => `€ ${minorText(amount, true)}`;
export const formatMonthlyMinor = (amount: Minor) => `€${minorText(amount, true)} / mo`;
export const formatTxnMinor = (amount: Minor) => formatSpentMinor(minor(Math.abs(amount)));
export const formatLimitMinor = (amount: Minor) => `€${wholeEuro.format(roundRatio(BigInt(amount), 100n))}`;
export const formatLeftMinor = (amount: Minor) => `€${roundRatio(BigInt(Math.max(0, amount)), 100n)}`;

const dateOptions = { day: 'numeric', month: 'short', year: 'numeric' } as const;
const instantDate = new Intl.DateTimeFormat('en-GB', dateOptions);
const calendarDate = new Intl.DateTimeFormat('en-GB', { ...dateOptions, timeZone: 'UTC' });

export function formatTransactionDate(date: TransactionDate): string {
	const label = date.kind === 'calendar'
		? calendarDate.format(Date.UTC(date.year, date.month - 1, date.day))
		: instantDate.format(date.epochMs);
	return label.replace(/ (\d{4})$/, ', $1');
}

export function formatNotificationAge(createdAtMs: number, nowMs: number): string {
	const minutes = Math.max(0, Math.floor((nowMs - createdAtMs) / 60_000));
	if (minutes === 0) return 'Now';
	if (minutes < 60) return `${minutes}m`;
	if (minutes < 1440) return `${Math.floor(minutes / 60)}h`;
	const days = Math.floor(minutes / 1440);
	return days < 7 ? `${days}d` : `${Math.floor(days / 7)}w`;
}
