# Core FHEVM Production Skill

Use this as the base system guide for every generated Zama FHEVM DApp.

## Imports

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {
  FHE,
  ebool,
  euint8,
  euint16,
  euint32,
  euint64,
  euint128,
  externalEbool,
  externalEuint8,
  externalEuint16,
  externalEuint32,
  externalEuint64,
  externalEuint128
} from "@fhevm/solidity/lib/FHE.sol";
import { SepoliaConfig } from "@fhevm/solidity/config/ZamaConfig.sol";
```

## Type Rules

- Use `euint8` for flags, scores, and small categories.
- Use `euint32` for counts and compact totals.
- Use `euint64` for ratios and percentages scaled by `1e4`.
- Use `euint128` for money, bids, salaries, collateral, asset values, and high precision private metrics.
- External encrypted inputs must use `externalEuint*` and `bytes calldata inputProof`.
- Convert external ciphertexts with `FHE.fromExternal(value, inputProof)`.

## Supported Operations

Use FHE operations only:

```solidity
FHE.add(a, b);
FHE.sub(a, b);
FHE.mul(a, b);
FHE.lt(a, b);
FHE.le(a, b);
FHE.gt(a, b);
FHE.ge(a, b);
FHE.eq(a, b);
FHE.min(a, b);
FHE.max(a, b);
FHE.select(condition, ifTrue, ifFalse);
```

Avoid plaintext branching on encrypted values. Never write `if (encryptedCondition)`.

## Input Proof Pattern

```solidity
function submit(externalEuint128 encryptedValue, bytes calldata inputProof) external {
  euint128 value = FHE.fromExternal(encryptedValue, inputProof);
  FHE.allowThis(value);
  FHE.allow(value, msg.sender);
}
```

## Access Control Pattern

```solidity
address public owner;
mapping(address => bool) public decryptors;

modifier onlyOwner() {
  require(msg.sender == owner, "NOT_OWNER");
  _;
}

function setDecryptor(address user, bool allowed) external onlyOwner {
  decryptors[user] = allowed;
}

function allowResult(address user) external onlyOwner {
  require(decryptors[user], "NOT_DECRYPTOR");
  FHE.allow(encryptedResult, user);
}
```

## Decrypt Pattern

- Keep values encrypted during normal operation.
- Grant access to authorized accounts with `FHE.allow`.
- Decrypt only at the edge: final auction result, payroll admin dashboard, voting threshold, lending risk action, or paid RWA tier.

## Anti-Patterns

- Do not store secret plaintext values.
- Do not emit plaintext secrets in events.
- Do not compare encrypted values with Solidity operators.
- Do not decrypt in the middle of business logic.
- Do not let every user decrypt every aggregate by default.
- Do not omit `inputProof`.

## Foundry/Hardhat Boilerplate

Use Hardhat for the builder:

```bash
npm run compile
npm run test
npm run deploy:sepolia
```

Generated contracts inherit `SepoliaConfig`.
Generated contract files go in `contracts/GeneratedDapp.sol`.
Generated static frontends go in `build-output/<buildId>/index.html`.

## Testing Requirements

- Test role checks.
- Test repeated encrypted submissions.
- Test ACL grant functions.
- Test no plaintext secret is emitted.
- Keep transactions under roughly 500k gas by avoiding unbounded loops and large encrypted arrays.
