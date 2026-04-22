/**
 * Mock store list — Dan Hana Group. Real list comes from
 * `/storeApp/store/getMyStoreList` when C8 backend lands. Keep id prefix
 * `store_` so RBAC store scoping queries line up with the seeded session.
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
