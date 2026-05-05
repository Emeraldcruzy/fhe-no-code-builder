# FHE No-Code Builder

Production-ready bounty track submission for the Zama FHEVM hackathon: a clonable no-code builder that turns natural-language prompts into reusable FHE DApps.

## What It Does

- User types a prompt like `build confidential payroll`.
- Agent classifies it into one of five reusable FHEVM skills.
- Optional x402 middleware gates builds behind `$5 cUSDT`.
- Agent builds a fullstack FHE DApp from `SKILL.md` plus the selected standalone skill.
- During testing, it returns an in-browser preview without deploying a new website.
- In production, set `ENABLE_SITE_DEPLOY=true` to deploy to Sepolia and publish `/dapps/<contractAddress>/`.

## Quick Start

```bash
git clone <your-repo-url> fhe-no-code-builder
cd fhe-no-code-builder
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:5173`, enter a prompt, and click `Build $5`.

## Judge Prompts

- `build blind auction with encrypted bids`
- `build confidential payroll system`
- `build private yes no voting`
- `build private lending with encrypted collateral`
- `build rwa intelligence dashboard with private sentiment`

## Reusable Skills

Each file in `skills/*.md` is standalone. Copy any skill into Cursor, Claude, or Windsurf with:

```text
Follow this FHEVM skill exactly and build the DApp.
```

The builder uses the same skills internally, so judge-visible behavior and developer copy/paste behavior stay aligned.

## Production VPS

Intended Oracle VPS:

```bash
ssh -i ~/.ssh/vps_key.key ubuntu@130.162.217.77
```

Do not run VPS setup during local testing. Keep:

```env
ENABLE_CONTRACT_DEPLOY=false
ENABLE_SITE_DEPLOY=false
X402_ENABLED=false
```

For your current judge-testing phase, use Sepolia contracts but no new DuckDNS site per prompt:

```env
ENABLE_CONTRACT_DEPLOY=true
ENABLE_SITE_DEPLOY=false
```

That returns an agent preview URL like `/preview/<buildId>` with the deployed Sepolia contract address injected into the DApp HTML.

When syncing to the VPS, exclude `.env` so deployment credentials and mode flags are not overwritten.

When testing is complete, enable deployment and run:

```bash
cp .env.example .env
nano .env
bash vps-setup.sh
pm2 logs fhe-no-code-builder
```

Runtime requirement: Node `>=22`.

Required production values:

- `CLAUDE_API_KEY`
- `SEPOLIA_RPC_URL`
- `DEPLOYER_PRIVATE_KEY`
- `PUBLIC_BASE_URL=https://yourdomain.duckdns.org`
- `ENABLE_CONTRACT_DEPLOY=true`
- `ENABLE_SITE_DEPLOY=true`
- `X402_ENABLED=true`
- `X402_PAY_TO`
- `CUSDT_SEPOLIA_ADDRESS`

## Testing Mode

Testing mode is the default:

```env
ENABLE_SITE_DEPLOY=false
X402_ENABLED=false
```

Prompts return a preview URL like:

```text
http://localhost:8787/preview/<buildId>
```

No Sepolia transaction and no `/var/www/html/dapps` write occurs.

## Production Flow

```text
prompt -> classify -> x402 $5 cUSDT -> generate contract/frontend -> hardhat deploy Sepolia -> nginx /dapps/<address>/index.html
```

Successful production response:

```text
Build complete! https://yourdomain.duckdns.org/dapps/0xabc123...
```

## Agent CLI

```bash
node agent/index.js "build confidential payroll system"
```

CLI mode uses the same classifier and build pipeline as the HTTP API.

## Notes

- Generated contracts target Solidity `0.8.24` and Zama `@fhevm/solidity`.
- Hardhat uses `hardhat.config.cjs` because the Node agent/frontend package is ESM.
- FHE inputs use `externalEuint*` plus `inputProof`.
- Contracts expose explicit ACL methods using `FHE.allow` and `FHE.allowThis`.
- Frontends are static HTML and document the Zama Relayer SDK encryption call path: initialize SDK, create an instance, create encrypted input, submit handles plus `inputProof`.

## Zama Docs Alignment

This repo is built against the Zama documentation at `https://docs.zama.org/homepage`.

- Solidity Guides: `https://docs.zama.org/protocol/solidity-guides`
- Encrypted inputs: `https://docs.zama.org/protocol/solidity-guides/smart-contract/inputs`
- ACL: `https://docs.zama.org/protocol/solidity-guides/smart-contract/acl`
- Operations: `https://docs.zama.org/protocol/solidity-guides/smart-contract/operations`
- Relayer SDK: `https://docs.zama.org/protocol/relayer-sdk-guides/`
