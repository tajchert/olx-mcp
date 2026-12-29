import { Browser, Response } from 'playwright';
import { ListingDetailsOptions, ListingMetadata, SearchFilters } from '../../core/types.js';
import { BaseOlxScraper } from './base-olx.scraper.js';
import { extractListingMetadataByUrl } from './olx-pl-listing-metadata.js';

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

  protected override async readListingMetadataByUrl(
    response: Response | null,
    options: ListingDetailsOptions = {}
  ): Promise<ReadonlyMap<string, ListingMetadata>> {
    if (!response) return new Map();
    const html = await response.text().catch(() => undefined);
    return html ? extractListingMetadataByUrl(html, options.includeSellerInfo) : new Map();
  }
}
