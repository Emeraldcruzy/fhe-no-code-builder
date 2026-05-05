# 3 Minute Demo Script

## 0:00 - Builder

Open `https://fhe-agent-builder.duckdns.org`.

Say: "This is a no-code builder for Zama FHEVM DApps. The skills are reusable markdown files and the same files drive the live builder."

## 0:25 - Prompt

Type:

```text
build confidential payroll system
```

Click `Build $5`.

Say: "During local testing deployment is disabled, so this returns a preview. In production, x402 requires $5 cUSDT before the build starts."

## 0:55 - Classification

Show response:

```text
skills/02-private-payroll.md
ConfidentialPayroll
```

Say: "The agent classified natural language into the private payroll skill and loaded the core FHEVM patterns."

## 1:20 - DApp

Open returned preview or production URL:

```text
https://fhe-agent-builder.duckdns.org/dapps/0xabc123
```

Say: "The DApp includes encrypted salary submission, aggregate payroll ciphertexts, and role-based decrypt access."

## 2:00 - Reusability

Open `skills/02-private-payroll.md`.

Say: "This exact standalone file can be pasted into Cursor, Claude, or Windsurf to generate the same production FHEVM app without the builder."

## 2:30 - Judge Prompts

Run quick prompts:

- `build voting`
- `build blind auction`
- `build private lending`
- `build RWA intelligence`

Say: "All five tracks are individually reusable and also available through natural-language classification."

## 2:55 - Close

Say: "The full repo is clonable: npm install, configure .env, run vps-setup.sh, and switch ENABLE_SITE_DEPLOY=true for Sepolia plus nginx publishing."
