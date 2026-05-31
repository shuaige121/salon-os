# 新加坡服务业(美容美发)用工合规 · salon-os 落地参考

> 由多 agent 从官方源(mom.gov.sg / cpf.gov.sg / iras.gov.sg)研究汇总(2026-06-01)。规管数字仅引用已确认来源;⚠️ 标注的为未能从官方逐行确认、需人工复核项。
>
> **系统已实现**:CPF 费率矩阵(Table1/2/3, OW 月顶 S$8,000)、WP levy 服务业边际分档(DRC 35%, T1/T2/T3)、S Pass levy(单一 $650)、SDL(0.25%/min$2/max$11.25/cap$4500)、HR 数据完整性门禁(`/api/payroll/readiness`)、缴纳摘要(`/api/payroll/runs/:id/statutory`)。
> **尚未实现(本文档列出供后续)**:外劳 quota/LQS 自动校验、PR Full-rate(需 CPF Board 批)、CPF 低薪过渡档($50–$750)、IR8A AIS 文件导出、S Pass 合格薪金校验、**超额扣款结转下月(carry-forward)**(单月扣款>应发时, 系统现 clamp gross/net 到 0 并如实记 deduction_cents, 但未自动把未回收差额结转下月)。

---

# 新加坡服务业(美容美发连锁)用工合规 — salon-os 落地参考

> 适用范围:Private Sector / 非退休金雇员,Services sector。所有数字仅引用上文已确认来源;凡来源标注"未确认/需人工复核"的,本文一律标 ⚠️ 并不写死。

---

## 一、费率与规则总表

### 1.1 CPF 缴交率矩阵(自 2026-01-01 起生效,月薪 > $750 全额档)

OW 月封顶 **$8,000/月**(注:用户原给 $7,400 已过时);年度 CPF 薪资封顶 **$102,000**;AW 年封顶 = `102,000 − 当年已计 CPF 的 Total OW`。

| 年龄段 | 身份/表 | 雇主% | 雇员% | Total% | OW 月封顶总额 | OW 月封顶雇员额 |
|---|---|---|---|---|---|---|
| ≤55 | 公民 / PR≥3年 (Table 1) | 17 | 20 | 37 | $2,960 | $1,600 |
| >55–60 | 公民 / PR≥3年 | 16 | 18 | 34 | $2,720 | $1,440 |
| >60–65 | 公民 / PR≥3年 | 12.5 | 12.5 | 25 | $2,000 | $1,000 |
| >65–70 | 公民 / PR≥3年 | 9 | 7.5 | 16.5 | $1,320 | $600 |
| >70 | 公民 / PR≥3年 | 7.5 | 5 | 12.5 | $1,000 | $400 |

**PR 第1年 Graduated G/G (Table 2,默认):** ≤55 4+5=9% | >55–60 4+5=9% | >60–65 3.5+5=8.5% | >65 3.5+5=8.5%
**PR 第2年 Graduated G/G (Table 3):** ≤55 9+15=24% | >55–60 6+12.5=18.5% | >60–65 3.5+7.5=11% | >65 3.5+5=8.5%
**PR 第1年 Full/Graduated F/G (Table 4,需联名申请获批):** ≤55 17+5=22% | >55–60 16+5=21% | >60–65 12.5+5=17.5% | >65–70 9+5=14% | >70 7.5+5=12.5%
**PR 第2年 Full/Graduated F/G (Table 5,需申请获批):** ≤55 17+15=32% | >55–60 16+12.5=28.5% | >60–65 12.5+7.5=20% | >65–70 9+5=14% | >70 7.5+5=12.5%

**年龄段切换规则:** 雇员过 55/60/65/70 岁生日的**次月第一天**起改用新年龄段费率。

**低薪过渡分档:**
- 月薪 ≤$50:不缴
- >$50–$500:仅雇主按全 Total% 缴,雇员 Nil
- >$500–$750:雇员份额 = 系数×(TW−$500)(如公民 ≤55 为 0.6×(TW−$500)),雇主仍按全额
- >$750:适用全额 OW/AW 费率

**计算步骤(官方):** ① 总贡献四舍五入到整元(<0.5 舍,≥0.5 进);② 雇员份额向下取整到整元;③ 雇主份额 = 总贡献 − 雇员份额。

⚠️ **未确认/需逐人核对:** PR 默认 G/G(Table 2/3);落 F/G(Table 4/5)或 Full/Full(Table 1)须雇主+雇员**联名向 CPF Board 申请获批**后才适用,系统不能擅自套用。PR 年限起算口径(以获 PR 当月起算)建议在 CPF 通知函/系统逐人核对。

### 1.2 Work Permit levy(服务业,月费,现行)

DRC = **35%**;日费公式 = `ceil(月费 × 12 / 365, 分)`,仅用于当月未做满整月者。

> 标签方向注意:官方 PDF 表头列序为 **Higher-skilled(R1) / Basic-skilled(R2)**。**Basic-skilled 月费较高**,勿写反。

| Tier(外劳占比) | Higher-skilled(R1) 月 | Basic-skilled(R2) 月 | R1 日费 | R2 日费 |
|---|---|---|---|---|
| T1 ≤10% | $300 | $450 | $9.87 | $14.80 |
| T2 >10%–25% | $400 | $600 | $13.16 ⚠️ | $19.73 ⚠️ |
| T3 >25%–35% | $600 | $800 | $19.73 ⚠️ | $26.31 ⚠️ |

⚠️ T1 的 $9.87 / $14.80 在官方 process/construction 页有原文;T2/T3 日费($13.16/$19.73/$26.31)为按官方公式推算,MOM 服务业页未逐行登出,标注待官方逐行确认。

**2028 起(确切生效月日 ⚠️ 未在 live 页明确,仅"from 2028"):** 现 T1 与 T2 合并 → Higher $400 / Basic $600(即当前 T2 价);T3 不变 $600/$800。

**Higher-skilled(R1)资格:** 满足任一 —(a)trade test 证书;(b)diploma 及以上;(c)固定月薪 ≥$1,600 且在新持 WP 满 4 年。另:非马来西亚籍 hotel/retail/F&B 工人须达 WPLN 听说 level 4。⚠️ 单证书=R1 的逐项判定逻辑未逐条核,需按 skilled-worker-levy 页逐行核对。

### 1.3 S Pass levy + 资格(服务业)

| 项 | 值 | 生效/备注 |
|---|---|---|
| 月征费 | **$650/月**(单一,无 T1/T2 分档) | 自 2025-09-01 harmonised(原 T1 $550→$650,T2 维持 $650) |
| 日费率 | **$21.37/天** | 未满整月 |
| sub-DRC 配额 | 总劳动力 **10%** | 服务业 |
| 合格薪金(新申请,2025-09-01 起) | $3,300/月起,45岁及以上 $4,800/月 | 随年龄从 23 岁递进 |
| 合格薪金(续签,2025-09-01–2026-08-31 到期) | $3,150/月起,45+ $4,650/月 | 过渡值 |
| 合格薪金(续签,2026-09-01 起到期) | $3,300/月起,45+ $4,800/月 | |

> **重要纠正:** S Pass **没有**服务业专属 T1/T2/T3 $450/$600/$800 分档 —— 那是 WP levy 表。S Pass 现为单一 $650/月。
> 金融服务业(对比,非本客户主业):新申请 $3,800 / 45+ $5,650。

⚠️ **未确认:** 2027-01-01 起进一步上调($3,600 服务业 / 45+ $5,100)出现在 live eligibility 页,但未在 COS 2025 factsheet 确认,需人工再核。

### 1.4 外劳配额 + 本地工 LQS 计法

| 项 | 规则 |
|---|---|
| 服务业 DRC(WP+SP 合计) | 总劳动力 35% |
| S Pass sub-DRC | 总劳动力 10% |
| 可雇外劳总上限 | `floor(LQS_count × 0.538462)`(即 LQS×Quota/(100%−Quota)) |
| 总劳动力 | `LQS_count + 已签发 WP + 已签发 S Pass`(**不含 EP**) |
| S Pass 可雇数 | `floor(10% × (total_workforce + 1))` |
| LQS count(本地工) | 近三个月申报 CPF 的本地工平均数;每周六更新 |

**本地工计数门槛(至 2026-06-30):** 月薪 ≥$1,600 计 1.0 人;≥$800 且 <$1,600 计 0.5 人;<$800 不计。
**LQS 上调:自 2026-07-01 起全职 LQS $1,600 → $1,800。** 现行兼职时薪门槛 gross ≥$10.50/小时。
**谁算本地员工:** 以 contract of service 受雇、CPF 在同一公司账户申报的 SC/PR(含公司董事)。不计:独资/合伙 business owner、同时从 ≥3 个雇主领薪缴 CPF 者、平台工、低于门槛者。

⚠️ **未确认:** 2026-07-01 LQS 上调后,0.5 计的下限/区间(搜索提及或变 ≥$900 且 <$1,800)MOM 正文仅明确写了全职 $1,600→$1,800,半计门槛需 7-1 前后复核。服务业 NTS sub-DRC(搜索提及 8%)未逐页确认。

### 1.5 SDL(技能发展税)

| 项 | 值 |
|---|---|
| 费率 | 月度总工资(含当月奖金/津贴)的 **0.25%** |
| 每员工每月最低 | $2(月薪 <$800) |
| 每员工每月最高 | $11.25(月薪 >$4,500) |
| 应税工资上限 | $4,500/月($4,500×0.25%=$11.25 校验一致) |
| 适用范围 | 在新加坡工作的**所有员工**(含外籍) |
| 汇总取整 | 逐员工算后汇总,总额**向下取整到整元** |

⚠️ **未确认:** "14 天内缴 + 逾期 10% 年化罚息"来自二手来源,需在 CPF 官方缴款页核实;兼职/临时/散工逐字措辞需在 SSG 官方页核。

---

## 二、可灌入系统的配置(payroll_rule_versions.rules_json)

### cpf

```json
{
  "rule_type": "cpf",
  "effective_date": "2026-01-01",
  "ow_ceiling_monthly": 8000,
  "annual_cpf_salary_ceiling": 102000,
  "aw_ceiling_formula": "102000 - total_ordinary_wage_subject_to_cpf_ytd",
  "total_wages_rule": "TW = OW + AW; OW capped 8000/month; AW capped by annual formula",
  "age_band_switch_rule": "new band applies from 1st day of month after 55/60/65/70 birthday",
  "rounding": {
    "total_contribution": "round_to_nearest_dollar (>=0.5 up)",
    "employee_share": "round_down_to_dollar",
    "employer_share": "total_minus_employee"
  },
  "wage_band_gt_750": {
    "citizen_or_pr_3rd_year_onwards_table1": {
      "55_and_below":   {"er": 17,   "ee": 20,   "total": 37,   "ow_max_total": 2960, "ow_max_ee": 1600},
      "above_55_to_60": {"er": 16,   "ee": 18,   "total": 34,   "ow_max_total": 2720, "ow_max_ee": 1440},
      "above_60_to_65": {"er": 12.5, "ee": 12.5, "total": 25,   "ow_max_total": 2000, "ow_max_ee": 1000},
      "above_65_to_70": {"er": 9,    "ee": 7.5,  "total": 16.5, "ow_max_total": 1320, "ow_max_ee": 600},
      "above_70":       {"er": 7.5,  "ee": 5,    "total": 12.5, "ow_max_total": 1000, "ow_max_ee": 400}
    },
    "pr_year1_GG_table2": {
      "55_and_below": {"er": 4, "ee": 5, "total": 9},
      "above_55_to_60": {"er": 4, "ee": 5, "total": 9},
      "above_60_to_65": {"er": 3.5, "ee": 5, "total": 8.5},
      "above_65": {"er": 3.5, "ee": 5, "total": 8.5}
    },
    "pr_year2_GG_table3": {
      "55_and_below": {"er": 9, "ee": 15, "total": 24},
      "above_55_to_60": {"er": 6, "ee": 12.5, "total": 18.5},
      "above_60_to_65": {"er": 3.5, "ee": 7.5, "total": 11},
      "above_65": {"er": 3.5, "ee": 5, "total": 8.5}
    },
    "pr_year1_FG_table4_requires_approval": {
      "55_and_below": {"er": 17, "ee": 5, "total": 22},
      "above_55_to_60": {"er": 16, "ee": 5, "total": 21},
      "above_60_to_65": {"er": 12.5, "ee": 5, "total": 17.5},
      "above_65_to_70": {"er": 9, "ee": 5, "total": 14},
      "above_70": {"er": 7.5, "ee": 5, "total": 12.5}
    },
    "pr_year2_FG_table5_requires_approval": {
      "55_and_below": {"er": 17, "ee": 15, "total": 32},
      "above_55_to_60": {"er": 16, "ee": 12.5, "total": 28.5},
      "above_60_to_65": {"er": 12.5, "ee": 7.5, "total": 20},
      "above_65_to_70": {"er": 9, "ee": 5, "total": 14},
      "above_70": {"er": 7.5, "ee": 5, "total": 12.5}
    }
  },
  "low_wage_phasein": {
    "le_50": "nil",
    "gt_50_to_500": "employer pays full total% on TW, employee nil",
    "gt_500_to_750": "employee_share = coeff*(TW-500); citizen<=55 coeff=0.6",
    "gt_750": "full OW/AW rates apply"
  },
  "pr_default_table": "GG (Table 2/3) unless joint full-rate application approved by CPF Board"
}
```

### sdl

```json
{
  "rule_type": "sdl",
  "rate": 0.0025,
  "min_per_employee_monthly": 2.00,
  "max_per_employee_monthly": 11.25,
  "wage_cap_monthly": 4500.00,
  "min_wage_threshold_monthly": 800.00,
  "wage_base": "monthly_total_wages_incl_bonus_allowance_paid_that_month",
  "applies_to": "all_employees_in_singapore_including_foreign",
  "total_rounding": "round_down_to_nearest_dollar",
  "currency": "SGD"
}
```

### wp_levy

```json
{
  "rule_type": "wp_levy",
  "sector": "services",
  "drc_pct": 35,
  "daily_levy_formula": "ceil(monthly*12/365, 2)",
  "skill_label_note": "basic_skilled (R2) has HIGHER monthly levy than higher_skilled (R1)",
  "current": {
    "tier1_le_10pct":      {"higher_skilled": 300, "basic_skilled": 450, "higher_daily": 9.87,  "basic_daily": 14.80},
    "tier2_gt10_to_25pct": {"higher_skilled": 400, "basic_skilled": 600, "higher_daily": 13.16, "basic_daily": 19.73, "daily_unverified": true},
    "tier3_gt25_to_35pct": {"higher_skilled": 600, "basic_skilled": 800, "higher_daily": 19.73, "basic_daily": 26.31, "daily_unverified": true}
  },
  "from_2028": {
    "effective_exact_date_unverified": true,
    "merged_t1_t2_le_25pct": {"higher_skilled": 400, "basic_skilled": 600},
    "tier3_gt25_to_35pct":   {"higher_skilled": 600, "basic_skilled": 800}
  },
  "higher_skilled_r1_eligibility": {
    "any_of": ["trade_test_certificate", "diploma_or_higher", "fixed_monthly_salary>=1600 AND wp_years>=4"],
    "extra_non_malaysian_hotel_retail_fnb": "WPLN listening+speaking level 4"
  }
}
```

### sp_levy

```json
{
  "rule_type": "sp_levy",
  "sector": "services",
  "monthly_levy": 650,
  "daily_rate": 21.37,
  "effective_from": "2025-09-01",
  "tier_note": "harmonised single rate; no T1/T2 split (was T1 550 / T2 650)",
  "sub_drc_quota_pct": 10,
  "quota_basis": "percentage_of_company_total_workforce",
  "sp_quota_formula": "floor(0.10 * (total_workforce + 1))",
  "qualifying_salary": {
    "new_from_2025_09_01": {"min_monthly": 3300, "age_45_plus": 4800, "progressive_from_age": 23},
    "renewal_expiring_2025_09_01_to_2026_08_31": {"min_monthly": 3150, "age_45_plus": 4650},
    "renewal_from_2026_09_01": {"min_monthly": 3300, "age_45_plus": 4800},
    "from_2027_01_01_unverified": {"min_monthly": 3600, "age_45_plus": 5100}
  }
}
```

### quota_lqs(辅助配置,供配额引擎)

```json
{
  "rule_type": "quota_lqs",
  "sector": "services",
  "drc_total_pct": 35,
  "sp_sub_drc_pct": 10,
  "max_mw_formula": "floor(LQS_count * 0.538462)",
  "total_workforce_formula": "LQS_count + issued_WP + issued_SPass (exclude EP)",
  "lqs_count_rule": {
    "full_count_threshold_monthly_until_2026_06_30": 1600,
    "full_count_threshold_monthly_from_2026_07_01": 1800,
    "half_count_lower_threshold": 800,
    "full_count": 1.0, "half_count": 0.5, "below": 0,
    "half_count_band_after_2026_07_01_unverified": ">=900 and <1800"
  },
  "lqs_hourly_gross_current": 10.50,
  "lqs_count_averaging_months": 3,
  "rounding": "floor_to_whole_number"
}
```

---

## 三、HR 数据时效依赖 —— 算薪前数据完整性检查清单

系统要准算 CPF/SDL/levy/配额,以下字段必须由 HR 及时维护。任一缺失或过期 → 该员工当月算薪应被拦截(hard block)或打 warning。

| # | 字段 | 影响的计算 | 时效要求 / 风险 | 拦截级别 |
|---|---|---|---|---|
| 1 | 入职日 / 离职日 | CPF 起止、levy 按日计、LQS count | 月中入离职 → 按日 prorate;漏更新会多算/少算 levy | Hard |
| 2 | 居民身份(SC/PR/WP/SP/EP) | 选 CPF 表 vs 仅 levy vs 不缴 | 身份变更(如 WP→PR 获批)当月切换,影响极大 | Hard |
| 3 | PR 起算日 + PR 类型(年限 + G/G 或 F/G) | CPF Table 2/3/4/5 选表 | PR Year1/2 跨月自动进阶;F/G 须有 CPF 获批记录,否则默认 G/G | Hard |
| 4 | 出生日期(DOB) | CPF 年龄段、S Pass 合格薪金、levy 无关 | 过 55/60/65/70 生日 → 次月1日切费率 | Hard |
| 5 | Work pass 类型 + skill tier(R1/R2) | WP levy 档位、S Pass $650 | R1 资格证(trade test/diploma/4年+$1600)须有验证记录,否则按 R2 较高费率 | Hard |
| 6 | 底薪 / OW / 当月 AW(奖金津贴) | CPF、SDL、LQS 计数门槛 | AW 须计入发放当月;底薪决定 LQS 是否计 1.0/0.5/0 | Hard |
| 7 | CPF status(是否需缴、Agency 基金 CDAC/MBMF/SINDA/ECF) | CPF EZPay 必填、社区基金捐款 | 外籍员工不缴 CPF 但缴 SDL;Agency 选了则 Agency Fund 必填 | Hard |
| 8 | CPF Account No.(=NRIC/FIN)、姓名(as per NRIC) | CPF EZPay 提交必填 | 错号 → 提交失败 | Hard |
| 9 | Employment Status(全职/兼职/董事) | LQS count、AIS 门槛(≥5人)、配额 | 影响本地工计数与是否强制 AIS | Soft→Hard |
| 10 | 公司整体:LQS count、已签发 WP/SP 数 | DRC/sub-DRC 配额、levy tier 判定 | 每周六更新;近三月平均;新增外劳前须校验未超额 | Hard(配额校验) |

**算薪前批量校验顺序建议:**
1. 每名在职员工:身份 + DOB + pass tier + 底薪/AW 齐 → 否则列入异常清单。
2. PR 员工:核 PR 起算日与 G/G / F/G 标记;F/G 须有 CPF 获批附件。
3. 跨月生日(55/60/65/70)/ PR 进阶 / pass 到期者 → 标"本月费率切换"。
4. 公司层:LQS count、WP/SP 在册数 → 算 DRC/sub-DRC 余额,超额拦截新增。
5. 全部 PASS 后才进 CPF/SDL/levy 计算引擎。

---

## 四、缴纳与申报流程 + 系统如何简化

### 4.1 CPF 月度缴款

| 维度 | 内容 |
|---|---|
| 到期日 | 当月最后一天 |
| 付款截止 | 次月 **14 日**前(逢周末/公假顺延至下一工作日);逾期执法 |
| 迟缴利息 | **1.5%/月**,从到期日次日起计,最低 $5;公式 `contribution × 0.015 × days_late / days_in_month`,向下取整到整元(⚠️ 勿对客户报"18% p.a.",非官方原文措辞) |
| 渠道 | Direct Debit(eGIRO,官方推荐)/ PayNow QR(提交当日 23:59 前扫码) |
| 提交方式 | CPF EZPay(含自动计算,**仅私营雇主**)/ ESI(固定工资自动月扣)/ FTP |
| 所需数据(每员工) | CPF Account No.*、Name as per NRIC*、OW*、AW*、DOB、Citizenship、PR Start Date+Type、Employment Status、SDL Payable、Agency(选填) |
| 系统自动算 | CPF To Be Paid(雇主+雇员)、本地员工 SDL、迟缴利息、PR G/G→F/G 进阶追踪;**外籍员工 SDL 需雇主自填** |

**系统可代生成:** ① CPF EZPay 兼容的批量导入文件(MS Excel 模板另存 `.csv`,注意导入会**替换全部员工记录**);② 提交前对账摘要(CPF To Be Paid + SDL + 迟缴利息);③ 缴纳日历提醒(到期=月末,截止=次月14日,自动顺延工作日);④ 留存提交后 PDF 确认 + email acknowledgement。

### 4.2 SDL

| 维度 | 内容 |
|---|---|
| 缴纳 | 一般随 CPF 月度缴款由 CPF Board 代收,拨入 Skills Development Fund |
| 截止 | ⚠️ "月结束后 14 天内"来自二手来源,需在 CPF 官方缴款页核实 |
| 所需数据 | 每员工月度总工资(含当月奖金/津贴) |
| 系统代生成 | 逐员工 SDL(0.25%,$2 下限 / $11.25 上限)→ 汇总向下取整;并入 CPF EZPay 摘要 |

### 4.3 外劳 Levy(WP + S Pass)

| 维度 | 内容 |
|---|---|
| 账单 | 每月第 3 个工作日起在 MOM『Check and Pay Levy』门户可看 |
| 截止 / GIRO 扣账 | 次月 **17 日**(逢周末/公假顺延下一工作日);扣账结果扣款后 2 工作日可查 |
| 渠道 | GIRO(MOM 推荐)/ PayNow QR |
| 迟缴罚款 | `2% × (1/当月天数) × 未缴额 × 当月逾期天数`;算出 <$20 则取「$20 或 未缴额30%」较低者;最低 $20,封顶未缴额 30% |
| 漏缴后果 | 连续 2 个月漏缴 → 下月吊销现有 WP/SP,冻结新申请/续签,MOM 可法律追讨;关联公司可能连带被禁 |
| 所需数据 | 在册 WP/SP 人数 + 各自 tier(R1/R2)+ 入离职日(按日计)+ 外劳占比(定 tier) |

**系统可代生成:** ① Levy 对账表(按员工 × tier × 在职天数算应缴月费/日费,与 MOM 账单逐人比对找差异);② tier 判定辅助(R1 资格证齐否);③ DRC/sub-DRC 余额监控(超额预警);④ 缴纳日历提醒(账单第3工作日 / 截止17日 / GIRO 余额充足提醒)。

### 4.4 IRAS 年度报税(AIS / IR8A)

| 维度 | 内容 |
|---|---|
| 强制门槛 | 前一年有 **≥5 名员工**(含全/兼职、董事、董事会成员)即强制;入了即使后续跌破仍须续参(Income Tax Act s68(2)) |
| 截止 | 每年 **3 月 1 日**前电子提交上一年收入;AIS 雇主无需再派纸质 IR8A |
| 表格 | IR8A(主表)、Appendix 8A(实物福利)、Appendix 8B(股票期权)、IR8S(CPF 超额) |
| 提交方式 | myTax Portal『Submit Employment Income Records』在线 / 接 AIS API 的薪资软件直传;须经 Corppass 取得该服务 Approver 角色 |
| 罚则 | 一经定罪可处 ≤$5,000 罚款,无力缴付者 ≤6 个月监禁 |

**系统可代生成:** ① 接 AIS API 直接生成并向 IRAS 提交 IR8A 文件集(IRAS 仅校验技术格式);② 全年薪资/CPF/奖金按 IR8A 字段自动归集,识别需附 8A/8B/IR8S 的员工;③ 报税日历提醒(3-1 截止,提前预警);④ 留存提交回执。

⚠️ **IR8A 逐项字段、YA2026 起 IR8S/附表适用范围变化** 未从官方正文逐字抓取,以 IRAS『Explanatory Notes on Form IR8A and Appendix 8A for YA2026』PDF 为准。

---

### 统一缴纳/申报日历(系统提醒清单)

| 事项 | 频率 | 关键日 |
|---|---|---|
| CPF + SDL 缴款 | 月 | 到期=月末;截止=次月 14 日(顺延工作日) |
| WP/SP Levy | 月 | 账单=次月第3工作日;截止/GIRO 扣账=次月 17 日(顺延工作日) |
| AIS / IR8A | 年 | 3 月 1 日 |
| LQS 调整窗口 | 一次性 | 2026-07-01 全职 LQS $1,600→$1,800(7月前调薪以保本地工 1.0 计数) |

> 全文凡标 ⚠️ 项,在写死进系统或对客户出具合规承诺前须人工复核官方当期页面/PDF;PR 的 F/G 选表、R1 skill tier 判定、levy 日费 T2/T3、2026-07-01 半计门槛、2027/2028 变动为优先复核项。