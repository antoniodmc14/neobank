import type { Minor } from './money.ts';

export type Tab = 'home' | 'cards' | 'wallet';

export type AssetSymbol =
	| 'NVDA'
	| 'BTC'
	| 'AAPL'
	| 'ETH'
	| 'USDT'
	| 'USDC'
	| 'SAP'
	| 'CEG'
	| 'INTC'
	| 'TSLA'
	| 'SANDISK'
	| 'ANT'
	| 'SPACEX'
	| 'SOL'
	| 'HYPE'
	| 'AMZN';

export type BrandName =
	| Lowercase<AssetSymbol>
	| 'nba'
	| 'hbo'
	| 'netflix'
	| 'steam'
	| 'neobank'
	| 'mastercard'
	| 'apple'
	| 'deposit'
	| 'withdraw'
	| 'swap'
	| 'topup'
	| 'rent';

/** A recurring card payment the user can pause or resume. Display-only: never moves money. */
export type Subscription = {
	id: string;
	brand: 'nba' | 'hbo' | 'netflix';
	title: string;
	/** Monthly price in euro minor units. */
	amountMinor: Minor;
	/** Human-readable next billing date, e.g. `22 Dec`. */
	nextBilling: string;
	active: boolean;
};

export type Overlay =
	| { kind: 'add' | 'withdraw' | 'swap' | 'topup' | 'rent' | 'limits' | 'notifications' | 'settings' | 'details' | 'apple' | 'subscriptions' }
	| { kind: 'buy'; symbol: AssetSymbol }
	| { kind: 'receipt'; id: string }
	/** `portfolio` = opened from a held position in Wallet; omitted/`market` = general market list. */
	| { kind: 'holding'; symbol: AssetSymbol; source?: 'market' | 'portfolio' };

export interface AssetQuantity {
	readonly numerator: bigint;
	readonly denominator: bigint;
}

export interface Position {
	quantity: AssetQuantity;
	costBasisMinor: Minor;
	/** Preserve the seeded BTC/HYPE percentage convention; other returns use cost basis. */
	returnBasis: 'cost' | 'market';
}

export interface Holding {
	symbol: AssetSymbol;
	name: string;
	kind: 'stock' | 'crypto';
	unitPriceMinor: Minor;
	position: Position | null;
	change: number;
	/** Historical chart samples in EUR major units, never used to settle the ledger. */
	spark: number[];
}

export type TransactionDate =
	| { kind: 'calendar'; year: number; month: number; day: number }
	| { kind: 'instant'; epochMs: number };

export interface Transaction {
	id: string;
	brand: BrandName;
	title: string;
	date: TransactionDate;
	amountMinor: Minor;
	direction: 'in' | 'out';
	channel: 'Card' | 'Account' | 'Market';
	status: 'Completed';
	reference: string;
	detail: string;
	rent?: RentPlan;
}

export interface NotificationItem {
	id: string;
	title: string;
	body: string;
	createdAtMs: number;
	unread: boolean;
}

export type RentFrequency = 'daily' | 'monthly' | 'weekly';
export type RentAsset = 'EUR' | 'USD' | 'USDC' | 'USDT';
export type RentSchedule =
	| { repeat: false }
	| { repeat: true; frequency: 'daily' | 'weekly' }
	| { repeat: true; frequency: 'monthly'; day: number };

export interface RentPayee {
	id: string;
	name: string;
	icon: 'bank' | 'mail' | 'any';
	mask: string;
	digits: string;
	destination: string;
}

export interface PayDraft {
	payee: RentPayee;
	asset: RentAsset;
}

export type RentDebit = {
	[C in RentAsset]: { asset: C; amountMinor: Minor<C> }
}[RentAsset];

export interface RentPlan {
	debit: RentDebit;
	payee: RentPayee;
	schedule: RentSchedule;
}

export interface RentPayment extends RentPlan {
	expiresAt: number;
}

export interface BankState {
	tab: Tab;
	cash: { EUR: Minor<'EUR'>; USD: Minor<'USD'> };
	spendingPowerMinor: Minor;
	cardSpentMinor: Minor;
	monthlyLimitMinor: Minor;
	cardRevealed: boolean;
	hideBalances: boolean;
	applePay: boolean;
	rent: RentPlan | null;
	subscriptions: Subscription[];
	holdings: Holding[];
	transactions: Transaction[];
	notifications: NotificationItem[];
	overlay: Overlay | null;
	pulse: number;
}

export type ActionResult = { ok: true } | { ok: false; error: string };

export type PaymentAction =
	| { kind: 'rent'; payment: RentPayment }
	| { kind: 'buy' | 'swap'; amountMinor: Minor; symbol: AssetSymbol }
	| { kind: 'topup' | 'add' | 'withdraw'; amountMinor: Minor };

export type BankAction =
	| { type: 'confirm'; payment: PaymentAction }
	| { type: 'navigate'; tab: Tab }
	| { type: 'open'; overlay: Overlay }
	| { type: 'close' | 'toggleReveal' | 'toggleHide' | 'markAllRead' | 'addToApplePay' }
	| { type: 'setLimit'; limitMinor: Minor }
	| { type: 'toggleSubscription'; id: string }
	| { type: 'markRead'; id: string };
