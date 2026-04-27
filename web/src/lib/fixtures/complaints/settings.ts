/**
 * Complaint system settings fixture — C3.
 *
 * SLA and category defaults. Pages read `complaint.default_sla_hours` from
 * here — never hardcoded to 24. C6 will persist this to D1; until then it
 * lives here as a writable mock (useState seeded from this).
 */

export interface ComplaintSettings {
  /** Hours within which a complaint must be resolved */
  default_sla_hours: number;
  /** Auto-escalate P0 complaints to boss immediately */
  p0_auto_escalate: boolean;
  /** Auto-escalate P1 if not resolved within this fraction of SLA */
  p1_escalate_at_pct: number;
  /** WhatsApp template used for complaint acknowledgement */
  ack_template_id: string;
}

export const COMPLAINT_SETTINGS: ComplaintSettings = {
  default_sla_hours: 24,
  p0_auto_escalate: true,
  p1_escalate_at_pct: 80,
  ack_template_id: 'tpl_complaint_ack'
};
