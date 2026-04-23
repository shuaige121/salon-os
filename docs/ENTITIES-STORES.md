# Entities × Stores — Dan Hana Group

> 10 个法人(9 Pte Ltd + 1 Business · Style Fashion Salon 不是 Pte Ltd)
> 11 个物理营业点(10 活 + 1 关) · 同址可挂 2 个法人(Jurong 495 / 502)
> 13+ 个 mrrj "store" 记录(部分是 hair/beauty 子档)
>
> Source: Joe confirm 2026-04-23 + mrrj orders 552k 扫描
> 2026-04-23 更新:Hougang 106(Style Fashion Salon)已关店

## 营业点 → 法人 → 地址 清单

| # | 区 | 物理地址 | 法人(UEN) | 行业 | Phone |
|---|---|---|---|---|---|
| 1 | Tampines | Blk 826 Tampines St 81 #01-82 S(520826) | **Callista Studio @ Spa Pte Ltd** (202019927G) | Hair & Beauty | 6788 7888 |
| 2 | Potong Pasir | Blk 148 Potong Pasir Ave 1 #01-41 S(350148) | **Callista Studio Pte Ltd** (201909787D) | Hair | 6281 1588 |
| 3 | Hougang | Blk 106 Hougang Ave 1 #01-1203 S(530106) | **Style Fashion Salon** (53200073X · Business 非 Pte Ltd) | Hair & Beauty | 6935 7988 | 🔴 **CLOSED** 2026(最后订单 2026-03-31) |
| 4 | Yishun | Blk 101 Yishun Ave 5 #01-69 S(760101) | **New Gen @ 03 Pte Ltd** (201814809K) | Hair | 6484 2688 |
| 5 | Khatib | Blk 848 Yishun St 81 #01-148 S(760848) | **New Gen Studio Pte Ltd** (201731118N) ⓐ | Hair | 6737 1148 |
| 6 | Yishun | Blk 417 Yishun Ave 11 #01-335 S(760417) | **Dan Hana Pte Ltd** (202310025W) | Hair & Beauty | 6454 5688 |
| 7 | Jurong 503 | Blk 503 Jurong West #01-839 S(640503) | **New Gen Studio Pte Ltd** (201731118N) ⓐ | Hair | 6278 1588 |
| 8 | Jurong 502 | Blk 502 Jurong West St 51 #01-825 S(640502) | **BB Studio Pte Ltd** (202108098E) | Beauty | 6278 2788 |
| 9 | Jurong 502 | Blk 502 Jurong West St 51 #01-825 S(640502) | **Dan Hana Salon Pte Ltd** (202411592G) | Hair | 6278 2788 |
| 10 | Jurong 495 | Blk 495 Jurong West St 41 #01-86 S(640495) | **Cleo Studio @ Spa Pte Ltd** (202027872G) | Beauty | 6665 2788 |
| 11 | Jurong 495 | Blk 495 Jurong West St 41 #01-86 S(640495) | **Saeloun Sijag Pte Ltd** (202311266E) | Hair | 6665 2788 |

ⓐ New Gen Studio Pte Ltd 一家公司管两店(Khatib 848 + Jurong 503)

## mrrj 里的店名 ↔ 实际营业点映射(初稿 · 待 Joe 确认)

| mrrj storeId | mrrj storeName | 映射到上表 # | 法人 |
|---|---|---|---|
| `1732148734385926145` | new gen101 | 4 | New Gen @ 03 |
| `1732148743210741762` | New Gen848 | 5 | New Gen Studio |
| `1732148753520340994` | callista503 | 7 | New Gen Studio |
| `1732148748696891393` | Callista826 | 1 | Callista Studio @ Spa |
| `1732148746041896961` | Callista Studio | 2 | Callista Studio |
| `1732148751230251009` | callista studio beauty | 1 | ✅ Tampines 826 Callista Studio @ Spa 的美容子档(Joe 确认 2026-04-23 · 5 stylist + joe) |
| `1684250984155914242` | bbstudio502 | 8 | BB Studio |
| `1732148758255710209` | Cleo@spa | 11 | Saeloun Sijag(Hair) |
| `1732148760608714753` | Cleo Beauty | 10 | Cleo Studio @ Spa(Beauty) |
| `1732148740463472642` | Dan Hana | 6 | Dan Hana Pte Ltd |
| `1732148765071454210` | Dan Hana beauty | 6 | ✅ Yishun 417 Dan Hana Pte Ltd 的美容子档(Joe 确认 2026-04-23) |
| `1732148737821061121` | Style Fashion | 3 | Style Fashion Salon |
| `1801536554910609410` | Style beauty | 3 | 疑问:Hougang 106 的美容子档?同店另名? |
| `1732148755885928450` | Callista@Spa (CLOSED 2024-06) | **?** | 疑问:关店前挂哪个法人? |
| `1732148762856861698` | callistabeauty (CLOSED 2023-04) | **?** | 疑问:关店前挂哪个法人? |
| `1852191056278523906` | Dan Hana502 (CLOSED 2025-04) | 9? | 可能前身 = Dan Hana Salon Pte Ltd |
| `1732148731841916928` | new gen101-企业 (0 orders) | — | 不是店 · 是集团账户 Dan Hana Group |

## Joe 确认进度

1. ~~callista studio beauty~~ ✅ Tampines 826 Callista Studio @ Spa Pte Ltd 的美容子档(2026-04-23 确认)
2. ~~Dan Hana beauty~~ ✅ Yishun 417 Dan Hana Pte Ltd 的美容子档(2026-04-23 确认)
3. ~~Style beauty~~ ✅ Hougang 106 Style Fashion Salon 的美容子档(随主店关店)
4. **两家更早关店未确认**(Callista@Spa 2024-06 · callistabeauty 2023-04)— 不迁订单,schema 留历史 · `entity_id=NULL + needs_review`

## 3 个问题待决

- **GST 注册状态** 每个法人:10 个 Pte Ltd 哪几家营业额超 $1M → 需 GST 注册?(默认先标 `gst_registered = 0`,Joe 走 IRAS 查完补)
- **Dan Hana 集团总账户**:`enterprise` 表第 1 行统一名字叫什么?(e.g. "Dan Hana Group" vs "new gen101-Enterprise")
- **Dan Hana Salon Pte Ltd (202411592G)** 和关了的 **Dan Hana502** 关系:是前身还是新开?

## 对 salon-os 的影响

- `org_entities` = 10 行(9 Pte Ltd + 1 Business)· 不是 11
- `org_stores` = 11 行活店 + 3 行历史 closed 店
- `org_store_entity_map` = 11 行(store → entity 一一对应)· New Gen Studio 挂 2 店是 entity 一对多 store
- GST 报表按 **entity** 聚合,不是按店(这样 Callista826 和 Callista Studio 分属两个法人,报表自然分开)

---
*Last updated: 2026-04-23 · Joe confirmed 11 entities + addresses*
