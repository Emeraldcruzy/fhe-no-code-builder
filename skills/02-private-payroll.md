# FHEVM Private Payroll

Build a confidential payroll system with encrypted salaries, homomorphic aggregates, and role-based decrypt access. This skill is standalone and can be pasted into Cursor, Claude, or Windsurf.

## Intent Classifier

Match prompts containing: payroll, salary, salaries, compensation, employee pay, HR, private payroll.

## Contract

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import { FHE, euint128, externalEuint128 } from "@fhevm/solidity/lib/FHE.sol";
import { SepoliaConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract ConfidentialPayroll is SepoliaConfig {
  address public immutable admin;
  uint256 public employeeCount;
  euint128 private totalPayroll;
  euint128 private maxSalary;

  mapping(address => euint128) private salaries;
  mapping(address => bool) public employeeExists;
  mapping(address => bool) public payrollManagers;

  event SalarySubmitted(address indexed employee);
  event PayrollManagerUpdated(address indexed manager, bool allowed);

  modifier onlyAdmin() {
    require(msg.sender == admin, "NOT_ADMIN");
    _;
  }

  modifier onlyPayrollManager() {
    require(msg.sender == admin || payrollManagers[msg.sender], "NOT_PAYROLL_MANAGER");
    _;
  }

  constructor() {
    admin = msg.sender;
    payrollManagers[msg.sender] = true;
  }

  function submitSalary(address employee, externalEuint128 encryptedSalary, bytes calldata inputProof) external onlyPayrollManager {
    euint128 salary = FHE.fromExternal(encryptedSalary, inputProof);
    if (!employeeExists[employee]) {
      employeeExists[employee] = true;
      employeeCount += 1;
    }

    salaries[employee] = salary;
    totalPayroll = employeeCount == 1 ? salary : FHE.add(totalPayroll, salary);
    maxSalary = employeeCount == 1 ? salary : FHE.max(maxSalary, salary);

    FHE.allowThis(salaries[employee]);
    FHE.allow(salaries[employee], employee);
    FHE.allow(salaries[employee], admin);
    FHE.allowThis(totalPayroll);
    FHE.allow(totalPayroll, admin);
    FHE.allowThis(maxSalary);
    FHE.allow(maxSalary, admin);

    emit SalarySubmitted(employee);
  }

  function setPayrollManager(address manager, bool allowed) external onlyAdmin {
    payrollManagers[manager] = allowed;
    emit PayrollManagerUpdated(manager, allowed);
  }

  function allowEmployeeSalary(address employee, address viewer) external onlyPayrollManager {
    FHE.allow(salaries[employee], viewer);
  }

  function allowAggregates(address viewer) external onlyAdmin {
    FHE.allow(totalPayroll, viewer);
    FHE.allow(maxSalary, viewer);
  }

  function getSalaryCiphertext(address employee) external view returns (euint128) {
    require(msg.sender == employee || msg.sender == admin || payrollManagers[msg.sender], "NO_ACCESS");
    return salaries[employee];
  }

  function getTotalPayrollCiphertext() external view onlyPayrollManager returns (euint128) {
    return totalPayroll;
  }

  function getMaxSalaryCiphertext() external view onlyPayrollManager returns (euint128) {
    return maxSalary;
  }
}
```

## Test

```javascript
import { expect } from "chai";
import { ethers } from "hardhat";

describe("ConfidentialPayroll", function () {
  it("restricts payroll manager operations", async function () {
    const [admin, stranger] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("ConfidentialPayroll");
    const payroll = await Factory.deploy();
    expect(await payroll.admin()).to.equal(admin.address);
    await expect(payroll.connect(stranger).allowAggregates(stranger.address)).to.be.revertedWith("NOT_ADMIN");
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
    <title>Confidential Payroll</title>
    <script src="https://cdn.jsdelivr.net/npm/ethers@6.13.5/dist/ethers.umd.min.js"></script>
    <style>
      body { margin: 0; font-family: Cambria, serif; background: linear-gradient(135deg, #06281f, #0f172a); color: #ecfeff; }
      main { max-width: 820px; margin: 36px auto; padding: 32px; background: rgba(8, 47, 73, .82); border: 1px solid #0e7490; border-radius: 28px; }
      input, button { box-sizing: border-box; width: 100%; padding: 14px; border-radius: 12px; border: 0; margin-top: 12px; font-size: 16px; }
      button { background: #22c55e; color: #052e16; font-weight: 900; cursor: pointer; }
      .grid { display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); }
      .card { padding: 18px; background: rgba(2, 6, 23, .72); border-radius: 16px; margin-top: 16px; }
    </style>
  </head>
  <body>
    <main>
      <h1>Confidential Payroll</h1>
      <p>HR submits encrypted salaries. Employees see their own ciphertext, admins can unlock aggregate payroll insights.</p>
      <div class="grid">
        <input id="employee" placeholder="Employee wallet" />
        <input id="salary" type="number" placeholder="Private salary" />
      </div>
      <button onclick="submitSalary()">Encrypt + Save Salary</button>
      <div class="card" id="status">Ready for encrypted payroll submission.</div>
    </main>
    <script>
      const CONTRACT_ADDRESS = "__CONTRACT_ADDRESS__";
      async function submitSalary() {
        document.getElementById("status").textContent = "Production path: createEncryptedInput(CONTRACT_ADDRESS, account).add128(salary).encrypt(), then submitSalary(employee, handles[0], inputProof).";
      }
    </script>
  </body>
</html>
```

## Deployment

Deploy once per organization. Add HR wallets with `setPayrollManager`. Decrypt individual salary only for employee/admin and decrypt aggregates only for authorized payroll managers.
