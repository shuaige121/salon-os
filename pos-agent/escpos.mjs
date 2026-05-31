// ESC/POS 小票构建器 — 纯函数,零依赖。
// 把结构化 receipt 对象转成热敏打印机字节流(ESC/POS),并附带人类可读渲染。
//
// 兼容主流 58mm(32 字符)/ 80mm(48 字符)热敏机。中文走 GB18030 codepage
// 由真实驱动按需设置;mock 驱动只保存字节 + UTF-8 文本渲染,便于模拟核对。

const ESC = 0x1b;
const GS = 0x1d;

// --- 原子命令 -------------------------------------------------------------
const CMD = {
  init: [ESC, 0x40], // ESC @  初始化
  alignLeft: [ESC, 0x61, 0],
  alignCenter: [ESC, 0x61, 1],
  alignRight: [ESC, 0x61, 2],
  boldOn: [ESC, 0x45, 1],
  boldOff: [ESC, 0x45, 0],
  doubleOn: [GS, 0x21, 0x11], // 倍宽倍高
  doubleOff: [GS, 0x21, 0x00],
  feed: (n = 1) => [ESC, 0x64, n], // ESC d n  走纸 n 行
  cut: [GS, 0x56, 66, 0], // GS V 66 0  部分切纸
  // ESC p m t1 t2 — 钱箱踢钮(pin 0,脉冲);几乎所有带 RJ11 钱箱口的机型通用
  drawerKick: [ESC, 0x70, 0, 25, 250],
  // 设中文 codepage(GB18030);真机打印中文前需要,mock 忽略
  codepageGB: [ESC, 0x74, 0xff]
};

function bytes(...parts) {
  const flat = [];
  for (const p of parts) {
    if (Array.isArray(p)) flat.push(...p);
    else if (typeof p === 'number') flat.push(p);
    else if (typeof p === 'string') for (const b of Buffer.from(p, 'utf8')) flat.push(b);
    else if (Buffer.isBuffer(p)) for (const b of p) flat.push(b);
  }
  return flat;
}

// --- 文本布局工具(等宽,按字符宽度近似;中文占 2)----------------------
function charWidth(s) {
  let w = 0;
  for (const ch of s) w += ch.charCodeAt(0) > 0x2e7f ? 2 : 1;
  return w;
}

function padEndW(s, width) {
  const w = charWidth(s);
  return w >= width ? s : s + ' '.repeat(width - w);
}

// 左右两端对齐成一行(名称左、金额右)
function lineLR(left, right, width) {
  const rw = charWidth(right);
  const room = width - rw;
  const l = charWidth(left) > room ? truncW(left, room) : left;
  return padEndW(l, room) + right;
}

function truncW(s, width) {
  let out = '';
  let w = 0;
  for (const ch of s) {
    const cw = ch.charCodeAt(0) > 0x2e7f ? 2 : 1;
    if (w + cw > width) break;
    out += ch;
    w += cw;
  }
  return out;
}

function money(cents) {
  return '$' + (Number(cents || 0) / 100).toFixed(2);
}

// --- 主构建:receipt → { escpos: number[], text: string } ----------------
// receipt: {
//   store:{name,address?,phone?,uen?}, orderNo, datetime,
//   items:[{name,qty,amountCents}], subtotalCents, gstCents, gstRate, totalCents,
//   payments:[{method,amountCents}], footer?, paperWidth?(58|80), openDrawer?(bool)
// }
export function buildReceipt(receipt) {
  const width = receipt.paperWidth === 58 ? 32 : 48;
  const sep = '-'.repeat(width);
  const store = receipt.store || {};
  const items = receipt.items || [];
  const payments = receipt.payments || [];

  // 人类可读渲染(mock 驱动保存为 .txt,也用于前端预览核对)
  const T = [];
  T.push(center(store.name || 'Salon', width));
  if (store.address) T.push(center(store.address, width));
  if (store.phone) T.push(center('Tel: ' + store.phone, width));
  if (store.uen) T.push(center('UEN: ' + store.uen, width));
  T.push(sep);
  if (receipt.orderNo) T.push('单号 No: ' + receipt.orderNo);
  if (receipt.datetime) T.push('时间 Time: ' + receipt.datetime);
  T.push(sep);
  for (const it of items) {
    const qty = Number(it.qty || 1);
    T.push(lineLR(it.name || 'Item', money(it.amountCents), width));
    if (qty !== 1) T.push('   x' + qty);
  }
  T.push(sep);
  if (receipt.subtotalCents != null) T.push(lineLR('小计 Subtotal', money(receipt.subtotalCents), width));
  if (receipt.gstCents) {
    const r = receipt.gstRate != null ? ` ${receipt.gstRate}%` : '';
    T.push(lineLR('GST' + r, money(receipt.gstCents), width));
  }
  T.push(lineLR('总计 TOTAL', money(receipt.totalCents), width));
  T.push(sep);
  for (const p of payments) T.push(lineLR(p.method || 'Paid', money(p.amountCents), width));
  T.push('');
  T.push(center(receipt.footer || '感谢光临 · Thank you', width));
  T.push(center('Salon OS', width));
  const text = T.join('\n');

  // ESC/POS 字节流
  const buf = [];
  buf.push(...CMD.init, ...CMD.codepageGB);
  buf.push(...CMD.alignCenter, ...CMD.boldOn, ...CMD.doubleOn);
  buf.push(...bytes((store.name || 'Salon') + '\n'));
  buf.push(...CMD.doubleOff, ...CMD.boldOff);
  if (store.address) buf.push(...bytes(store.address + '\n'));
  if (store.phone) buf.push(...bytes('Tel: ' + store.phone + '\n'));
  if (store.uen) buf.push(...bytes('UEN: ' + store.uen + '\n'));
  buf.push(...CMD.alignLeft, ...bytes(sep + '\n'));
  if (receipt.orderNo) buf.push(...bytes('No: ' + receipt.orderNo + '\n'));
  if (receipt.datetime) buf.push(...bytes('Time: ' + receipt.datetime + '\n'));
  buf.push(...bytes(sep + '\n'));
  for (const it of items) {
    const qty = Number(it.qty || 1);
    buf.push(...bytes(lineLR(it.name || 'Item', money(it.amountCents), width) + '\n'));
    if (qty !== 1) buf.push(...bytes('   x' + qty + '\n'));
  }
  buf.push(...bytes(sep + '\n'));
  if (receipt.subtotalCents != null) buf.push(...bytes(lineLR('Subtotal', money(receipt.subtotalCents), width) + '\n'));
  if (receipt.gstCents) buf.push(...bytes(lineLR('GST' + (receipt.gstRate != null ? ` ${receipt.gstRate}%` : ''), money(receipt.gstCents), width) + '\n'));
  buf.push(...CMD.boldOn, ...bytes(lineLR('TOTAL', money(receipt.totalCents), width) + '\n'), ...CMD.boldOff);
  buf.push(...bytes(sep + '\n'));
  for (const p of payments) buf.push(...bytes(lineLR(p.method || 'Paid', money(p.amountCents), width) + '\n'));
  buf.push(...CMD.alignCenter, ...bytes('\n' + (receipt.footer || 'Thank you') + '\nSalon OS\n'));
  buf.push(...CMD.feed(3));
  if (receipt.openDrawer) buf.push(...CMD.drawerKick); // 收银小票常配开钱箱
  buf.push(...CMD.cut);

  return { escpos: buf, text };
}

export function drawerKickBytes() {
  return [...CMD.init, ...CMD.drawerKick];
}

function center(s, width) {
  const w = charWidth(s);
  if (w >= width) return truncW(s, width);
  const left = Math.floor((width - w) / 2);
  return ' '.repeat(left) + s;
}
