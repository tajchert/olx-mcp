import { describe, expect, it } from 'vitest';
import {
  applyOlxCategoryFilters,
  applyOlxSearchFilters,
  createOlxListingPredicate,
} from './search-filters.js';

const definitions = [
  {
    key: 'filter_enum_disksize_desktops',
    values: [{ value: '257gb-512gb' }, { value: '1tb-and-more' }],
  },
  { key: 'filter_enum_state', values: [{ value: 'used' }] },
  { key: 'filter_float_milage', values: [], numericType: 'integer' as const },
  { key: 'filter_bool_manager', values: [{ value: '1' }] },
];

describe('OLX Poland search filters', () => {
  it('encodes OLX search filters alongside other parameters', () => {
    const url = new URL('https://www.olx.pl/warszawa/q-komputer/?courier=1&page=2');

    applyOlxSearchFilters(url, {
      photosOnly: true,
      condition: 'refurbished',
      sellerType: 'business',
      distance: 30,
      postedWithin: 48,
      negotiableOnly: true,
      excludePromoted: true,
    });

    expect(Object.fromEntries(url.searchParams)).toEqual({
      courier: '1',
      page: '2',
      'search[photos]': '1',
      'search[filter_enum_state][0]': 'refurbished',
      'search[private_business]': 'business',
      'search[dist]': '30',
    });
  });

  it('encodes catalog options with their observed scalar, indexed, and range formats', () => {
    const url = new URL('https://www.olx.pl/oferty/');

    applyOlxCategoryFilters(
      url,
      {
        filter_enum_disksize_desktops: ['1tb-and-more', '257gb-512gb', '1tb-and-more'],
        filter_float_milage: ['10000', '50000'],
        filter_bool_manager: '1',
      },
      definitions
    );

    expect(Object.fromEntries(url.searchParams)).toEqual({
      'search[filter_enum_disksize_desktops][0]': '1tb-and-more',
      'search[filter_enum_disksize_desktops][1]': '257gb-512gb',
      'search[filter_float_milage:from]': '10000',
      'search[filter_float_milage:to]': '50000',
      'search[filter_bool_manager]': '1',
    });
  });

  it('allows one-sided ranges', () => {
    const url = new URL('https://www.olx.pl/oferty/');

    applyOlxCategoryFilters(url, { 'filter_float_milage:to': '50000' }, definitions);

    expect(Object.fromEntries(url.searchParams)).toEqual({
      'search[filter_float_milage:to]': '50000',
    });
  });

  it.each<Record<string, string | string[]>>([
    { page: '2' },
    { 'filter_enum_state][0]': 'used' },
    { filter_enum_make: 'kia' },
    { filter_enum_state: 'Używane' },
    { filter_enum_state: [] },
    { filter_bool_manager: 'true' },
    { filter_float_milage: ['100000', '50000'] },
    { filter_float_milage: ['10000.5', '50000'] },
    { 'filter_float_milage:from': '50', 'filter_float_milage:to': '10' },
    { 'filter_float_milage:to': ['10000', '50000'] },
    { filter_float_milage: '10', 'filter_float_milage:to': '20' },
  ])('rejects invalid attribute input %o', attributes => {
    const url = new URL('https://www.olx.pl/oferty/');

    expect(() => applyOlxCategoryFilters(url, attributes, definitions)).toThrow();
  });

  it('rejects conflicting condition filters', () => {
    const url = new URL('https://www.olx.pl/oferty/');
    applyOlxSearchFilters(url, { condition: 'new' });

    expect(() => applyOlxCategoryFilters(url, { filter_enum_state: 'used' }, definitions)).toThrow(
      'was supplied more than once'
    );
  });

  it('requires confirmed metadata for the active page-local filters', () => {
    const now = new Date('2026-12-29T11:00:00Z').getTime();
    const predicate = createOlxListingPredicate(
      { postedWithin: 2, negotiableOnly: true, excludePromoted: true },
      now
    )!;
    const matching = {
      createdAt: new Date('2026-12-29T09:00:00Z'),
      negotiable: true,
      isPromoted: false,
    };

    expect(predicate(matching)).toBe(true);
    expect(predicate({ ...matching, createdAt: new Date('2026-12-29T08:59:59Z') })).toBe(false);
    expect(predicate({ ...matching, createdAt: new Date('2026-12-29T11:00:01Z') })).toBe(false);
    expect(predicate({ ...matching, createdAt: undefined })).toBe(false);
    expect(predicate({ ...matching, negotiable: false })).toBe(false);
    expect(predicate({ ...matching, negotiable: undefined })).toBe(false);
    expect(predicate({ ...matching, isPromoted: true })).toBe(false);
    expect(predicate({ ...matching, isPromoted: undefined })).toBe(false);
  });

  it('does not require page metadata when only server filters are active', () => {
    expect(createOlxListingPredicate({ photosOnly: true, excludePromoted: false })).toBeUndefined();
  });
});
