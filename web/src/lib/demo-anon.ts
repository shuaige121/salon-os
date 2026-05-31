/**
 * DEMO-ONLY 脱敏工具:递归把响应里的敏感字段替换成「确定性随机」值。
 * - phone/mobile/tel → +65 随机 8 位(同原值映射同结果,翻页稳定)
 * - email → demoN@example.com ; phone_hash → null
 * - 任何 *_cents 金额 → 同数量级的随机金额(保持页面观感合理,但不暴露真实营收/客单价)
 * 姓名等其余字段保持真实。仅 demo 用。
 */
function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/** 把金额替换成「位数相同、数值随机」的值(0/空保持不变),保留原类型(string/number)。 */
function randCents(orig: unknown): unknown {
  if (orig == null) return orig;
  const s = String(orig);
  const digits = s.replace(/\D/g, '');
  if (!digits || /^0+$/.test(digits)) return orig;
  const n = digits.length;
  const min = Math.pow(10, n - 1);
  const span = Math.pow(10, n) - min;
  const val = min + (hashStr(s + ':$') % span);
  return typeof orig === 'number' ? val : String(val);
}

export function anon<T>(node: T): T {
  if (Array.isArray(node)) return node.map((x) => anon(x)) as unknown as T;
  if (node && typeof node === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      const key = k.toLowerCase();
      if (/phone|mobile|tel|msisdn/.test(key) && key !== 'phone_hash') {
        out[k] = v == null ? v : '+65' + String(80000000 + (hashStr(String(v)) % 19999999));
      } else if (key === 'phone_hash' || key === 'nric_hash') {
        out[k] = null;
      } else if (/email/.test(key)) {
        out[k] = v == null ? v : `demo${hashStr(String(v)) % 100000}@example.com`;
      } else if (/_cents$/.test(key) || key === 'cents') {
        out[k] = randCents(v);
      } else {
        out[k] = anon(v);
      }
    }
    return out as unknown as T;
  }
  return node;
}
