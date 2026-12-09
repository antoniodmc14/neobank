import type { RentAsset } from './types.ts';

declare const denomination: unique symbol;
/** Fiat cents, or hundredths of a token for the rent keypad. */
export type Minor<C extends RentAsset = 'EUR'> = number & { readonly [denomination]: C };

export function isMinor(value: unknown): value is Minor<RentAsset> {
	return typeof value === 'number' && Number.isSafeInteger(value);
}

export function minor<C extends RentAsset = 'EUR'>(value: number): Minor<C> {
	if (!isMinor(value)) throw new RangeError('Amount must be a safe integer in minor units');
	return value as Minor<C>;
}

export function major(value: Minor<RentAsset>) {
	return value / 100;
}

/** Ledger rounding: ties round away from zero. Products are exact before rounding. */
export function roundRatio(numerator: bigint, denominator: bigint): bigint {
	if (denominator <= 0n) throw new RangeError('Denominator must be positive');
	if (numerator < 0n) return -roundRatio(-numerator, denominator);
	return (2n * numerator + denominator) / (2n * denominator);
}

export function parseMinor<C extends RentAsset = 'EUR'>(raw: string): Minor<C> | null {
	if (typeof raw !== 'string') return null;
	const match = /^(\d+)(?:[.,](\d*))?$/.exec(raw);
	if (!match || match[0] !== raw) return null;
	const digits = match[1].replace(/^0+/, '');
	if (digits.length > 14) return null;
	// Use only the first three fractional digits: the third digit determines cent rounding.
	const whole = BigInt(digits) * 100n;
	const fraction = (match[2] ?? '').padEnd(3, '0').slice(0, 3);
	const rounded = Number(whole + roundRatio(BigInt(fraction), 10n));
	return isMinor(rounded) && rounded > 0 ? minor<C>(rounded) : null;
}

export function minorInput(value: Minor<RentAsset>): string {
	const whole = Math.trunc(value / 100);
	const cents = value % 100;
	return cents === 0 ? String(whole) : `${whole},${String(cents).padStart(2, '0').replace(/0$/, '')}`;
}
