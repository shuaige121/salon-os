#!/usr/bin/env node
// Salon OS · 本地 POS 打印代理(桌面外壳核心)
// ---------------------------------------------------------------------------
// 跑在门店收银电脑上,拥有本地/硬件权限。Web 收银台(浏览器/沙箱)碰不到
// USB/串口/网口打印机和钱箱,于是把"打印小票 / 开钱箱"作为 HTTP 命令发给本
// 代理,由代理驱动真硬件。零 npm 依赖(纯 Node),便于打包成 Win/Mac/Linux 单
// 文件客户端(pkg / Tauri sidecar)。
//
// 端点:
//   GET  /status            → 健康 + 配置 + 驱动
//   POST /print             → body {receipt} 或 {escpos:[..]} 或 {text}
//   POST /drawer/open       → 踢钱箱
//   GET  /jobs              → 最近打印任务(mock 驱动)
//
// 驱动(env POS_PRINTER_DRIVER):
//   mock(默认)  把 ESC/POS 字节 + 文本渲染落 jobs/<ts>.{bin,txt} — 可模拟核对
//   network      TCP 连 POS_PRINTER_HOST:POS_PRINTER_PORT(默认 9100)写裸字节
//   system       CUPS `lp -d <POS_PRINTER_NAME>`(Linux/Mac);Windows 用 copy /b
//
// 配置(env / pos-agent.json):
//   POS_AGENT_PORT(默认 19911)、POS_AGENT_TOKEN(可选 Bearer 鉴权)、
//   POS_AGENT_ORIGINS(CORS 白名单,逗号分隔;默认 localhost:3100 + 127.0.0.1:3100)

import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { buildReceipt, drawerKickBytes } from './escpos.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// 编译成单文件(bun --compile)时 __dirname 指向只读虚拟 fs(/$bunfs 或 ~BUN),
// 写文件须落在可执行文件所在目录 / 用户目录 / tmp。普通 node 运行则用脚本目录。
const COMPILED = __dirname.includes('$bunfs') || __dirname.includes('~BUN') || __dirname.startsWith('B:');
const RUNROOT = COMPILED ? path.dirname(process.execPath) : __dirname;

function resolveDataDir() {
  const candidates = [
    process.env.POS_AGENT_DATA_DIR,
    path.join(RUNROOT, 'jobs'),
    path.join(os.homedir(), '.salon-pos-agent', 'jobs'),
    path.join(os.tmpdir(), 'salon-pos-agent-jobs')
  ].filter(Boolean);
  for (const d of candidates) {
    try {
      fs.mkdirSync(d, { recursive: true });
      return d;
    } catch {
      /* 试下一个 */
    }
  }
  return os.tmpdir();
}

// --- 配置:env 优先,其次 pos-agent.json,最后默认 -----------------------
function loadConfig() {
  let file = {};
  for (const dir of [RUNROOT, __dirname]) {
    try {
      file = JSON.parse(fs.readFileSync(path.join(dir, 'pos-agent.json'), 'utf8'));
      break;
    } catch {
      /* 无配置文件用默认 */
    }
  }
  return {
    port: Number(process.env.POS_AGENT_PORT || file.port || 19911),
    token: process.env.POS_AGENT_TOKEN || file.token || '',
    driver: (process.env.POS_PRINTER_DRIVER || file.driver || 'mock').toLowerCase(),
    printerHost: process.env.POS_PRINTER_HOST || file.printerHost || '',
    printerPort: Number(process.env.POS_PRINTER_PORT || file.printerPort || 9100),
    printerName: process.env.POS_PRINTER_NAME || file.printerName || '',
    origins: (process.env.POS_AGENT_ORIGINS || file.origins || 'http://localhost:3100,http://127.0.0.1:3100')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  };
}
const cfg = loadConfig();
const JOBS_DIR = resolveDataDir();
const VERSION = '0.1.0';

// --- 驱动:把 ESC/POS 字节送到设备 ---------------------------------------
async function sendToDevice(escposBytes, meta = {}) {
  const buf = Buffer.from(escposBytes);
  if (cfg.driver === 'network') {
    if (!cfg.printerHost) throw new Error('NETWORK_DRIVER_NO_HOST');
    await new Promise((resolve, reject) => {
      const sock = net.createConnection({ host: cfg.printerHost, port: cfg.printerPort }, () => {
        sock.write(buf, () => sock.end());
      });
      sock.on('error', reject);
      sock.on('close', resolve);
      sock.setTimeout(5000, () => sock.destroy(new Error('PRINTER_TIMEOUT')));
    });
    return { driver: 'network', target: `${cfg.printerHost}:${cfg.printerPort}`, bytes: buf.length };
  }
  if (cfg.driver === 'system') {
    const isWin = os.platform() === 'win32';
    const tmp = path.join(os.tmpdir(), `salonpos_${Date.now()}.bin`);
    fs.writeFileSync(tmp, buf);
    await new Promise((resolve, reject) => {
      const cmd = isWin
        ? spawn('cmd', ['/c', 'copy', '/b', tmp, cfg.printerName || 'PRN'])
        : spawn('lp', cfg.printerName ? ['-d', cfg.printerName, '-o', 'raw', tmp] : ['-o', 'raw', tmp]);
      cmd.on('error', reject);
      cmd.on('close', (code) => (code === 0 ? resolve() : reject(new Error('PRINT_CMD_EXIT_' + code))));
    });
    fs.unlinkSync(tmp);
    return { driver: 'system', target: cfg.printerName || 'default', bytes: buf.length };
  }
  // mock(默认):落文件,供模拟/核对
  const id = new Date().toISOString().replace(/[:.]/g, '-');
  fs.writeFileSync(path.join(JOBS_DIR, `${id}.bin`), buf);
  if (meta.text) fs.writeFileSync(path.join(JOBS_DIR, `${id}.txt`), meta.text, 'utf8');
  return { driver: 'mock', target: `jobs/${id}.bin`, bytes: buf.length };
}

// --- HTTP 工具 -----------------------------------------------------------
function cors(req, res) {
  const origin = req.headers.origin;
  if (origin && cfg.origins.includes(origin)) res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
}
function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj));
}
function authed(req) {
  if (!cfg.token) return true;
  const h = req.headers.authorization || '';
  return h === `Bearer ${cfg.token}`;
}
function readBody(req) {
  return new Promise((resolve) => {
    let d = '';
    req.on('data', (c) => (d += c));
    req.on('end', () => {
      try {
        resolve(d ? JSON.parse(d) : {});
      } catch {
        resolve({});
      }
    });
  });
}

// --- 路由 ----------------------------------------------------------------
const server = http.createServer(async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }
  const url = new URL(req.url, 'http://localhost');
  const route = `${req.method} ${url.pathname}`;

  if (route === 'GET /status') {
    return json(res, 200, {
      ok: true,
      service: 'salon-pos-agent',
      version: VERSION,
      platform: os.platform(),
      hostname: os.hostname(),
      driver: cfg.driver,
      printer: cfg.driver === 'network' ? `${cfg.printerHost}:${cfg.printerPort}` : cfg.printerName || cfg.driver,
      authRequired: !!cfg.token
    });
  }

  if (!authed(req)) return json(res, 401, { ok: false, error: 'UNAUTHORIZED' });

  if (route === 'POST /print') {
    const body = await readBody(req);
    try {
      let escpos;
      let text = body.text;
      if (Array.isArray(body.escpos)) {
        escpos = body.escpos;
      } else if (body.receipt) {
        const built = buildReceipt(body.receipt);
        escpos = built.escpos;
        text = built.text;
      } else if (typeof body.text === 'string') {
        escpos = [0x1b, 0x40, ...Buffer.from(body.text + '\n\n\n', 'utf8'), 0x1d, 0x56, 66, 0];
      } else {
        return json(res, 422, { ok: false, error: 'NO_PRINT_PAYLOAD' });
      }
      const result = await sendToDevice(escpos, { text });
      return json(res, 200, { ok: true, job: result, preview: text || null });
    } catch (e) {
      return json(res, 502, { ok: false, error: String(e.message || e) });
    }
  }

  if (route === 'POST /drawer/open') {
    try {
      const result = await sendToDevice(drawerKickBytes(), { text: '[DRAWER KICK]' });
      return json(res, 200, { ok: true, job: result });
    } catch (e) {
      return json(res, 502, { ok: false, error: String(e.message || e) });
    }
  }

  if (route === 'GET /jobs') {
    const files = fs
      .readdirSync(JOBS_DIR)
      .filter((f) => f.endsWith('.txt'))
      .sort()
      .slice(-20)
      .map((f) => ({ id: f.replace('.txt', ''), text: fs.readFileSync(path.join(JOBS_DIR, f), 'utf8') }));
    return json(res, 200, { ok: true, jobs: files });
  }

  return json(res, 404, { ok: false, error: 'NOT_FOUND' });
});

server.listen(cfg.port, '127.0.0.1', () => {
  console.log(`[salon-pos-agent] v${VERSION} listening on http://127.0.0.1:${cfg.port}  driver=${cfg.driver}  origins=${cfg.origins.join(',')}`);
});
