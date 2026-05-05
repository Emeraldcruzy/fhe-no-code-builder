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
