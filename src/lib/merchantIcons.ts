import type { BrandName } from '#lib/types';

export const merchantIcons = {
	nba: '/icons/nba_icon.svg',
	hbo: '/icons/hbo_icon.svg',
	netflix: '/icons/netflix_icon.svg',
	steam: '/icons/steam_icon.svg'
} as const satisfies Partial<Record<BrandName, string>>;

export type MerchantBrand = keyof typeof merchantIcons;

export function merchantIconFor(brand: MerchantBrand): string;
export function merchantIconFor(brand: BrandName): string | undefined;
export function merchantIconFor(brand: BrandName): string | undefined {
	return merchantIcons[brand as MerchantBrand];
}
