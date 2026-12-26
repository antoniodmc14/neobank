import { major, minor, roundRatio, type Minor } from './money.ts';
import { ownedUnits } from './positions.ts';
import type { BankState, RentAsset, RentDebit } from './types.ts';

/** Prototype quote, fixed to the original 3 Dec 2026 fixture. */
const quoteScale = 10_000n;
const eurPerUsd = 9244n;

export const rentAssetInfo = {
	USD: { id: 'USD', label: 'USD', src: '/icons/dollars_icon.svg' },
	USDC: { id: 'USDC', label: 'USDC', src: '/icons/usdc_icon.svg' },
	USDT: { id: 'USDT', label: 'USDT', src: '/icons/usdt_icon.svg' },
	EUR: { id: 'EUR', label: 'Euros', src: '/icons/euro_icon.svg' }
} as const satisfies { [A in RentAsset]: { id: A; label: string; src: string } };

export const rentAssets = Object.values(rentAssetInfo);

const scaledRate = (asset: RentAsset) => asset === 'EUR' ? quoteScale : eurPerUsd;

export function rentRate(asset: RentAsset) {
	return Number(scaledRate(asset)) / Number(quoteScale);
}

export function rentBalance(state: BankState, asset: RentAsset): number {
	if (asset === 'EUR' || asset === 'USD') return major(state.cash[asset]);
	return ownedUnits(state.holdings.find((holding) => holding.symbol === asset));
}

export function rentAvailableMinor(state: BankState, asset: RentAsset, percent = 100): Minor<RentAsset> {
	const numerator = BigInt(percent);
	if (asset === 'EUR' || asset === 'USD') {
		return minor(Number(BigInt(state.cash[asset]) * numerator / 100n));
	}
	const held = state.holdings.find((holding) => holding.symbol === asset)?.position?.quantity;
	return minor(held ? Number(held.numerator * numerator / held.denominator) : 0);
}

export function rentDebit(asset: RentAsset, amountMinor: Minor<RentAsset>): RentDebit {
	switch (asset) {
		case 'EUR': return { asset, amountMinor: minor<'EUR'>(amountMinor) };
		case 'USD': return { asset, amountMinor: minor<'USD'>(amountMinor) };
		case 'USDC': return { asset, amountMinor: minor<'USDC'>(amountMinor) };
		case 'USDT': return { asset, amountMinor: minor<'USDT'>(amountMinor) };
	}
}

export function rentFromEuro(asset: RentAsset, euroMinor: Minor<'EUR'>): RentDebit {
	return rentDebit(asset, minor(Number(roundRatio(BigInt(euroMinor) * quoteScale, scaledRate(asset)))));
}

export function rentEuro(debit: RentDebit): Minor<'EUR'> {
	return minor(Number(roundRatio(BigInt(debit.amountMinor) * scaledRate(debit.asset), quoteScale)));
}

/** EUR cash plus USD cash converted at the prototype quote. */
export function cashEuroMinor(state: BankState): Minor<'EUR'> {
	return minor(state.cash.EUR + rentEuro(rentDebit('USD', state.cash.USD)));
}
