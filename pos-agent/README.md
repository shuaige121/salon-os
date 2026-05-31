# Salon OS · 本地 POS 打印代理(桌面外壳核心)

跑在**门店收银电脑**上的小服务,负责浏览器/Web 收银台够不到的硬件:**热敏小票打印**和**钱箱踢钮**。Web 把"打印/开钱箱"作为 HTTP 命令发给本代理(`http://127.0.0.1:19911`),代理用本地权限驱动真硬件。

零 npm 依赖(纯 Node ≥18),便于打包成 Windows / macOS / Linux 单文件客户端。

## 跑起来

```bash
node server.mjs                      # 默认 mock 驱动,落 jobs/ 文件可模拟
POS_PRINTER_DRIVER=network POS_PRINTER_HOST=192.168.1.50 node server.mjs   # 网口热敏机
POS_PRINTER_DRIVER=system POS_PRINTER_NAME=TM-T88 node server.mjs          # CUPS/系统打印机
```

## 端点

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/status` | 健康 + 配置 + 驱动 + 平台 |
| POST | `/print` | body `{receipt}` / `{escpos:[..]}` / `{text}` |
| POST | `/drawer/open` | 踢钱箱(ESC p 脉冲) |
| GET | `/jobs` | 最近 20 条打印任务(mock 驱动文本渲染) |

`receipt` 结构见 `escpos.mjs::buildReceipt`:`{store,orderNo,datetime,items,subtotalCents,gstCents,gstRate,totalCents,payments,footer,paperWidth(58|80),openDrawer}`。

## 驱动

- **mock**(默认):ESC/POS 字节 + 文本渲染落 `jobs/<ts>.{bin,txt}`。**无需真打印机即可模拟核对。**
- **network**:TCP 连 `POS_PRINTER_HOST:9100` 写裸 ESC/POS(绝大多数网口热敏机)。
- **system**:Linux/Mac 走 CUPS `lp -o raw`;Windows 走 `copy /b … PRN`。

## 配置

env 优先,其次同目录 `pos-agent.json`(见 `pos-agent.json.example`),默认兜底。
`POS_AGENT_TOKEN` 设了则需 `Authorization: Bearer <token>`;`POS_AGENT_ORIGINS` 是 CORS 白名单。

## 打包成桌面客户端(拿更高权限)

用 **bun**(原生支持 ESM + 交叉编译)从任一平台一次产出四个零依赖单文件:

```bash
npm run pkg
# 或手动:
bun build --compile --target=bun-linux-x64    server.mjs --outfile dist/salon-pos-agent-linux-x64
bun build --compile --target=bun-darwin-x64   server.mjs --outfile dist/salon-pos-agent-darwin-x64
bun build --compile --target=bun-darwin-arm64 server.mjs --outfile dist/salon-pos-agent-darwin-arm64
bun build --compile --target=bun-windows-x64  server.mjs --outfile dist/salon-pos-agent-windows-x64.exe
```

产物(~60–95MB,内嵌运行时)是**自包含原生可执行**,门店电脑双击即跑、无需装 Node。
浏览器是沙箱够不到硬件;这个原生进程有本地权限,直接驱动打印机/钱箱——这就是"外壳"的意义。
打印任务/配置落在可执行文件同目录(只读则回退 `~/.salon-pos-agent` 或临时目录)。

要常驻自启:
- **Linux**:systemd `--user` 服务(见 `salon-pos-agent.service`)
- **macOS**:LaunchAgent(见 `com.salonos.posagent.plist`)→ `cp` 到 `~/Library/LaunchAgents/` 后 `launchctl load`
- **Windows**:`install-windows.ps1`(注册计划任务,开机自启)或用 NSSM 注册为服务

> 进一步可用 **Tauri** 把本代理作为 sidecar 包进带托盘图标的桌面外壳(自启、自动发现
> 打印机、申请串口/打印权限、自动更新)。HTTP 协议不变,Web 侧零改动。
