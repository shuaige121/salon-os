# Design System · Salon OS

> 参照 **Claude (claude.ai) 设计语言** — 温暖、柔和、手工感，远离常见 SaaS 的冷蓝 / 黑白商务风。这套 design 本质是 "editorial + neutral warmth"：米色基底 + 肉桂橙点缀 + serif 标题 + 宽容圆角 + 极柔阴影。

## 1. 颜色（Tailwind 4 `@theme` tokens · OKLCH 色空间）

```css
/* web/src/app/globals.css */
@theme {
  /* ── Light mode (default) ── */
  --color-background:      oklch(0.982 0.008 78);   /* #FAF9F5 warm cream */
  --color-surface:         oklch(0.965 0.010 75);   /* card 背景 · 比 bg 深一点 */
  --color-surface-elev:    oklch(1     0     0);    /* 白 · 抬升的卡片 */
  --color-foreground:      oklch(0.22  0.010 60);   /* #2A2724 warm ink */
  --color-foreground-soft: oklch(0.42  0.010 60);   /* 副文 */
  --color-muted:           oklch(0.60  0.008 65);   /* 提示文字 */

  --color-primary:         oklch(0.63  0.135 40);   /* #C46954 Claude cinnamon */
  --color-primary-hover:   oklch(0.58  0.150 38);
  --color-primary-fg:      oklch(0.99  0.005 85);   /* 橙底白字 */

  --color-accent:          oklch(0.93  0.020 75);   /* cream accent bar */
  --color-border:          oklch(0.90  0.012 72);   /* 柔和描边 */
  --color-border-strong:   oklch(0.80  0.015 70);

  --color-success:         oklch(0.68  0.130 150);  /* sage green */
  --color-warn:            oklch(0.78  0.130 80);   /* honey */
  --color-danger:          oklch(0.60  0.180 25);   /* 绯红 · 非纯红 */
  --color-info:            oklch(0.65  0.100 230);  /* 淡蓝 · 低饱和 */

  /* ── Typography ── */
  --font-sans:   'Inter Variable', 'Inter', system-ui, sans-serif;
  --font-serif:  'Fraunces Variable', 'Fraunces', 'Newsreader', 'Source Serif Pro', Georgia, serif;
  --font-mono:   'Geist Mono', 'JetBrains Mono', ui-monospace, monospace;

  /* ── Radius ── 宽容圆角 */
  --radius-xs:  0.375rem;  /* 6px · chips / badges */
  --radius-sm:  0.625rem;  /* 10px · inputs */
  --radius-md:  0.875rem;  /* 14px · 一般组件 */
  --radius-lg:  1.125rem;  /* 18px · 卡片 */
  --radius-xl:  1.5rem;    /* 24px · 大容器 · modal */
  --radius-full: 9999px;   /* pill buttons / avatar */

  /* ── Shadow ── 极柔 · 暖色 tint */
  --shadow-xs: 0 1px 2px 0 rgb(55 40 30 / 0.04);
  --shadow-sm: 0 1px 3px 0 rgb(55 40 30 / 0.06), 0 1px 2px -1px rgb(55 40 30 / 0.04);
  --shadow-md: 0 4px 8px -2px rgb(55 40 30 / 0.08), 0 2px 4px -2px rgb(55 40 30 / 0.05);
  --shadow-lg: 0 10px 20px -4px rgb(55 40 30 / 0.10), 0 4px 8px -4px rgb(55 40 30 / 0.06);
  --shadow-xl: 0 20px 40px -8px rgb(55 40 30 / 0.12);
}

.dark {
  /* ── Dark mode · warm charcoal (非纯黑) ── */
  --color-background:      oklch(0.16 0.008 45);   /* #272421 */
  --color-surface:         oklch(0.20 0.010 45);
  --color-surface-elev:    oklch(0.24 0.012 45);
  --color-foreground:      oklch(0.96 0.008 80);
  --color-foreground-soft: oklch(0.80 0.010 75);
  --color-muted:           oklch(0.58 0.010 65);
  --color-primary:         oklch(0.70 0.140 42);
  --color-primary-hover:   oklch(0.75 0.145 42);
  --color-accent:          oklch(0.30 0.020 50);
  --color-border:          oklch(0.32 0.012 50);
  --color-border-strong:   oklch(0.45 0.015 55);
}
```

## 2. 字体层级

| 角色 | font-family | 尺寸 | 字重 | 用例 |
|---|---|---|---|---|
| **Display** (hero) | serif (Fraunces) | 40-56px | 400 italic | 登录页标题、仪表盘 "早上好, Joe" |
| **H1 Page** | serif | 30-32px | 400 | 页面大标题 |
| **H2 Section** | serif 或 sans | 22-24px | 500 | 段落 / 卡片头 |
| **H3 Sub** | sans | 16-18px | 600 | 小节 |
| **Body** | sans | 15-16px | 400 | 正文、表单 |
| **Body-sm** | sans | 13-14px | 400 | 辅助、提示 |
| **Label** | sans | 12-13px | 500 uppercase tracking-wide | 表单标签、列头 |
| **Mono** | mono | 13-14px | 500 | 数字、order_sn、代码 |

**关键偏爱**：
- **serif 要用斜体 `italic` 做 display** — 那是 Claude 温暖感的根
- 金额数字用 **`tabular-nums`** 对齐
- 中文配 **"PingFang SC" / "Noto Sans SC"**（macOS/Windows 已装），serif 配 **"Noto Serif SC"**

## 3. 组件样式（shadcn/ui 覆盖）

shadcn init 后**不走默认 New York/slate**，直接用 tokens 改 theme。CLI：
```bash
pnpm dlx shadcn@latest init
# 回答: style=Default · base=neutral · CSS vars=Yes
# 然后用本 doc 的 @theme 覆盖 color / radius / shadow
```

### 组件硬性约束

- **Button**：默认 `rounded-xl` · 非 `rounded-full`（老板按钮太长会像药丸）
- **Primary Button**：cinnamon bg · `shadow-sm` · hover 不变大，只 `shadow-md`
- **Ghost / Outline Button**：透明 bg + border · 用于次级动作
- **Card**：`rounded-lg` · `shadow-sm` · `border border-border` · 内边距 `p-6`
- **Input**：`rounded-sm` · 聚焦 ring 是 cinnamon 而非 blue
- **Dialog**：`rounded-xl` · overlay 是暖色 `bg-black/20 backdrop-blur-sm`
- **Badge**：`rounded-full` · 3 种: `default (accent)` / `success (sage)` / `danger (绯)`
- **Sheet (mobile drawer)**：`rounded-t-xl` · 粘底
- **Avatar**：圆形 · 如无图用首字母 + 暖色背景（seeded by name hash）
- **Data table**：无粗框 · row `border-b border-border/50` · 偶行 `bg-surface/50`

### 禁止的视觉元素（防止滑向默认商务风）

- ❌ 纯白 `#FFFFFF` 背景（用 `var(--color-background)` 米色）
- ❌ 硬角 `rounded-none` / `rounded-sm` 之外的直角
- ❌ 高饱和冷蓝 primary（换 cinnamon）
- ❌ 粗黑描边 `border-2` +（仅 `border-1`）
- ❌ 尖锐阴影 `shadow-[0_0_0_1px_black]`
- ❌ Material-Design 大色块 / Fluent-UI 彩色渐变（除非刻意做 dashboard 装饰）

## 4. 动效

- 页面切换：`transition-[opacity,transform] duration-200 ease-out`
- Hover：`duration-150 ease-out` · 颜色和阴影同步
- Modal：`duration-250 ease-out` scale from 0.96 → 1
- Loading：skeleton 用 `animate-pulse` + 柔米色 `bg-accent`
- Tap feedback (mobile)：`active:scale-[0.98] transition-transform duration-100`

## 5. 示例 · 登录页 snippet

```tsx
// web/src/app/[locale]/(web)/login/page.tsx
export default function LoginPage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-background px-6">
      <div className="w-full max-w-md space-y-8">
        <header className="space-y-2 text-center">
          <h1 className="font-serif text-4xl italic text-foreground">
            早上好
          </h1>
          <p className="text-foreground-soft">
            登录 Salon OS 管理你的店
          </p>
        </header>
        <Card className="rounded-lg shadow-sm">
          <CardContent className="p-8 space-y-5">
            <div className="space-y-2">
              <Label>手机号</Label>
              <Input className="rounded-sm" />
            </div>
            <div className="space-y-2">
              <Label>密码</Label>
              <Input type="password" className="rounded-sm" />
            </div>
            <Button className="w-full rounded-xl bg-primary text-primary-fg hover:bg-primary-hover">
              登录
            </Button>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
```

## 6. Mobile / PWA 额外规则（iPhone SE 375×667）

- 触控区最小 **44×44 px**（iOS HIG）
- 底部留 **safe-area-inset-bottom** 容纳 home indicator
- 大量卡片 → `rounded-md` 不 `rounded-xl`（小屏弧度太大视觉空间浪费）
- FAB（主 action）用 cinnamon 圆形 · 固定右下 · `shadow-lg`
- 列表 swipe action 用暖色 accent，不用红/绿色块

## 7. Brand 小元素

- **logo**：`Salon OS` · Fraunces italic · cinnamon
- **Favicon**：一个圆点 · cinnamon · `oklch(0.63 0.135 40)`
- **Splash screen** (PWA)：米色背景 + 居中小 logo

## 8. 资源引用

- **Fonts (Google / rsms)**:
  - Inter: https://rsms.me/inter/
  - Fraunces: https://fonts.google.com/specimen/Fraunces
  - Geist Mono: https://vercel.com/font
- **Icons**: `lucide-react`（shadcn 默认）· 线条风格对齐 Claude 感
- **参考**: claude.ai · Notion · Craft.do · Arc Browser · Linear（部分）

---

*Last updated: 2026-04-22*
