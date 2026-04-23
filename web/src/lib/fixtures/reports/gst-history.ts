/**
 * Mock GST history for 10 entities (10 Pte Ltd under Dan Hana Group).
 *
 * Composition per contracts/C5-reports.md §GST:
 *   - 6 entities: is_registered=0 throughout (never registered)
 *   - 2 entities: registered 2022-01 at 7% add_on → upgraded to 8% on 2024-01-01
 *   - 2 entities: registered 2020-01 at 9% absorbed (early adopters)
 *
 * NB: Singapore raised GST 7%→8% on 2023-01-01 and 8%→9% on 2024-01-01.
 * For demo purposes the two "add_on" entities track these exact rate changes.
 */

import type { GstRecord } from '@/lib/gst';

export const GST_HISTORY: Record<string, GstRecord[]> = {
  // ── 6 unregistered entities (all time) ──────────────────────────────────
  'ent-NR-01': [
    {
      effective_from: '2015-01-01',
      effective_to: null,
      is_registered: 0,
      gst_rate: null,
      treatment: null
    }
  ],
  'ent-NR-02': [
    {
      effective_from: '2015-01-01',
      effective_to: null,
      is_registered: 0,
      gst_rate: null,
      treatment: null
    }
  ],
  'ent-NR-03': [
    {
      effective_from: '2017-01-01',
      effective_to: null,
      is_registered: 0,
      gst_rate: null,
      treatment: null
    }
  ],
  'ent-NR-04': [
    {
      effective_from: '2018-01-01',
      effective_to: null,
      is_registered: 0,
      gst_rate: null,
      treatment: null
    }
  ],
  'ent-NR-05': [
    {
      effective_from: '2019-01-01',
      effective_to: null,
      is_registered: 0,
      gst_rate: null,
      treatment: null
    }
  ],
  'ent-NR-06': [
    {
      effective_from: '2020-01-01',
      effective_to: null,
      is_registered: 0,
      gst_rate: null,
      treatment: null
    }
  ],

  // ── 2 entities: registered 2022-01, add_on, 7% → 8% → 9% ───────────────
  // entA: Dan Hana Beauty Pte Ltd (牛车水)
  entA: [
    {
      // Before registration: not registered
      effective_from: '2015-01-01',
      effective_to: '2021-12-31',
      is_registered: 0,
      gst_rate: null,
      treatment: null
    },
    {
      // 2022-01 to 2022-12-31: registered at 7% add_on (SG rate pre-2023)
      effective_from: '2022-01-01',
      effective_to: '2022-12-31',
      is_registered: 1,
      gst_rate: 0.07,
      treatment: 'add_on'
    },
    {
      // 2023-01: SG raised GST to 8%
      effective_from: '2023-01-01',
      effective_to: '2023-12-31',
      is_registered: 1,
      gst_rate: 0.08,
      treatment: 'add_on'
    },
    {
      // 2024-01: SG raised GST to 9%
      effective_from: '2024-01-01',
      effective_to: null,
      is_registered: 1,
      gst_rate: 0.09,
      treatment: 'add_on'
    }
  ],

  // entB: Callista Studio @ Spa Pte Ltd (淡滨尼)
  entB: [
    {
      effective_from: '2015-01-01',
      effective_to: '2021-12-31',
      is_registered: 0,
      gst_rate: null,
      treatment: null
    },
    {
      effective_from: '2022-01-01',
      effective_to: '2022-12-31',
      is_registered: 1,
      gst_rate: 0.07,
      treatment: 'add_on'
    },
    {
      effective_from: '2023-01-01',
      effective_to: '2023-12-31',
      is_registered: 1,
      gst_rate: 0.08,
      treatment: 'add_on'
    },
    {
      effective_from: '2024-01-01',
      effective_to: null,
      is_registered: 1,
      gst_rate: 0.09,
      treatment: 'add_on'
    }
  ],

  // ── 2 entities: registered 2020-01, absorbed, 9% ────────────────────────
  // entC: Cleo Style Pte Ltd — prices include 9% GST (absorbed)
  entC: [
    {
      effective_from: '2015-01-01',
      effective_to: '2019-12-31',
      is_registered: 0,
      gst_rate: null,
      treatment: null
    },
    {
      // Registered 2020-01 at 7% absorbed (pre-2023 rate)
      effective_from: '2020-01-01',
      effective_to: '2022-12-31',
      is_registered: 1,
      gst_rate: 0.07,
      treatment: 'absorbed'
    },
    {
      effective_from: '2023-01-01',
      effective_to: '2023-12-31',
      is_registered: 1,
      gst_rate: 0.08,
      treatment: 'absorbed'
    },
    {
      // 2024-01 onward: 9% absorbed
      effective_from: '2024-01-01',
      effective_to: null,
      is_registered: 1,
      gst_rate: 0.09,
      treatment: 'absorbed'
    }
  ],

  // entD: New Gen Barber Pte Ltd — prices include 9% GST (absorbed)
  entD: [
    {
      effective_from: '2015-01-01',
      effective_to: '2019-12-31',
      is_registered: 0,
      gst_rate: null,
      treatment: null
    },
    {
      effective_from: '2020-01-01',
      effective_to: '2022-12-31',
      is_registered: 1,
      gst_rate: 0.07,
      treatment: 'absorbed'
    },
    {
      effective_from: '2023-01-01',
      effective_to: '2023-12-31',
      is_registered: 1,
      gst_rate: 0.08,
      treatment: 'absorbed'
    },
    {
      effective_from: '2024-01-01',
      effective_to: null,
      is_registered: 1,
      gst_rate: 0.09,
      treatment: 'absorbed'
    }
  ]
};

/** Convenience list for UI pickers. */
export const ENTITY_OPTIONS = [
  { id: 'entA', name: 'Dan Hana Beauty Pte Ltd' },
  { id: 'entB', name: 'Callista Studio @ Spa Pte Ltd' },
  { id: 'entC', name: 'Cleo Style Pte Ltd' },
  { id: 'entD', name: 'New Gen Barber Pte Ltd' },
  { id: 'ent-NR-01', name: 'Style Fashion Salon Pte Ltd' },
  { id: 'ent-NR-02', name: 'BB Studio Pte Ltd' },
  { id: 'ent-NR-03', name: 'Dan Hana Yishun Pte Ltd' },
  { id: 'ent-NR-04', name: 'Callista Tampines Pte Ltd' },
  { id: 'ent-NR-05', name: 'Cleo Bukit Panjang Pte Ltd' },
  { id: 'ent-NR-06', name: 'New Gen Woodlands Pte Ltd' }
] as const;
