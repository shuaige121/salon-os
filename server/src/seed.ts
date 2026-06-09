import { pool } from './db.ts';
import { hashPassword } from './auth.ts';

// Minimal representative seed. Default password for all demo users is read from
// SEED_PASSWORD (fallback 'salon123' for first boot — change it in prod).
const PW = process.env.SEED_PASSWORD || 'salon123';

const users = [
  ['usr_boss', 'boss', 'boss', 'Joe (Boss)'],
  ['usr_finance', 'finance', 'finance', 'Finance'],
  ['usr_manager', 'manager', 'manager', 'Store Manager'],
  ['usr_staff', 'staff', 'staff', 'Stylist']
] as const;

const stores = [
  ['store_ion', 'ION', 'Dan Hana · ION'],
  ['store_jurong', 'JUR', 'Style Fashion · Jurong']
] as const;

// A few employees incl. an SGP (full NRIC) and foreign (FIN) to exercise redaction.
const employees = [
  ['E001', '陈美玲', '+65 9123 4567', 'S1234567A', 'SGP', 'store_ion', 'manager', '2022-03-14', 380000, null],
  ['E002', 'Siti Aminah', '+65 9234 5678', 'G7654321X', 'MYS', 'store_ion', 'stylist', '2023-06-02', 240000, 43000],
  ['E003', 'Priya Nair', '+65 9345 6789', 'F2468135M', 'other', 'store_jurong', 'stylist', '2021-11-20', 260000, 35000]
] as const;

const members = [
  ['M0001', '李建国', '+65 8111 2222', '234A', 'M', 'store_ion', 1250000, 3200, 'Champion', '2021-01-15'],
  ['M0002', 'David Ng', '+65 8222 3333', '567B', 'M', 'store_ion', 88000, 420, 'Loyal', '2022-08-09'],
  ['M0003', 'Rebecca Tan', '+65 8333 4444', '890C', 'F', 'store_jurong', 15000, 60, 'New', '2026-02-01'],
  ['M0004', '陈秀英', '+65 8444 5555', '112D', 'F', 'store_ion', 640000, 1850, 'Loyal', '2021-06-22'],
  ['M0005', 'Michelle Wong', '+65 8555 6666', '443E', 'F', 'store_jurong', 320000, 980, 'Regular', '2023-03-11'],
  ['M0006', '黄志强', '+65 8666 7777', '776F', 'M', 'store_ion', 5000, 30, 'AtRisk', '2024-11-30'],
  ['M0007', 'Siti Nurhaliza', '+65 8777 8888', '208G', 'F', 'store_jurong', 210000, 540, 'Regular', '2022-12-05'],
  ['M0008', '林美华', '+65 8888 9999', '391H', 'F', 'store_ion', 980000, 2600, 'Champion', '2020-09-18'],
  ['M0009', 'Kevin Lim', '+65 8999 0000', '654J', 'M', 'store_jurong', 0, 10, 'Dead', '2023-07-14'],
  ['M0010', '王丽珍', '+65 8010 1010', '827K', 'F', 'store_ion', 45000, 180, 'New', '2026-01-20']
] as const;

for (const [id, username, role, name] of users) {
  await pool.query(
    `INSERT INTO users (id, username, password_hash, role, display_name)
     VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (id) DO UPDATE SET password_hash = EXCLUDED.password_hash, role = EXCLUDED.role`,
    [id, username, hashPassword(PW), role, name]
  );
}
for (const [id, code, name] of stores) {
  await pool.query(
    `INSERT INTO stores (id, code, name) VALUES ($1,$2,$3) ON CONFLICT (id) DO NOTHING`,
    [id, code, name]
  );
}
for (const e of employees) {
  await pool.query(
    `INSERT INTO employees (id,name,mobile,nric,nationality,primary_store_id,role,hired_at,monthly_base_cents,levy_cents_monthly)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (id) DO NOTHING`,
    [...e]
  );
}
for (const m of members) {
  await pool.query(
    `INSERT INTO members (id,name,mobile,nric_last4,gender,store_id,balance_cents,points,rfm_bucket,joined_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (id) DO NOTHING`,
    [...m]
  );
}

await pool.end();
console.log(`seed done · ${users.length} users (password = SEED_PASSWORD), ${stores.length} stores, ${employees.length} employees, ${members.length} members`);
