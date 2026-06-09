# Salon OS · self-hosted backend

Hono-on-Node + Postgres, packaged with docker-compose. Runs on **leonardpc**
(192.168.50.173) behind the existing **Cloudflare Tunnel** as `api.salonosg.com`.
Replaces the old Cloudflare Worker placeholder (`api/`).

## What it does (v0)

- `GET /health` — real Postgres ping (503 if DB down).
- `POST /auth/login` `{username,password}` → JWT (scrypt-verified). Replaces the
  mock `cookie='1'` web auth.
- `GET /me` — current claims (Bearer JWT).
- `GET /employees` — **server-side RBAC + PII redaction**: full NRIC only for
  `finance`; everyone else gets `••••<last4>`. Mobile masked for `staff`.
- `GET /members` — mobile masked by role; members only ever store `nric_last4`.
- CORS is a **fixed allow-list** (no origin reflection).

## Deploy on leonardpc

```bash
# from the Mac: sync this dir to the box via the CF tunnel
rsync -az --delete -e 'ssh' server/ cf:~/salon-os-api/   # excludes node_modules

ssh cf
cd ~/salon-os-api
cp .env.example .env && nano .env        # set strong POSTGRES_PASSWORD / JWT_SECRET / SEED_PASSWORD
docker compose up -d --build
docker compose exec api npm run migrate
docker compose exec api npm run seed
curl -s localhost:8200/health            # {"ok":true,...}
```

## Expose as api.salonosg.com (Cloudflare Tunnel)

Add ONE ingress rule to the existing tunnel (the one already serving
`ssh.leonardchow.work`) — additive, does not touch existing routes:

```yaml
# in the tunnel config ingress list, BEFORE the catch-all 404 rule:
- hostname: api.salonosg.com
  service: http://localhost:8200
```

Then `cloudflared tunnel route dns <tunnel> api.salonosg.com` (or add the CNAME in
the dashboard) and restart the cloudflared service.

## Hardening TODO (post-v0)

- pgcrypto (`pgp_sym_encrypt`) on `employees.nric` with a KMS-held key.
- Audit log table for finance NRIC reads.
- Rate-limit `/auth/login`; rotate `JWT_SECRET`.
- Wire the web app's data layer to this API (replace fixtures).
