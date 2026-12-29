import { Browser, Response } from 'playwright';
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

  protected override async readShippingByUrl(
    response: Response | null
  ): Promise<Record<string, boolean>> {
    if (!response) return {};
    return response
      .text()
      .then(extractShippingByUrl)
      .catch(() => ({}));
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

// OLX deletes the prerendered state and its script from the hydrated page.
// The navigation response still contains the original JSON-encoded string.
const extractShippingByUrl = (html: string): Record<string, boolean> => {
  const config = html.match(
    /<script\b[^>]*\sid=["']olx-init-config["'][^>]*>([\s\S]*?)<\/script>/
  )?.[1];
  const stateLiteral = config?.match(/^\s*window\.__PRERENDERED_STATE__\s*=\s*(".*");\s*$/m)?.[1];
  if (!stateLiteral) return {};

  const state = JSON.parse(JSON.parse(stateLiteral)) as ShippingState | null;
  const ads = state?.listing?.listing?.ads;
  const shippingByUrl: Record<string, boolean> = {};
  for (const ad of Array.isArray(ads) ? ads : [state?.ad?.ad]) {
    const active = ad?.delivery?.rock?.active;
    if (typeof active !== 'boolean' || typeof ad?.url !== 'string') continue;

    try {
      const url = new URL(ad.url);
      shippingByUrl[`${url.origin}${url.pathname}`] = active;
    } catch {
      // Other listings may still have valid URLs and known shipping status.
    }
  }
  return shippingByUrl;
};
