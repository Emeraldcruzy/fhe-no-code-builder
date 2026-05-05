import { expect } from "chai";
import { ethers } from "hardhat";

describe("GeneratedDapp placeholder", function () {
  it("deploys the default payroll template and gates admin methods", async function () {
    const [admin, stranger] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("ConfidentialPayroll");
    const payroll = await Factory.deploy();
    expect(await payroll.admin()).to.equal(admin.address);
    await expect(payroll.connect(stranger).allowAggregates(stranger.address)).to.be.revertedWith("NOT_ADMIN");
  });
});
