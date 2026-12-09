import { minor, roundRatio, type Minor } from './money.ts';
import type { AssetQuantity, Holding, Position } from './types.ts';

function gcd(a: bigint, b: bigint): bigint {
	while (b !== 0n) [a, b] = [b, a % b];
	return a;
}

export function quantity(numerator: bigint, denominator: bigint): AssetQuantity {
	if (numerator < 0n || denominator <= 0n) throw new RangeError('Invalid asset quantity');
	const divisor = gcd(numerator, denominator);
	return { numerator: numerator / divisor, denominator: denominator / divisor };
}

export function ownedUnits(holding: Holding | undefined): number {
	const held = holding?.position?.quantity;
	return held ? Number(held.numerator) / Number(held.denominator) : 0;
}

export function marketValueMinor(holding: Holding): Minor {
	const held = holding.position?.quantity;
	return minor(held ? Number(roundRatio(held.numerator * BigInt(holding.unitPriceMinor), held.denominator)) : 0);
}

export function buyPosition(holding: Holding, amountMinor: Minor): Position {
	const existing = holding.position;
	const previous = existing?.quantity ?? quantity(0n, 1n);
	const price = BigInt(holding.unitPriceMinor);
	return {
		quantity: quantity(previous.numerator * price + BigInt(amountMinor) * previous.denominator, previous.denominator * price),
		costBasisMinor: minor((existing?.costBasisMinor ?? 0) + amountMinor),
		returnBasis: existing?.returnBasis ?? 'cost'
	};
}

export function debitPosition(position: Position, hundredths: Minor<'USDC' | 'USDT'>): Position | null {
	const { numerator, denominator } = position.quantity;
	const remaining = numerator * 100n - BigInt(hundredths) * denominator;
	if (remaining < 0n) throw new RangeError('Insufficient asset quantity');
	if (remaining === 0n) return null;
	return {
		...position,
		quantity: quantity(remaining, denominator * 100n),
		costBasisMinor: minor(Number(roundRatio(BigInt(position.costBasisMinor) * remaining, numerator * 100n)))
	};
}
