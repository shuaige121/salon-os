#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('.', import.meta.url).pathname;

const required = [
  {
    file: 'page-contracts.yaml',
    topLevelKeys: ['version:', 'pages:', 'deferred_pages:'],
    itemKeys: ['route:', 'permissions:'],
    minimumItems: 20
  },
  {
    file: 'api-contracts.yaml',
    topLevelKeys: ['version:', 'endpoints:', 'export_endpoints:'],
    itemKeys: ['method:', 'path:', 'permissions:'],
    minimumItems: 40
  }
];

const requiredTables = [
  'entities',
  'stores',
  'store_opening_hours',
  'store_holidays',
  'users',
  'user_roles',
  'user_store_access',
  'audit_logs',
  'staff',
  'staff_store_assignments',
  'staff_employment_terms',
  'staff_work_passes',
  'staff_shifts',
  'staff_time_blocks',
  'attendance_logs',
  'attendance_days',
  'leave_requests',
  'customers',
  'customer_notes',
  'service_categories',
  'services',
  'products',
  'member_card_types',
  'member_cards',
  'card_transactions',
  'customer_value_lots',
  'customer_value_movements',
  'appointments',
  'appointment_services',
  'resources',
  'appointment_resources',
  'orders',
  'order_items',
  'payments',
  'payment_methods',
  'payment_settlement_items',
  'refunds',
  'commission_rules',
  'commission_entries',
  'payroll_rule_versions',
  'payroll_runs',
  'payroll_items',
  'payroll_adjustments',
  'cpf_calculations',
  'sdl_calculations',
  'levy_calculations',
  'report_exports',
  'settings'
];

let failed = false;

for (const spec of required) {
  const path = join(root, spec.file);
  const text = readFileSync(path, 'utf8');
  const lines = text.split(/\r?\n/);

  for (const key of spec.topLevelKeys) {
    if (!lines.some((line) => line.startsWith(key))) {
      console.error(`${spec.file}: missing top-level key ${key}`);
      failed = true;
    }
  }

  const itemStarts = lines
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => /^  - id: /.test(line));

  if (itemStarts.length < spec.minimumItems) {
    console.error(
      `${spec.file}: expected at least ${spec.minimumItems} contract items, found ${itemStarts.length}`
    );
    failed = true;
  }

  for (let i = 0; i < itemStarts.length; i += 1) {
    const start = itemStarts[i].index;
    const end = itemStarts[i + 1]?.index ?? lines.length;
    const block = lines.slice(start, end).join('\n');
    const id = itemStarts[i].line.replace(/^  - id:\s*/, '').trim();

    for (const key of spec.itemKeys) {
      if (!new RegExp(`(^|\\n)    ${key.replace(':', ':')}`).test(block)) {
        console.error(`${spec.file}: item ${id} missing ${key}`);
        failed = true;
      }
    }
  }
}

const schemaText = readFileSync(join(root, 'schema.sql'), 'utf8');
const tableMatches = [
  ...schemaText.matchAll(/CREATE TABLE IF NOT EXISTS\s+([a-z_]+)/g)
].map((match) => match[1]);
const tableSet = new Set(tableMatches);

for (const table of requiredTables) {
  if (!tableSet.has(table)) {
    console.error(`schema.sql: missing table ${table}`);
    failed = true;
  }
}

for (const moneyColumn of schemaText.matchAll(/\b([a-z_]+_cents)\s+([A-Z]+)/g)) {
  if (moneyColumn[2] !== 'INTEGER') {
    console.error(`schema.sql: money column ${moneyColumn[1]} must be INTEGER`);
    failed = true;
  }
}

if (failed) {
  process.exit(1);
}

console.log('Lean OS contracts look structurally complete.');
