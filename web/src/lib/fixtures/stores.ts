/**
 * Dan Hana store fixtures — shared by A3 members + A4 staff/clock.
 *
 * Two exports kept for backwards-compat with each surface:
 *  - `STORE_OPTIONS` / `StoreOption` (A3 · members selector, RBAC scoping)
 *  - `STORE_FIXTURES` / `StoreFixture` (A4 · staff list / attendance / clock GPS)
 *
 * Shapes intentionally match upstream sources so C7/C8 migration can swap
 * the imports when backend lands.
 */

export interface StoreOption {
  id: string;
  name: string;
  /** entityId per MASTER-PLAN §6. */
  entityId: string;
}

export const STORE_OPTIONS: readonly StoreOption[] = [
  { id: 'store_dan_hana_ion', name: 'Dan Hana ION', entityId: 'ent_dan_hana_001' },
  { id: 'store_dan_hana_suntec', name: 'Dan Hana Suntec', entityId: 'ent_dan_hana_001' },
  { id: 'store_dan_hana_jurong', name: 'Dan Hana Jurong Point', entityId: 'ent_dan_hana_002' },
  { id: 'store_dan_hana_tampines', name: 'Dan Hana Tampines Mall', entityId: 'ent_dan_hana_003' },
  { id: 'store_dan_hana_ncity', name: 'Dan Hana Nex City', entityId: 'ent_dan_hana_003' },
  { id: 'store_dan_hana_vivo', name: 'Dan Hana VivoCity', entityId: 'ent_dan_hana_004' },
  { id: 'store_dan_hana_cwp', name: 'Dan Hana Causeway Point', entityId: 'ent_dan_hana_005' }
] as const;

export function storeName(id: string): string {
  return STORE_OPTIONS.find((s) => s.id === id)?.name ?? id;
}

/** A4 · fuller fixture w/ address + GPS for attendance geofencing. */
export interface StoreFixture {
  id: string;
  name: string;
  code: string; // short label for chip + URL seg
  address: string;
  latitude: number;
  longitude: number;
}

export const STORE_FIXTURES: StoreFixture[] = [
  {
    id: 'store_dan_hana_ion',
    name: 'Dan Hana · ION Orchard',
    code: 'ION',
    address: '2 Orchard Turn, ION Orchard #B3-21, Singapore 238801',
    latitude: 1.3043,
    longitude: 103.8322
  },
  {
    id: 'store_dan_hana_raffles',
    name: 'Dan Hana · Raffles City',
    code: 'RC',
    address: '252 North Bridge Rd, #03-18, Singapore 179103',
    latitude: 1.2937,
    longitude: 103.8536
  },
  {
    id: 'store_dan_hana_nex',
    name: 'Dan Hana · NEX',
    code: 'NEX',
    address: '23 Serangoon Central, #02-36, Singapore 556083',
    latitude: 1.3505,
    longitude: 103.8728
  },
  {
    id: 'store_callista_wisma',
    name: 'Callista · Wisma Atria',
    code: 'WIS',
    address: '435 Orchard Road, #04-12, Singapore 238877',
    latitude: 1.305,
    longitude: 103.8321
  },
  {
    id: 'store_cleo_vivo',
    name: 'Cleo · VivoCity',
    code: 'VVO',
    address: '1 Harbourfront Walk, VivoCity #02-192, Singapore 098585',
    latitude: 1.2644,
    longitude: 103.8222
  },
  {
    id: 'store_style_tampines',
    name: 'Style · Tampines Mall',
    code: 'TPM',
    address: '4 Tampines Central 5, #04-07, Singapore 529510',
    latitude: 1.3538,
    longitude: 103.9443
  },
  {
    id: 'store_newgen_jem',
    name: 'new gen · Jem',
    code: 'JEM',
    address: '50 Jurong Gateway Rd, #04-12, Singapore 608549',
    latitude: 1.3334,
    longitude: 103.7426
  },
  {
    id: 'store_bbstudio_313',
    name: 'BB Studio · 313@Somerset',
    code: '313',
    address: '313 Orchard Rd, #04-24, Singapore 238895',
    latitude: 1.3007,
    longitude: 103.8385
  }
];

export function getStoreById(id: string): StoreFixture | undefined {
  return STORE_FIXTURES.find((s) => s.id === id);
}

export function getStoreCode(id: string): string {
  return getStoreById(id)?.code ?? '??';
}
