/**
 * GST helpers for Salon OS.
 *
 * lookupGst — point-in-time lookup against per-entity GST history.
 * splitGst  — split a gross amount into base + GST cents.
 *
 * Business rules (contracts/C5-reports.md §GST):
 *  - All GST queries carry a business_date so history-based rate changes work.
 *  - add_on  : GST is on top of price (government-collected, reported separately).
 *  - absorbed: price already includes GST (reverse-calculate base from gross).
 *  - is_registered = 0 means no GST obligation; gst_rate = null.
 */

export type GstRecord = {
  /** Inclusive start date YYYY-MM-DD */
  effective_from: string;
  /** Inclusive end date YYYY-MM-DD, null = open-ended (still effective). */
  effective_to: string | null;
  /** 1 = GST-registered entity; 0 = not registered. */
  is_registered: 0 | 1;
  /** GST rate as a decimal fraction, e.g. 0.09 for 9%. Null when not registered. */
  gst_rate: number | null;
  /**
   * 'add_on'  — GST is charged on top of the listed price.
   * 'absorbed' — GST is included in the listed price (shown to customer net).
   * null when is_registered = 0.
   */
  treatment: 'add_on' | 'absorbed' | null;
};

/**
 * Return the GstRecord that covers `businessDate` for the given entity.
 *
 * The history array must be sorted by effective_from ascending (oldest first).
 * Returns null when:
 *  - entityId is not found in history, or
 *  - businessDate falls before the earliest record's effective_from.
 *
 * @param entityId    Entity UUID or short identifier (e.g. "entA")
 * @param businessDate YYYY-MM-DD
 * @param history     Map of entityId → ordered GstRecord[]
 */
export function lookupGst(
  entityId: string,
  businessDate: string,
  history: Record<string, GstRecord[]>
): GstRecord | null {
  const records = history[entityId];
  if (!records || records.length === 0) return null;

  // Walk backwards — find the last record whose effective_from <= businessDate.
  let match: GstRecord | null = null;
  for (const rec of records) {
    if (rec.effective_from <= businessDate) {
      // Also check upper bound if effective_to is set.
      if (rec.effective_to === null || rec.effective_to >= businessDate) {
        match = rec;
      }
    }
  }
  return match;
}

/**
 * Split a gross amount into { base_cents, gst_cents }.
 *
 * add_on:   totalCents is base price; gst is calculated on top.
 *           base_cents = totalCents
 *           gst_cents  = round(totalCents × rate)
 *
 * absorbed: totalCents already includes GST; back-calculate base.
 *           base_cents = round(totalCents / (1 + rate))
 *           gst_cents  = totalCents − base_cents
 *
 * All results are integer cents. Rounding uses standard half-up (Math.round).
 *
 * Verification (from contracts):
 *   splitGst(10000, 0.09, 'absorbed') → { base_cents: 9174, gst_cents: 826 }
 *   10000 / 1.09 = 9174.31... → 9174; gst = 10000 − 9174 = 826. ✓
 *
 * @param totalCents  Gross amount in integer cents.
 * @param rate        GST rate as decimal fraction (e.g. 0.09).
 * @param treatment   'add_on' | 'absorbed'
 */
export function splitGst(
  totalCents: number,
  rate: number,
  treatment: 'add_on' | 'absorbed'
): { base_cents: number; gst_cents: number } {
  if (treatment === 'add_on') {
    const gst_cents = Math.round(totalCents * rate);
    return { base_cents: totalCents, gst_cents };
  } else {
    // absorbed
    const base_cents = Math.round(totalCents / (1 + rate));
    const gst_cents = totalCents - base_cents;
    return { base_cents, gst_cents };
  }
}
