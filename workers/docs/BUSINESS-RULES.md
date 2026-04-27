# Business Rules — 人员成本 & 筛选公式

> 2026-04-22 · Joe 口述 · 累计多轮澄清 · 覆盖 dashboard v1 的错误算法

## 问题

`https://mrrj.leonardchow.work/` 和 `https://salon-dashboard-9e0.pages.dev/` 上的 "员工 P&L" 都不对：
- 很多员工**只有收入没有成本**（因为 hasSalary=false → monthly_base=null → cost=null）
- 3 年估算简单 `×1.17 CPF` 忽略 levy + 店租 + CNY bonus

## 正确的月成本公式（2026-04-22 最新）

```
monthly_total_cost = monthly_base_defaulted              (底薪 · null 默认 $2000)
                   + 200_000 cents                       ($2000 店租分摊 · 所有员工)
                   + nationality_overhead
```

### 默认值（关键 · "不知道的都这样算"）

| 字段 | 已知时 | 未知时默认 |
|---|---|---|
| `monthly_base_cents` | 从员工合同 | **`200_000` cents ($2000)** |
| `levy_cents_monthly` | 从 MOM FWL 实际档位（见下表） | **`69_200` cents ($692 · 最高档 conservative)** |
| `nationality` | SGP / MYS / CHN | **`other` → overhead=0** |
| `pass_type` | WP / SP / EP / PR / SGP | **null → 用 default levy** |

### SG Services Sector FWL 真实费率表（2024-2026 · MOM）

> Levy **跟国籍无关**，只看 pass type + skill + DRC 配额。MYS / CHN 外劳都按这张表。

| pass_type | tier | 月 levy |
|---|---|---:|
| WP (Work Permit) | Basic Skilled · R2 | **$450** ← salon 最常见 |
| WP (Work Permit) | Higher Skilled · R1 | $300 |
| S Pass | Tier 1 (超 quota) | **$650** |
| S Pass | Tier 2 (quota 内) | $330 |
| EP (Employment Pass) | 无 | **$0** |
| PR / Citizen | 无 | **$0** |

**实现建议**：
```sql
-- 未来建个 lookup table
CREATE TABLE IF NOT EXISTS fwl_rates (
  pass_type TEXT, tier TEXT, levy_cents INTEGER,
  PRIMARY KEY (pass_type, tier)
);
INSERT OR IGNORE INTO fwl_rates VALUES
  ('WP', 'R2_basic', 45000),  ('WP', 'R1_higher', 30000),
  ('SP', 'tier1', 65000),     ('SP', 'tier2', 33000),
  ('EP', '-', 0), ('PR', '-', 0), ('SGP', '-', 0);
```

当 scraper 抓到 `employees.pass_type + pass_tier` 后, `levy_cents_monthly` 按查表填。**未填前**用默认 $692 （overestimate · 老板偏好）。

### Nationality overhead（按国籍分支）

| 国籍 | 月调整项 (cents) | 说明 |
|---|---|---|
| **CHN**（中国人）| `+ levy_cents_monthly + 692 × 8 × 100` (=+$5,536) | WP / S Pass levy (最高档 $692) + 额外 $5,536 |
| **MYS**（马来西亚人）| `+ levy_cents_monthly + 692 × 2 × 100` (=+$1,384) | **也交 levy**（与 CHN 同机制 · joe 澄清） |
| **SGP**（新加坡人）| `- 692 × 100 + CAST(base × 0.17 AS INTEGER)` | 不交 levy(反扣 $692) + **雇主 CPF 17%** |
| **other** | `+ 0` | PR / LTVP 暂保守 |

> **2026-04-22 确认**: SGP 除反扣 $692 外, **还要加 17% 雇主 CPF**（基于 `monthly_base_defaulted`，未录薪的按 $2000 默认 → 17% = $340）。

### CNY Bonus (年终 · 新增)

- 员工**工作期间跨过任一农历新年 (CNY)** → 每跨一次 **+ $5,000 cents_bonus = 500_000 cents**
- 判据: `hired_at ≤ cny_date ≤ COALESCE(resigned_at, TODAY)`
- CNY 日期表（近 16 年）见下 `cny_dates` 表

```
cny_bonus_total_cents = COUNT(cny_date in [hired_at, resigned_at or today]) × 500_000
```

### ⭐ **实际成本 = `monthly_total_cost × tenure_months + cny_bonus_in_tenure`** (2026-04-23)

**不再用固定 36 个月**，改按员工**实际工作月数**累加 · "做多少月算多少月" · 新员工不被虚高扣成本 · 老员工公平累加。

```
tenure_months = CEIL(
  (COALESCE(resigned_at, TODAY) − COALESCE(hired_at, MIN(orders.create_time where emp=e), '2017-01-01'))
  / 30.44 days
)
MIN(tenure_months) = 1  -- 即使首日, 也算 1 个月成本
```

```
actual_cost_cents = monthly_total_cost_cents × tenure_months + cny_bonus_in_tenure
cny_bonus_in_tenure = COUNT(cny_date BETWEEN hired_at AND COALESCE(resigned_at, TODAY)) × 500_000
```

### 净贡献 = `service_revenue − actual_cost`

- **两边都用相同时间窗口**（都是 employee 的完整 tenure）· 口径一致
- **不加 `create_amount`**（防员工既服务又结账双算）
- `service_revenue` 扣退款 · 来自 `orders WHERE employee_id=e.id AND is_refund=0 → SUM(amount_cents)`
- 全部员工都有数字（hired_at null → fall back `MIN(orders.create_time)` · 再 fall back `2017-01-01`）

## 具体举例（按实际工作月数）

| 员工 | 国籍 | monthly_base | monthly_cost | tenure | CNY crossed | **actual_cost** |
|---|---|---:|---:|---:|---:|---:|
| 中国外劳（2017 入职 · 在职）| CHN | $2000 默认 | **$10,228** | 100 月 | 9 | 10228×100+9×5000 = **$1,067,800** |
| 大马员工（2022 入职 · 在职）| MYS | $2500 | **$6,576** | 53 月 | 4 | 6576×53+4×5000 = **$368,528** |
| 新加坡员工（2020 入职 · 在职）| SGP | $3000 | **$4,818** | 77 月 | 6 | 4818×77+6×5000 = **$401,586** |
| 未知国籍（2024 入职）| other | $2000 默认 | **$4,000** | 29 月 | 2 | 4000×29+2×5000 = **$126,000** |
| 新入职（2026-04 入职）| CHN | $2000 默认 | **$10,228** | 1 月 | 0 | = **$10,228** |

> **旧"3 年估算"列保留作对比参考**（仍可加在 SQL view）, 但 KPI 口径用 `actual_cost_cents` 对 `service_revenue`。

## 692 的含义（待 Joe 确认）

- 可能是 SGD Foreign Worker Levy 某个 tier 的月费（Services sector WP holder ~ S$400-700/月）
- 或业务中特定的成本基线
- **TODO**：下次跟 Joe 对账时标清具体来源

## 实现位置

- **不在 scraper**：scraper 只落库原始 `monthly_base_cents` + `nationality` + `levy_cents_monthly`
- **在报表 / dashboard 生成器**：把上面公式写成 SQL view 或 TS 函数
- **归一化到 cents**：所有乘 100；避免浮点

## SQL · 最终 view 实现

### CNY 日期表（migration 0002 建 · 10 年数据 hardcode）

```sql
CREATE TABLE IF NOT EXISTS cny_dates (
  year INTEGER PRIMARY KEY,
  date TEXT NOT NULL  -- YYYY-MM-DD
);
INSERT OR IGNORE INTO cny_dates VALUES
  (2015, '2015-02-19'), (2016, '2016-02-08'), (2017, '2017-01-28'),
  (2018, '2018-02-16'), (2019, '2019-02-05'), (2020, '2020-01-25'),
  (2021, '2021-02-12'), (2022, '2022-02-01'), (2023, '2023-01-22'),
  (2024, '2024-02-10'), (2025, '2025-01-29'), (2026, '2026-02-17'),
  (2027, '2027-02-06'), (2028, '2028-01-26'), (2029, '2029-02-13'),
  (2030, '2030-02-03');
```

### 月成本 view（用默认值）

```sql
CREATE VIEW v_employee_monthly_cost AS
SELECT
  e.id,
  e.name,
  e.nationality,
  COALESCE(e.monthly_base_cents, 200000) AS monthly_base_cents,  -- 默认 $2000
  COALESCE(e.levy_cents_monthly, 69200)  AS levy_cents_monthly,  -- 默认 $692 最高档
  (
    COALESCE(e.monthly_base_cents, 200000)
    + 200000                                 -- $2000 店租分摊
    + CASE e.nationality
        WHEN 'CHN' THEN COALESCE(e.levy_cents_monthly, 69200) + (692 * 8 * 100)
        WHEN 'MYS' THEN COALESCE(e.levy_cents_monthly, 69200) + (692 * 2 * 100)
        WHEN 'SGP' THEN -692 * 100 + CAST(COALESCE(e.monthly_base_cents, 200000) * 0.17 AS INTEGER)
        ELSE 0
      END
  ) AS monthly_total_cost_cents
FROM employees e;
```

### tenure + CNY bonus view (实际工作月数)

```sql
CREATE VIEW v_employee_tenure AS
SELECT
  e.id,
  -- start: hired_at or 首单日 or 2017-01-01
  COALESCE(
    SUBSTR(e.hired_at, 1, 10),
    (SELECT MIN(SUBSTR(o.create_time, 1, 10)) FROM orders o WHERE o.employee_id = e.id),
    '2017-01-01'
  ) AS tenure_start,
  -- end: resigned_at or 今天
  COALESCE(SUBSTR(e.resigned_at, 1, 10), DATE('now')) AS tenure_end,
  -- tenure_months = CEIL((end - start) / 30.44), min 1
  MAX(1, CAST(
    (julianday(COALESCE(SUBSTR(e.resigned_at, 1, 10), DATE('now')))
     - julianday(COALESCE(
          SUBSTR(e.hired_at, 1, 10),
          (SELECT MIN(SUBSTR(o.create_time, 1, 10)) FROM orders o WHERE o.employee_id = e.id),
          '2017-01-01'
       ))) / 30.44 + 0.9999 AS INTEGER
  )) AS tenure_months
FROM employees e;

CREATE VIEW v_employee_cny_bonus AS
SELECT
  t.id,
  (SELECT COUNT(*) FROM cny_dates c
     WHERE c.date >= t.tenure_start AND c.date <= t.tenure_end) AS cny_crossed,
  (SELECT COUNT(*) FROM cny_dates c
     WHERE c.date >= t.tenure_start AND c.date <= t.tenure_end) * 500000 AS cny_bonus_cents
FROM v_employee_tenure t;
```

### 实际 cost + profit view (按实际月数)

```sql
CREATE VIEW v_employee_pnl_lifetime AS
SELECT
  m.id,
  m.name,
  m.nationality,
  m.monthly_base_cents,
  m.monthly_total_cost_cents,
  t.tenure_months,
  t.tenure_start,
  t.tenure_end,
  b.cny_crossed,
  -- ⭐ 实际成本 = monthly_cost × 实际月数 + CNY bonus
  (m.monthly_total_cost_cents * t.tenure_months + COALESCE(b.cny_bonus_cents, 0)) AS actual_cost_cents,
  -- 参考保留: 3 年估算（仅供对比 · 不推荐用作 KPI）
  (m.monthly_total_cost_cents * 36 + COALESCE(b.cny_bonus_cents, 0)) AS est_3y_cost_cents,
  (SELECT COUNT(*) FROM orders o WHERE o.employee_id = m.id AND o.type = 'consume' AND o.is_refund = 0) AS service_count_consume,
  (SELECT COUNT(*) FROM orders o WHERE o.employee_id = m.id AND o.is_refund = 0) AS service_count_all,
  (SELECT COALESCE(SUM(amount_cents), 0) FROM orders o WHERE o.employee_id = m.id) AS service_revenue_cents,
  (SELECT COUNT(*) FROM orders o WHERE o.employee_id = m.id AND o.is_refund = 1) AS refund_touches,
  -- ⭐ 净贡献 = service revenue − actual cost（按实际月数 · 口径一致）
  (
    (SELECT COALESCE(SUM(amount_cents), 0) FROM orders o WHERE o.employee_id = m.id)
    - (m.monthly_total_cost_cents * t.tenure_months + COALESCE(b.cny_bonus_cents, 0))
  ) AS profit_lifetime_cents
FROM v_employee_monthly_cost m
LEFT JOIN v_employee_tenure t ON t.id = m.id
LEFT JOIN v_employee_cny_bonus b ON b.id = m.id;
```

## Migration 文件: `0002_cost_views.sql`（待后续 agent 建）

把**上面 4 个 DDL**（`cny_dates` + `v_employee_monthly_cost` + `v_employee_cny_bonus` + `v_employee_pnl_3y`）原样放 `scraper/migrations/0002_cost_views.sql` · apply 顺序：
1. `CREATE TABLE cny_dates` + `INSERT` 16 条
2. `CREATE VIEW v_employee_monthly_cost`
3. `CREATE VIEW v_employee_cny_bonus`
4. `CREATE VIEW v_employee_pnl_3y` （JOIN 前两 view）

apply 后所有员工都有 cost / profit 数字（没有 null）。

## Dashboard 重做清单（未来）

- [ ] 把 `nationality` 字段入库（目前 359 员工全部 nationality=NULL，Joe 需要提供或从 Excel 推断）
- [ ] 按 MOM 更新 levy 金额（2026 standard）
- [ ] 改 dashboard 生成器脚本使用上面公式
- [ ] 把 692 的来源备注清楚（单独 note）
