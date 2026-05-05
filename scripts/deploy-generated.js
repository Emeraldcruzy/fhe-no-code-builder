import { ethers } from "hardhat";

async function main() {
  const Factory = await ethers.getContractFactory("ConfidentialPayroll");
  const contract = await Factory.deploy();
  await contract.waitForDeployment();
  console.log(JSON.stringify({ address: await contract.getAddress(), contract: "ConfidentialPayroll" }));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
