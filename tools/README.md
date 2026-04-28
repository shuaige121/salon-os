# Contract Orchestrator

`tools/orch.py` — Python 3.11+ contract runner for salon-os.

## Setup

```bash
pip install pyyaml          # only external dep
```

## CLI

```bash
# Single contract, dry-run (safe, no execution)
python tools/orch.py --contract C0a --dry-run

# All ready contracts, dry-run
python tools/orch.py --all --dry-run

# Single contract, real run
python tools/orch.py --contract C0a

# All ready contracts, real run
python tools/orch.py --all

# Watch mode (runs --all every 5 minutes, blocks)
python tools/orch.py --watch
```

## How it works

```
load yaml
  └─ check deps (.done/Cxx.json)
       └─ fire primary (claude --print / codex exec)
            └─ poll output files (30s interval, 1h max)
                 └─ run acceptance checks (shell cmds)
                      └─ fire reviewer (opposite agent)
                           └─ APPROVED → .done/Cxx.json
                              REJECTED → retry (up to `retry` times)
                                           └─ exhausted → .failed/Cxx.json
                                                          WHATSAPP NOTIFY (stdout)
```

## State directories (gitignored)

| Path | Contents |
|------|----------|
| `contracts/.done/` | `Cxx.json` — passed contracts |
| `contracts/.failed/` | `Cxx.json` — exhausted contracts |
| `contracts/.logs/` | `Cxx-<timestamp>.log` — full run logs |

## Cross-validation rules

| Contract type | Primary | Reviewer |
|---------------|---------|----------|
| backend / data / migration | `codex` | `claude` |
| frontend / design / docs | `claude` (+ optional skill) | `codex` |

## leonardpc tmux daemon (one-liner)

```bash
ssh leonardpc "tmux new-session -d -s orch 'cd ~/work/salon-os && python tools/orch.py --watch 2>&1 | tee -a contracts/.logs/watch.log'"
```

To attach: `ssh leonardpc -t tmux attach -t orch`

To tail logs live: `ssh leonardpc "tail -f ~/work/salon-os/contracts/.logs/watch.log"`

## Adding a new contract

1. Copy `contracts/_template.yaml` → `contracts/Cxx-short-name.yaml`
2. Fill all required fields (id, title, type, domain, delegate, input, output, acceptance)
3. Verify: `python tools/orch.py --contract Cxx --dry-run`
4. Run: `python tools/orch.py --contract Cxx`
