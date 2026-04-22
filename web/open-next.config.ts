import { defineCloudflareConfig } from '@opennextjs/cloudflare';

// Minimal config — picks up default Cloudflare worker / static asset wiring.
// Further tuning (incremental cache / queue) lands in Phase 3 alongside the
// backend C7-C12 contracts.
export default defineCloudflareConfig();
