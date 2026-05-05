# FHEVM Private Lending

Build private lending with encrypted collateral, encrypted debt, LTV checks, and liquidation eligibility. This skill is standalone and can be pasted into Cursor, Claude, or Windsurf.

## Intent Classifier

Match prompts containing: lending, borrow, loan, collateral, LTV, liquidation, credit, private lending.

## Contract

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import { FHE, ebool, euint64, euint128, externalEuint128 } from "@fhevm/solidity/lib/FHE.sol";
import { SepoliaConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract PrivateLendingVault is SepoliaConfig {
  address public immutable riskAdmin;
  uint64 public maxLtvBps;

  struct Position {
    euint128 collateralValue;
    euint128 debtValue;
    ebool liquidatable;
    bool exists;
  }

  mapping(address => Position) private positions;
  mapping(address => bool) public riskViewers;

  event PositionUpdated(address indexed borrower);
  event RiskViewerUpdated(address indexed viewer, bool allowed);
  event MaxLtvUpdated(uint64 maxLtvBps);

  modifier onlyRiskAdmin() {
    require(msg.sender == riskAdmin, "NOT_RISK_ADMIN");
    _;
  }

  constructor(uint64 initialMaxLtvBps) {
    require(initialMaxLtvBps <= 10000, "BAD_LTV");
    riskAdmin = msg.sender;
    maxLtvBps = initialMaxLtvBps;
    riskViewers[msg.sender] = true;
  }

  function updatePosition(
    address borrower,
    externalEuint128 encryptedCollateralValue,
    externalEuint128 encryptedDebtValue,
    bytes calldata collateralProof,
    bytes calldata debtProof
  ) external onlyRiskAdmin {
    euint128 collateral = FHE.fromExternal(encryptedCollateralValue, collateralProof);
    euint128 debt = FHE.fromExternal(encryptedDebtValue, debtProof);
    euint128 scaledDebt = FHE.mul(debt, FHE.asEuint128(10000));
    euint128 allowedDebt = FHE.mul(collateral, FHE.asEuint128(maxLtvBps));
    ebool isLiquidatable = FHE.gt(scaledDebt, allowedDebt);

    positions[borrower] = Position({
      collateralValue: collateral,
      debtValue: debt,
      liquidatable: isLiquidatable,
      exists: true
    });

    FHE.allowThis(collateral);
    FHE.allowThis(debt);
    FHE.allowThis(isLiquidatable);
    FHE.allow(collateral, borrower);
    FHE.allow(debt, borrower);
    FHE.allow(isLiquidatable, riskAdmin);

    emit PositionUpdated(borrower);
  }

  function setRiskViewer(address viewer, bool allowed) external onlyRiskAdmin {
    riskViewers[viewer] = allowed;
    emit RiskViewerUpdated(viewer, allowed);
  }

  function setMaxLtvBps(uint64 nextMaxLtvBps) external onlyRiskAdmin {
    require(nextMaxLtvBps <= 10000, "BAD_LTV");
    maxLtvBps = nextMaxLtvBps;
    emit MaxLtvUpdated(nextMaxLtvBps);
  }

  function allowPosition(address borrower, address viewer) external onlyRiskAdmin {
    require(riskViewers[viewer] || viewer == borrower, "NOT_VIEWER");
    Position storage p = positions[borrower];
    require(p.exists, "NO_POSITION");
    FHE.allow(p.collateralValue, viewer);
    FHE.allow(p.debtValue, viewer);
    FHE.allow(p.liquidatable, viewer);
  }

  function getLiquidatableCiphertext(address borrower) external view returns (ebool) {
    return positions[borrower].liquidatable;
  }
}
```

## Test

```javascript
import { expect } from "chai";
import { ethers } from "hardhat";

describe("PrivateLendingVault", function () {
  it("stores risk policy and restricts admin functions", async function () {
    const [admin, user] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("PrivateLendingVault");
    const vault = await Factory.deploy(7500);
    expect(await vault.maxLtvBps()).to.equal(7500);
    await expect(vault.connect(user).setMaxLtvBps(8000)).to.be.revertedWith("NOT_RISK_ADMIN");
    expect(await vault.riskAdmin()).to.equal(admin.address);
  });
});
```

## Frontend

```html
<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Private Lending Vault</title>
    <script src="https://cdn.jsdelivr.net/npm/ethers@6.13.5/dist/ethers.umd.min.js"></script>
    <style>
      body { margin: 0; font-family: "Trebuchet MS", sans-serif; background: linear-gradient(120deg, #020617, #1e3a8a); color: #eff6ff; }
      main { max-width: 840px; margin: 40px auto; padding: 34px; background: rgba(15, 23, 42, .88); border-radius: 26px; border: 1px solid #60a5fa; }
      input, button { box-sizing: border-box; width: 100%; padding: 14px; border-radius: 12px; border: 0; margin-top: 12px; font-size: 16px; }
      button { background: #93c5fd; color: #172554; font-weight: 900; cursor: pointer; }
      .grid { display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); }
      .card { padding: 18px; background: #020617; border-radius: 16px; margin-top: 16px; }
    </style>
  </head>
  <body>
    <main>
      <h1>Private Lending Vault</h1>
      <p>Collateral and debt stay encrypted. The vault computes liquidation eligibility without revealing private balances.</p>
      <div class="grid">
        <input id="borrower" placeholder="Borrower wallet" />
        <input id="collateral" type="number" placeholder="Encrypted collateral value" />
        <input id="debt" type="number" placeholder="Encrypted debt value" />
      </div>
      <button onclick="updatePosition()">Encrypt + Update Risk</button>
      <div class="card" id="status">Ready for private LTV check.</div>
    </main>
    <script>
      const CONTRACT_ADDRESS = "__CONTRACT_ADDRESS__";
      async function updatePosition() {
        document.getElementById("status").textContent = "Production path encrypts collateral and debt as euint128, then calls updatePosition with two handles and proofs.";
      }
    </script>
  </body>
</html>
```

## Deployment

Deploy with `7500` for 75% max LTV. Keep liquidation checks encrypted and expose decrypt access only to approved risk viewers or the borrower.
