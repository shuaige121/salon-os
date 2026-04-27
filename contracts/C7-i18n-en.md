# C7 · i18n English Translation

> **谁做**:Sonnet Agent EN · 1-2h
> **依赖**:C2-C6 其一完成(有 zh-CN 字符可翻)· 严格说可以并行开始
> **产出**:`web/messages/en.json` 完整对齐 `web/messages/zh-CN.json`

## 范围

1. 读 `web/messages/zh-CN.json` 所有 key
2. 逐 key 翻译成 EN · 保持对应结构
3. 对业务 term 用 Joe 提过的 SG 正式用法:
   - 卡金 = "stored value" 不是 "card balance"
   - 赠送金 = "gift balance"
   - 手艺人 / 发型师 = "stylist"
   - 经理 = "manager"
   - 店长 = "store manager"
   - 美容 = "beauty service"
   - 美发 = "hair service"
   - 双签 = "dual approval"
   - 卖卡 = "membership sale"
   - 退卡 = "card refund"
4. 数字 / 货币 placeholder 用 ICU format:`{amount, number, ::currency/SGD}`
5. 日期 placeholder 用 `{date, date, medium}`
6. 法律 term(GST / CPF / FWL / SDL / IR8A / NRIC / E.164 / MOM / IRAS / ACRA / UEN)**保留英文原文**

## 验收

1. ✅ `web/messages/en.json` 存在 · key 结构与 zh-CN 100% 一致(用 diff 工具验)
2. ✅ 所有 ICU placeholder 保留
3. ✅ 专业术语用 SG 官方说法(见上)
4. ✅ next-intl locale switcher 切到 en 全页无 "missing translation"
5. ✅ commit:`feat(i18n): en.json complete · C7`

## 非目标

- 不做 ms(马来)/ ta(泰米尔)· C1 时已决砍
- 不做法律合同 / 政策页的 EN 翻译(需律师审 · 归 Joe)
- 不做 email 模板翻译(Phase 3 有 C3 WhatsApp template 处理)
