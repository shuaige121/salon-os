# Contract Spec Schema

每个 contract YAML 描述一个可执行的工作单元，由 `tools/orch.py` 驱动完成「派发 → 验收 → 审核」全链路。

## 字段说明

| 字段 | 必填 | 说明 |
|------|------|------|
| `id` | ✅ | 唯一标识，格式 `C<数字><可选字母>`，如 `C0a`, `C2`, `C8` |
| `title` | ✅ | 短标题，10-30 字，描述核心交付 |
| `type` | ✅ | 分类：`backend` / `frontend` / `data` / `docs` / `design` |
| `domain` | ✅ | 领域 tag，如 `d1-migration`, `ui-booking`, `auth` |
| `delegate.primary` | ✅ | 主执行者：`claude` 或 `codex` |
| `delegate.primary_skill` | — | 可选，执行时注入的 skill 名，如 `frontend-design`, `huashu-design` |
| `delegate.reviewer` | ✅ | 审核者：`claude` 或 `codex`（必须与 primary 相反） |
| `delegate.reviewer_prompt` | ✅ | 审核时附带的 prompt，告知审核关注点 |
| `input` | ✅ | 输入列表：文件路径、前置状态假设、环境变量等 |
| `output` | ✅ | 必须交付的文件路径或系统状态，acceptance 里会验证 |
| `acceptance` | ✅ | 验收命令列表，每条含 `cmd`（shell）+ `expect`（regex）或 `expect_min`（数值下界） |
| `dependencies` | — | 必须先完成的 contract id 列表，缺省为空 `[]` |
| `retry` | — | 失败后最大重试次数，默认 `3` |
| `estimated_hours` | — | 估算工时，供排期参考 |
| `notes` | — | 额外说明、已知风险、跳过条件等 |

## Cross-Validation 规则

- **frontend / design / docs** 类：`primary: claude`（可附 skill）→ `reviewer: codex`
- **backend / data / migration** 类：`primary: codex` → `reviewer: claude`（附技术 review prompt）

## 状态文件

- 通过：`contracts/.done/<id>.json`（含时间戳 + acceptance 结果）
- 失败（重试耗尽）：`contracts/.failed/<id>.json`（含错误详情）
- 日志：`contracts/.logs/<id>-<timestamp>.log`
