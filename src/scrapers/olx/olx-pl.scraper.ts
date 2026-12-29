import { Browser, Page } from 'playwright';
import { SearchFilters } from '../../core/types.js';
import { BaseOlxScraper } from './base-olx.scraper.js';

export class OLXPLScraper extends BaseOlxScraper {
  constructor(browser: Browser) {
    super('olx.pl', browser);
  }

  protected override buildSearchUrl(filters: SearchFilters): string {
    const url = new URL(super.buildSearchUrl(filters));
    if (filters.shippingOnly) {
      url.searchParams.set('courier', '1');
    }
    return url.href;
  }

  protected override readShippingByUrl(page: Page): Promise<Record<string, boolean>> {
    return page.$eval('#olx-init-config', extractShippingByUrl).catch(() => ({}));
  }
}

interface ShippingAd {
  readonly url?: unknown;
  readonly delivery?: { readonly rock?: { readonly active?: unknown } };
}

interface ShippingState {
  readonly ad?: { readonly ad?: ShippingAd };
  readonly listing?: { readonly listing?: { readonly ads?: ShippingAd[] } };
}

// OLX embeds the shipping flag as JSON inside a JSON-encoded string. Reading
// the script text works even when OLX removes the global after hydration.
const extractShippingByUrl = (script: Element): Record<string, boolean> => {
  const stateLiteral = script.textContent?.match(
    /^\s*window\.__PRERENDERED_STATE__\s*=\s*(".*");\s*$/m
  )?.[1];
  if (!stateLiteral) return {};

  const state = JSON.parse(JSON.parse(stateLiteral)) as ShippingState | null;
  const ads = state?.listing?.listing?.ads;
  const shippingByUrl: Record<string, boolean> = {};
  for (const ad of Array.isArray(ads) ? ads : [state?.ad?.ad]) {
    const active = ad?.delivery?.rock?.active;
    if (typeof active !== 'boolean' || typeof ad?.url !== 'string' || !URL.canParse(ad.url)) {
      continue;
    }

    const url = new URL(ad.url);
    shippingByUrl[`${url.origin}${url.pathname}`] = active;
  }
  return shippingByUrl;
};
