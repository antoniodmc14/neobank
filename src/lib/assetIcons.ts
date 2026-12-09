import type { AssetSymbol } from '#lib/types';

export const assetIcons: Record<AssetSymbol, { src: string; width: number; height: number }> = {
	NVDA: { src: '/icons/nvda_icon.svg', width: 32, height: 32 },
	AAPL: { src: '/icons/apple_icon.svg', width: 32, height: 32 },
	BTC: { src: '/icons/btc_icon.svg', width: 32, height: 32 },
	USDC: { src: '/icons/usdc_icon.svg', width: 32, height: 32 },
	USDT: { src: '/icons/usdt_icon.svg', width: 32, height: 32 },
	ETH: { src: '/icons/eth_icon.svg', width: 32, height: 32 },
	SAP: { src: '/icons/sap_icon.svg', width: 32, height: 32 },
	CEG: { src: '/icons/ceg_icon.svg', width: 32, height: 32 },
	INTC: { src: '/icons/intel_icon.svg', width: 32, height: 32 },
	TSLA: { src: '/icons/tesla_icon.svg', width: 32, height: 32 },
	SANDISK: { src: '/icons/sandisk_icon.svg', width: 32, height: 32 },
	ANT: { src: '/icons/ant_icon.svg', width: 32, height: 32 },
	SPACEX: { src: '/icons/spacex_icon.svg', width: 32, height: 32 },
	SOL: { src: '/icons/sol_icon.svg', width: 32, height: 32 },
	HYPE: { src: '/icons/hype_icon.svg', width: 32, height: 32 },
	AMZN: { src: '/icons/amazon_icon.svg', width: 32, height: 32 }
};

export function assetSymbolFromBrand(brand: string): AssetSymbol | null {
	const symbol = brand.toUpperCase();
	return Object.hasOwn(assetIcons, symbol) ? symbol as AssetSymbol : null;
}
