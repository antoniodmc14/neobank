import { minor, roundRatio } from './money.ts';
import { quantity } from './positions.ts';
import type { AssetSymbol, BankState, Holding, NotificationItem, Transaction } from './types.ts';

const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;

const sparks: Record<AssetSymbol, number[]> = {
	NVDA: [96.03, 98.7, 94.7, 101.36, 100.03, 105.37, 109.37, 106.7, 112.03, 114.7, 113.37, 120.53],
	BTC: [41318.06, 42216.28, 43604.44, 42951.19, 44461.83, 45074.25, 44584.31, 44012.72, 44339.35, 43441.13, 44053.55, 43706.51],
	AAPL: [303.86, 307.31, 305.59, 312.49, 310.77, 315.95, 314.22, 319.4, 317.67, 322.85, 319.4, 321.85],
	ETH: [1224.26, 1253.02, 1236.58, 1281.77, 1269.45, 1306.42, 1318.75, 1298.21, 1312.58, 1326.96, 1318.75, 1334.42],
	USDT: [0.918, 0.921, 0.919, 0.92, 0.922, 0.921, 0.919, 0.92, 0.923, 0.921, 0.92, 0.92],
	USDC: [0.921, 0.92, 0.919, 0.922, 0.92, 0.918, 0.921, 0.919, 0.92, 0.918, 0.919, 0.92],
	SAP: [209.25, 210.14, 205.17, 212.77, 200.06, 192.54, 185.68, 182.37, 185.01, 188.46, 190.99, 189.16],
	CEG: [216.81, 219.62, 222.51, 220.55, 224.29, 221.95, 225.22, 222.51, 221.12, 224.85, 222.51, 224.01],
	INTC: [45.01, 46.74, 46.05, 47.6, 48.82, 49.68, 48.3, 50.32, 49.68, 49.79, 51.56, 51.24],
	TSLA: [311.39, 321.22, 317.95, 327.78, 331.88, 327.78, 335.97, 340.09, 331.15, 341.71, 327.78, 339.03],
	SANDISK: [67.05, 70.77, 68.91, 74.5, 76.36, 79.49, 81.01, 84.55, 81.17, 88.01, 79.49, 83.65],
	ANT: [83.07, 78.07, 86.07, 90.08, 95.74, 88.07, 98.08, 102.09, 95.74, 109.09, 91.96, 106.54],
	SPACEX: [122.5, 119.64, 119.8, 119.09, 117.59, 121.31, 122.85, 118.51, 109.4, 114.16, 114.36, 118.07],
	SOL: [43.86, 45.71, 46.64, 45.1, 47.88, 50.04, 48.8, 52.2, 51.27, 53.74, 52.88, 55.11],
	HYPE: [33.77, 36.24, 35.01, 39.23, 42.31, 40.9, 46.09, 49.08, 45.03, 51.36, 52.68, 54.61],
	AMZN: [208.43, 212.21, 210.32, 215.41, 218.36, 215.17, 220.49, 223.81, 221.79, 228.06, 230.78, 235.09]
};

function holding(
	symbol: AssetSymbol,
	name: string,
	kind: Holding['kind'],
	priceMinor: number,
	change: number,
	valueMinor = 0,
	gainMinor?: number
): Holding {
	const stable = symbol === 'USDT' || symbol === 'USDC';
	const cents = BigInt(valueMinor);
	const price = BigInt(priceMinor);
	const changeBasisPoints = BigInt(Math.round(change * 100));
	return {
		symbol, name, kind, change,
		unitPriceMinor: minor(priceMinor),
		position: valueMinor === 0 ? null : {
			quantity: stable ? quantity(roundRatio(cents * 100n, price), 100n) : quantity(cents, price),
			costBasisMinor: minor(gainMinor === undefined
				? Number(roundRatio(cents * 10_000n, 10_000n + changeBasisPoints))
				: valueMinor - gainMinor),
			returnBasis: gainMinor === undefined ? 'cost' : 'market'
		},
		spark: sparks[symbol]
	};
}

function seedTransactions(): Transaction[] {
	return [
		{
			id: 'tx-nba',
			brand: 'nba',
			title: 'NBA League Pass',
			date: { kind: 'calendar', year: 2025, month: 11, day: 22 },
			amountMinor: minor(1545),
			direction: 'out',
			channel: 'Card',
			status: 'Completed',
			reference: 'NB-220145',
			detail: 'Monthly subscription charged to your virtual card.'
		},
		{
			id: 'tx-hbo',
			brand: 'hbo',
			title: 'HBO MAX',
			date: { kind: 'calendar', year: 2025, month: 11, day: 18 },
			amountMinor: minor(1099),
			direction: 'out',
			channel: 'Card',
			status: 'Completed',
			reference: 'NB-180992',
			detail: 'Streaming renewal settled instantly.'
		},
		{
			id: 'tx-netflix',
			brand: 'netflix',
			title: 'Netflix',
			date: { kind: 'calendar', year: 2025, month: 11, day: 17 },
			amountMinor: minor(1999),
			direction: 'out',
			channel: 'Card',
			status: 'Completed',
			reference: 'NB-171199',
			detail: 'Premium plan billed to card ending 1274.'
		},
		{
			id: 'tx-steam',
			brand: 'steam',
			title: 'Steam',
			date: { kind: 'calendar', year: 2025, month: 11, day: 15 },
			amountMinor: minor(9599),
			direction: 'out',
			channel: 'Card',
			status: 'Completed',
			reference: 'NB-159599',
			detail: 'Wallet top-up on the Steam store.'
		}
	];
}

function seedNotifications(nowMs: number): NotificationItem[] {
	return [
		{
			id: 'nt-nvda',
			title: 'NVDA moved +1,84%',
			body: 'NVIDIA is up in your watchlist this morning.',
			createdAtMs: nowMs - 2 * minute,
			unread: true
		},
		{
			id: 'nt-rent',
			title: 'Pay rent with crypto',
			body: 'Set up a monthly payment. No delays, just smooth settlement.',
			createdAtMs: nowMs - hour,
			unread: true
		},
		{
			id: 'nt-netflix',
			title: 'Netflix',
			body: 'Card payment of € 19.99 completed.',
			createdAtMs: nowMs - 6 * day,
			unread: false
		},
		{
			id: 'nt-power',
			title: 'Spending power ready',
			body: '84.653,22 € is available on your NeoBank card.',
			createdAtMs: nowMs - 7 * day,
			unread: false
		}
	];
}

export function createInitialBank(nowMs: number): BankState {
	return {
		tab: 'home',
		cash: { EUR: minor(4_230_000), USD: minor(428_000) },
		spendingPowerMinor: minor(8_465_322),
		cardSpentMinor: minor(75_600),
		monthlyLimitMinor: minor(100_000),
		cardRevealed: false,
		hideBalances: false,
		applePay: false,
		rent: null,
		subscriptions: [
			{ id: 'sub-nba', brand: 'nba', title: 'NBA League Pass', amountMinor: minor(1545), nextBilling: '22 Dec', active: true },
			{ id: 'sub-hbo', brand: 'hbo', title: 'HBO MAX', amountMinor: minor(1099), nextBilling: '18 Dec', active: true },
			{ id: 'sub-netflix', brand: 'netflix', title: 'Netflix', amountMinor: minor(1999), nextBilling: '17 Dec', active: true }
		],
		holdings: [
			holding('NVDA', 'NVIDIA', 'stock', 12053, -5.72),
			holding('BTC', 'Bitcoin', 'crypto', 4370651, 0.1, 1200000, 263400),
			holding('AAPL', 'Apple', 'stock', 32185, 1.04),
			holding('ETH', 'Ethereum', 'crypto', 133442, 0.48),
			holding('USDT', 'Tether', 'crypto', 92, 0.03, 250000),
			holding('USDC', 'USD Coin', 'crypto', 92, 0.01, 184025),
			holding('SAP', 'SAP', 'stock', 18916, 0.45),
			holding('CEG', 'Constellation Energy', 'stock', 22401, -1.94),
			holding('INTC', 'Intel', 'stock', 5124, -4.91),
			holding('TSLA', 'Tesla', 'stock', 33903, -10.36),
			holding('SANDISK', 'SanDisk', 'stock', 8365, -11.35),
			holding('ANT', 'Anthropic', 'stock', 10654, -8.19, 450000),
			holding('SPACEX', 'SpaceX', 'stock', 11807, -2.89),
			holding('SOL', 'Solana', 'crypto', 5511, 1.24),
			holding('HYPE', 'Hyperliquid', 'crypto', 5461, 2.64, 2000000, 927500),
			holding('AMZN', 'Amazon', 'stock', 23509, 0.29)
		],
		transactions: seedTransactions(),
		notifications: seedNotifications(nowMs),
		overlay: null,
		pulse: 0
	};
}
