import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Response } from 'playwright';
import type { ListingId } from '../../core/types.js';
import { ListingSchema } from '../../validation/schemas/listing.schema.js';
import {
  createPlaywrightMocks,
  resetPlaywrightMocks,
  setupOLXScrapingMocks,
} from '../../../tests/mocks/playwright.mock.js';
import { assertIsSuccess } from '../../../tests/utils/test-helpers.js';
import { OLXPLScraper } from './olx-pl.scraper.js';

describe('OLX Poland listing metadata', () => {
  const search = { domain: 'olx.pl', query: 'telefon' } as const;
  const detailUrl = 'https://www.olx.pl/anuncios/test-listing-IDXyz123.html';
  const listingId = 'Xyz123' as ListingId;
  const createdTime = '2026-12-01T10:00:00+01:00';
  const lastRefreshTime = '2026-12-02T10:00:00+01:00';
  const validToTime = '2026-12-31T10:00:00+01:00';
  const memberSince = '2021-08-03T11:00:00+02:00';
  const lastSeen = '2026-12-02T15:00:00+01:00';
  let scraper: OLXPLScraper;
  let mockPage: ReturnType<typeof setupOLXScrapingMocks>['mockPage'];

  beforeEach(() => {
    resetPlaywrightMocks();
    scraper = new OLXPLScraper(createPlaywrightMocks().browser);
    ({ mockPage } = setupOLXScrapingMocks());
    mockPage.url.mockReturnValue(detailUrl);
  });

  const withState = (state: unknown) => {
    const literal = JSON.stringify(JSON.stringify(state));
    const text = vi
      .fn()
      .mockResolvedValue(
        `<script id="olx-init-config">window.__PRERENDERED_STATE__=${literal};</script>`
      );
    mockPage.goto.mockResolvedValue({ text } as unknown as Response);
    return text;
  };

  it('joins normalized data to matching search cards and preserves their display fields', async () => {
    const text = withState({
      listing: {
        listing: {
          ads: [
            {
              url: 'https://www.olx.pl/anuncios/samsung-galaxy-s21-ID456.html',
              price: { free: true },
              isBusiness: false,
              photos: [],
              user: { lastSeen: 'yesterday' },
              params: [{ key: 'condition', value: 'Nieuszkodzony', normalizedValue: 'notdamaged' }],
            },
            { url: 'invalid URL', isBusiness: true },
            {
              url: 'https://www.olx.pl/anuncios/iphone-13-pro-max-ID123.html?source=search',
              price: { regularPrice: { value: 800.5, currencyCode: 'PLN', negotiable: false } },
              delivery: { rock: { active: true } },
              payAndShip: {
                sellerPaidDeliveryEnabled: false,
                deliveryPrice: { baseAmount: { currency: 'PLN', cents: 999 } },
              },
              createdTime,
              lastRefreshTime,
              validToTime,
              isBusiness: true,
              isPromoted: false,
              photos: ['https://example.com/image.jpg'],
              user: { memberSince, lastSeen },
              params: [
                { key: 'state', name: 'Stan', value: 'Używane', normalizedValue: 'used' },
                {
                  key: 'equipment',
                  name: 'Wyposażenie',
                  value: 'Ekran 16"; ładowarka',
                  normalizedValue: ['screen', 'charger'],
                },
              ],
            },
          ],
        },
      },
    });

    const result = await scraper.scrape(search);
    assertIsSuccess(result);
    expect(text).toHaveBeenCalledTimes(1);
    const [first, second] = result.data.listings;
    expect(ListingSchema.parse(first)).toMatchObject({
      id: '123',
      title: 'iPhone 13 Pro Max',
      price: '800€',
      priceValue: 800.5,
      currency: 'PLN',
      negotiable: false,
      condition: 'used',
      hasShipping: true,
      sellerPaidDelivery: false,
      shippingBasePrice: 9.99,
      createdAt: new Date(createdTime),
      refreshedAt: new Date(lastRefreshTime),
      expiresAt: new Date(validToTime),
      isBusiness: true,
      isPromoted: false,
      photoCount: 1,
      sellerMemberSince: new Date(memberSince),
      sellerLastSeen: new Date(lastSeen),
      attributes: [
        { key: 'state', label: 'Stan', value: 'used', valueLabel: 'Używane' },
        {
          key: 'equipment',
          label: 'Wyposażenie',
          value: ['screen', 'charger'],
          valueLabel: 'Ekran 16"; ładowarka',
        },
      ],
    });
    expect(second).toMatchObject({
      id: '456',
      priceValue: 0,
      isBusiness: false,
      photoCount: 0,
      condition: 'notdamaged',
    });
    expect(second).not.toHaveProperty('sellerLastSeen');
    expect(second).not.toHaveProperty('currency');
  });

  it('keeps known fields when a second result for the same URL is partial', async () => {
    const url = 'https://www.olx.pl/anuncios/iphone-13-pro-max-ID123.html';
    withState({
      listing: {
        listing: {
          ads: [
            {
              url,
              delivery: { rock: { active: true } },
              price: { regularPrice: { value: 800, negotiable: true } },
            },
            {
              url: `${url}?reason=promoted`,
              price: { regularPrice: { negotiable: false } },
            },
          ],
        },
      },
    });

    const result = await scraper.scrape(search);
    assertIsSuccess(result);
    expect(result.data.listings[0]).toMatchObject({
      hasShipping: true,
      priceValue: 800,
      negotiable: false,
    });
  });

  it('joins partner search cards by external URL origin and path', async () => {
    const url = 'https://www.olx.pl/d/oferta/skoda-CID5-ID1dyeau.html';
    const externalPath = '/osobowe/oferta/skoda-ID6IloAr.html';
    const externalUrl = `https://www.otomoto.pl${externalPath}`;
    mockPage.$$eval.mockResolvedValueOnce([
      { title: 'OTOMOTO card', relativeUrl: `${externalUrl}?reason=search` },
      { title: 'OLX card', relativeUrl: url },
      { title: 'Other card', relativeUrl: `https://other.invalid${externalPath}` },
    ]);
    withState({
      listing: {
        listing: {
          ads: [
            {
              url,
              externalUrl,
              isBusiness: true,
              createdTime,
              price: { regularPrice: { value: 100000, currencyCode: 'PLN' } },
              params: [{ key: 'condition', value: 'Nieuszkodzony', normalizedValue: 'notdamaged' }],
            },
          ],
        },
      },
    });

    const result = await scraper.scrape(search);

    assertIsSuccess(result);
    const [externalCard, canonicalCard, otherCard] = result.data.listings;
    for (const card of [externalCard, canonicalCard]) {
      expect(card).toMatchObject({
        priceValue: 100000,
        currency: 'PLN',
        isBusiness: true,
        createdAt: new Date(createdTime),
        condition: 'notdamaged',
      });
    }
    expect(otherCard).not.toHaveProperty('priceValue');
    expect(mockPage.goto).toHaveBeenCalledTimes(1);
  });

  it.each([true, false])('respects includeSellerInfo=%s on details', async includeSellerInfo => {
    withState({
      ad: {
        ad: {
          url: detailUrl,
          itemCondition: 'Uszkodzone',
          photos: ['https://example.com/gallery1.jpg'],
          user: { created: memberSince, lastSeen },
          params: [{ key: 'unsupported', value: { opaque: true } }],
        },
      },
    });
    mockPage.url.mockReturnValue(`${detailUrl}?reason=search`);

    const result = await scraper.getListingDetails(listingId, undefined, {
      includeImages: false,
      includeSellerInfo,
    });
    assertIsSuccess(result);
    expect(result.data).toMatchObject({ id: listingId, condition: 'damaged', photoCount: 1 });
    expect(result.data.images).toBeUndefined();
    expect(result.data).not.toHaveProperty('attributes');
    expect(result.data).not.toHaveProperty('shippingBasePrice');
    if (includeSellerInfo) {
      expect(result.data.sellerMemberSince).toEqual(new Date(memberSince));
      expect(result.data.sellerLastSeen).toEqual(new Date(lastSeen));
    } else {
      expect(result.data).not.toHaveProperty('sellerMemberSince');
      expect(result.data).not.toHaveProperty('sellerLastSeen');
    }
  });

  it('omits metadata when the ad in the detail state belongs to another listing', async () => {
    withState({
      ad: {
        ad: { url: 'https://www.olx.pl/another-ad', externalUrl: detailUrl, isBusiness: true },
      },
    });

    const result = await scraper.getListingDetails(listingId);
    assertIsSuccess(result);
    expect(result.data).not.toHaveProperty('isBusiness');
  });

  it('omits metadata when detail navigation lands on a different listing ID', async () => {
    const redirectUrl = 'https://www.olx.pl/anuncios/test-listing-IDXyz1234.html';
    withState({ ad: { ad: { url: redirectUrl, isBusiness: true } } });
    mockPage.url.mockReturnValue(redirectUrl);

    const result = await scraper.getListingDetails(listingId);
    assertIsSuccess(result);
    expect(result.data).not.toHaveProperty('isBusiness');
  });

  it('reads metadata when a cached card without an OLX ID redirects to its ad', async () => {
    mockPage.$$eval.mockResolvedValueOnce([
      { title: 'Promoted listing', relativeUrl: '/promoted/redirect?ad=123' },
    ]);

    const searchResult = await scraper.scrape(search);
    assertIsSuccess(searchResult);
    const [card] = searchResult.data.listings;
    expect(card?.id).toMatch(/^u/);

    withState({ ad: { ad: { url: detailUrl, delivery: { rock: { active: false } } } } });
    const result = await scraper.getListingDetails(card!.id);
    assertIsSuccess(result);
    expect(mockPage.goto.mock.calls.at(-1)?.[0]).toBe(card!.url);
    expect(result.data).toMatchObject({ id: card!.id, hasShipping: false });
  });
});
