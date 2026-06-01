#!/usr/bin/env node
// 给每个门店批量建 POS(cashier)账号。用法(leonardpc,api 须先停以保证 Miniflare 写可见):
//   systemctl --user stop salon-api
//   node provision-pos-accounts.mjs <db.sqlite 路径> [密码=PosStore-2026]
//   systemctl --user start salon-api
// 规则:为每个「非归档、且尚无 cashier 绑定」的店建一个 cashier 用户 + user_roles(cashier/group)
//        + user_store_access(write, can_pos=1)。login = pos.<店名slug>,密码统一(上线前应改)。
// 依赖 sqlite3 CLI 在 PATH。PBKDF2-SHA256/100k,格式 saltHex:hashHex(与 api/src/auth/pbkdf2.ts 一致)。

import { webcrypto as c } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const DB = process.argv[2];
const PW = process.argv[3] || 'PosStore-2026';
if (!DB) { console.error('用法: node provision-pos-accounts.mjs <db.sqlite> [password]'); process.exit(1); }

const sql = (q) => execFileSync('sqlite3', [DB, q], { encoding: 'utf8' });
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function hash(pw) {
  const salt = c.getRandomValues(new Uint8Array(16));
  const k = await c.subtle.importKey('raw', new TextEncoder().encode(pw), { name: 'PBKDF2' }, false, ['deriveBits']);
  const bits = await c.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256' }, k, 256);
  return hex(salt) + ':' + hex(bits);
}
const esc = (s) => String(s).replace(/'/g, "''");

const rows = sql(
  `SELECT s.id||'|'||replace(replace(lower(s.display_name),' ',''),'@','')
   FROM stores s JOIN entities e ON e.id=s.entity_id
   WHERE e.legal_name NOT LIKE '%archived%' AND s.display_name NOT LIKE '%archiv%'
     AND s.id NOT IN (SELECT store_id FROM user_store_access usa JOIN user_roles ur ON ur.user_id=usa.user_id WHERE ur.role='cashier');`
).trim().split('\n').filter(Boolean);

const now = new Date().toISOString();
const made = [];
for (const ln of rows) {
  const [sid, slug] = ln.split('|');
  const login = 'pos.' + slug;
  const uid = 'usr_' + c.randomUUID();
  const h = await hash(PW);
  const stmt = [
    `INSERT INTO users (id,login_name,display_name,password_hash,password_changed_at,session_version,status,failed_login_count,created_at,updated_at) VALUES ('${uid}','${esc(login)}','POS · ${esc(slug)}','${h}','${now}',0,'active',0,'${now}','${now}');`,
    `INSERT INTO user_roles (id,user_id,role,scope_type,scope_id,granted_at,created_at,updated_at) VALUES ('rol_${c.randomUUID()}','${uid}','cashier','group',NULL,'${now}','${now}','${now}');`,
    `INSERT INTO user_store_access (id,user_id,store_id,access_level,can_pos,created_at,updated_at) VALUES ('usa_${c.randomUUID()}','${uid}','${esc(sid)}','write',1,'${now}','${now}');`
  ].join('\n');
  sql(stmt);
  made.push(`${login}  →  store ${sid}`);
}
console.log(`已建 ${made.length} 个 POS 账号(密码: ${PW}):`);
made.forEach((m) => console.log('  ' + m));
console.log('\n⚠️ 统一测试密码, 上线前每店应改。首登不强制改密(password_changed_at 已设)。');
