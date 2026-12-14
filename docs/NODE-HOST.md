# Optional self-hosted Node service

**Build the upload-ready release with one command** from an installed checkout.

```sh
npm run release
```

Use Node 24, npm and FFmpeg on PATH. For a clean checkout, first run `npm ci --include=dev`. The API uses the pinned `tsx` runtime. The build needs the checked-in animation sources, audio masters and licenses. It needs no provider key, signer or deployment token. This is an independent alternative to the [current production release](../DEPLOY.md). Keep both Node budgets at zero when using the hosted service.

The command prepares motion, builds the public client, generates or reuses the AAC bank, fingerprints static files and verifies Brotli and gzip against the originals. Publish only **`dist-public/`** as static content. Keep the project, environment files, private caches and `work/` outside the web root. The regular `dist/` includes rehearsal tools.

Check `work/pass2/release/report.json` for the release ID, SHA-256 inventory, cache reuse and encoded sizes. `shellAndIndex` measures the entry dependencies and primary audio index. Measure actual first input on a cold browser separately. The API starts with `npm start -- --public` after setting the environment below.

## One host arrangement

Use a dedicated Linux VM with Caddy 2 as the static host and **one Node process** for the API. Both share the same HTTPS origin. This example assumes an existing unprivileged service user named `letsdig`, a separate deploy user, systemd, Node at `/usr/bin/node`, and Caddy directly receiving client connections. Point the site's DNS name at the VM. Allow public HTTP and HTTPS. Keep port 4317 private.

### Prepare the host once

Run these commands as the deploy user with sudo. Keep releases and the object store on the same filesystem so unchanged assets can share disk blocks.

```sh
sudo install -d -m 0755 /srv/letsdig
sudo install -d -m 0755 -o "$USER" /srv/letsdig/releases /srv/letsdig/objects
sudo install -d -m 0700 -o "$USER" /srv/letsdig/cache
sudo install -d -m 0700 -o letsdig /srv/letsdig/state
sudo install -d -m 0700 /etc/letsdig
sudoedit /etc/letsdig/runtime.env
sudo chmod 0600 /etc/letsdig/runtime.env
```

Start with packaged audio and both spending caps off. Replace `play.example` with the actual lowercase hostname.

```dotenv
PORT=4317
LETSDIG_PUBLIC_ORIGINS=https://play.example
LETSDIG_OFFLINE=1
KUB_DAILY_TKUB_CAP=0
ELEVEN_DAILY_CAP=0
```

The allowlist accepts comma-separated HTTPS origins without paths, wildcards or trailing slashes. Caddy overwrites the real client address and scheme and forwards the intended Host. Never forward arbitrary client-supplied proxy headers to Node.

### Stage a release

Put a clean source checkout in a new `/srv/letsdig/releases/<revision>` directory on the VM, without local settings, caches or keys. From that directory, link the persistent game state and private content cache before building.

```sh
umask 022
ln -s /srv/letsdig/state .local
mkdir -p work
ln -s /srv/letsdig/cache work/pass2
npm ci --include=dev
npm run release
```

The service needs read access to the installed checkout. Ensure both service users can traverse the release directory and Caddy can read the public files. For an already deployed Hall, link the matching public deployment metadata from the private volume to `contracts/deployment.json` in every compatible release. Preserve the same signer and journals.

On first installation, adapt the [Caddy site](../scripts/release/Caddyfile) and [Node unit](../scripts/release/letsdig.service). If this machine serves other sites, merge only the new site block into the existing configuration. The commands below assume a dedicated host.

```sh
host=play.example
sed "s/^play\\.example {/$host {/" scripts/release/Caddyfile > work/Caddyfile
sudo caddy validate --adapter caddyfile --config "$PWD/work/Caddyfile"
sudo install -m 0644 work/Caddyfile /etc/caddy/Caddyfile
sudo install -m 0644 scripts/release/letsdig.service /etc/systemd/system/letsdig.service
sudo systemctl daemon-reload
sudo systemctl enable letsdig.service
```

### Activate and roll back

Define this shell function in the deploy session. It publishes immutable files before switching the HTML and Node working directory. Old clients can still finish loading their previous version. Capture the current target before a subsequent release.

```sh
activate_letsdig_release() (
  set -eu
  target=$(realpath -- "$1")
  test "$(dirname -- "$target")" = /srv/letsdig/releases
  cd "$target/dist-public"
  grep -q "data-assets='" index.html
  test -s index.html.br
  test -s index.html.gz
  find . -type f ! -name 'index.html*' -exec cp --link --parents --no-clobber --target-directory=/srv/letsdig/objects {} +
  sudo ln -sfn "$target" /srv/letsdig/next
  sudo mv -Tf /srv/letsdig/next /srv/letsdig/current
  sudo systemctl restart letsdig.service
  curl --fail --retry 8 --retry-connrefused --retry-delay 1 http://127.0.0.1:4317/healthz
)

previous=$(readlink /srv/letsdig/current || true)
activate_letsdig_release "$PWD"
sudo systemctl reload caddy
```

Check that HTTPS `/healthz` returns `{"ok":true}`, `/ops/` returns 404 externally and the local [operations page](http://127.0.0.1:4317/ops/) loads on the VM. Confirm HTML uses `no-store`, a fingerprinted JS request negotiates Brotli or gzip, and the fallback video accepts byte ranges. On a fresh browser, strike, mine, bank, forge and resume a closed dive. Verify audio in both languages and confirm the visible offline state before enabling providers.

To roll back, run `activate_letsdig_release "$previous"` with the previous verified release directory. Repeat the checks. Keep the current private volume, credit and gas records and outstanding transaction IDs intact. Retain the previous binaries and static objects for active sessions. Pause writes before reverting across incompatible storage or contract versions.

## Optional providers and cost for 1,000 players

Set `LETSDIG_OFFLINE=0` only when provider access is intended. Optional server settings are `ELEVENLABS_API_KEY` with a positive whole-credit `ELEVEN_DAILY_CAP`, and `KUB_DEPLOYER_PRIVATE_KEY` with a positive decimal `KUB_DAILY_TKUB_CAP`. Keep them in the restricted service environment. Live voices require the private voice library. The public host disables live companion sessions. KUB is **Testnet 25925 only**. Follow [chain setup](CHAIN.md) and [operations](OPERATIONS.md). Restart the service after changing settings.

| Workload | Estimated total before caps |
| --- | ---: |
| Packaged playback and offline game | 0 fresh credits, 0 tKUB |
| 1,000 uncached birth effects without a live voice library | 48,000 credits |
| 1,000 distinct uncached birth effects and generated first phrases | 63,000 to 74,000 Thai or 66,000 to 77,000 English credits |
| 1,000 ordinary subsequent markers | 2.42469 tKUB |
| 1,000 World Firsts, safe bests with allocations and voluntary etches | 17.30562 to 17.30634 tKUB |
| One additional wallet release per player | 3.33291 tKUB |

Gas uses the local Paris samples at 30 gwei. Setup adds about 0.13523 tKUB for one probe, deployment and hidden etch. Actual state, prices and daily supply vary. The server reserves 48 credits per effect. With a live spirit voice configured, a new recipe and language can also trigger voice generation even when a recording exists in the client. Additional generated remarks cost their own text allowance. Hosting and bandwidth depend on the operator’s plan.

The largest controllable savings come from three choices.

1. Keep live speech off and use the recorded first phrases and remarks in both languages. This avoids 15,000 to 29,000 credits per 1,000 generated first phrases alone.
2. Reuse birth audio by recipe, reject duplicate requests and keep the private cache across releases. Each avoided 1,000 effect generations saves up to 48,000 reserved credits.
3. Keep etching voluntary and reuse confirmed receipts. Each 1,000 unnecessary public etches avoided saves about 8.3508 tKUB at the sample price.
