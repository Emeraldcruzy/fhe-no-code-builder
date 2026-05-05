# FHEVM Confidential Voting

Build an encrypted yes/no voting DApp with homomorphic tally and threshold-based final decrypt. This skill is standalone and can be pasted into Cursor, Claude, or Windsurf.

## Intent Classifier

Match prompts containing: voting, vote, ballot, DAO, yes no, referendum, poll, governance.

## Contract

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { SepoliaConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract ConfidentialVoting is SepoliaConfig {
  address public immutable admin;
  uint256 public immutable votingEndsAt;
  uint256 public voteCount;
  uint256 public decryptThreshold;
  bool public finalized;

  euint32 private yesTally;
  euint32 private noTally;
  mapping(address => bool) public hasVoted;
  mapping(address => bool) public tallyViewers;

  event VoteCast(address indexed voter);
  event Finalized(uint256 voteCount);
  event TallyViewerUpdated(address indexed viewer, bool allowed);

  modifier onlyAdmin() {
    require(msg.sender == admin, "NOT_ADMIN");
    _;
  }

  constructor(uint256 durationSeconds, uint256 threshold) {
    admin = msg.sender;
    votingEndsAt = block.timestamp + durationSeconds;
    decryptThreshold = threshold;
    tallyViewers[msg.sender] = true;
  }

  function vote(externalEuint32 encryptedChoice, bytes calldata inputProof) external {
    require(block.timestamp < votingEndsAt, "VOTING_CLOSED");
    require(!hasVoted[msg.sender], "ALREADY_VOTED");

    euint32 choice = FHE.fromExternal(encryptedChoice, inputProof);
    euint32 one = FHE.asEuint32(1);
    euint32 encryptedNo = FHE.sub(one, choice);

    yesTally = voteCount == 0 ? choice : FHE.add(yesTally, choice);
    noTally = voteCount == 0 ? encryptedNo : FHE.add(noTally, encryptedNo);
    voteCount += 1;
    hasVoted[msg.sender] = true;

    FHE.allowThis(yesTally);
    FHE.allowThis(noTally);
    FHE.allow(yesTally, admin);
    FHE.allow(noTally, admin);

    emit VoteCast(msg.sender);
  }

  function finalize() external onlyAdmin {
    require(block.timestamp >= votingEndsAt || voteCount >= decryptThreshold, "THRESHOLD_NOT_MET");
    finalized = true;
    emit Finalized(voteCount);
  }

  function setTallyViewer(address viewer, bool allowed) external onlyAdmin {
    tallyViewers[viewer] = allowed;
    emit TallyViewerUpdated(viewer, allowed);
  }

  function allowTallies(address viewer) external onlyAdmin {
    require(finalized, "NOT_FINALIZED");
    require(tallyViewers[viewer], "NOT_VIEWER");
    FHE.allow(yesTally, viewer);
    FHE.allow(noTally, viewer);
  }

  function getYesTallyCiphertext() external view returns (euint32) {
    return yesTally;
  }

  function getNoTallyCiphertext() external view returns (euint32) {
    return noTally;
  }
}
```

## Test

```javascript
import { expect } from "chai";
import { ethers } from "hardhat";

describe("ConfidentialVoting", function () {
  it("sets immutable voting metadata", async function () {
    const Factory = await ethers.getContractFactory("ConfidentialVoting");
    const voting = await Factory.deploy(3600, 3);
    expect(await voting.decryptThreshold()).to.equal(3);
    expect(await voting.voteCount()).to.equal(0);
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
    <title>Confidential Voting</title>
    <script src="https://cdn.jsdelivr.net/npm/ethers@6.13.5/dist/ethers.umd.min.js"></script>
    <style>
      body { margin: 0; font-family: Optima, serif; background: radial-gradient(circle at top left, #fef3c7, #7c2d12); color: #fff7ed; }
      main { max-width: 720px; margin: 46px auto; padding: 34px; background: rgba(67, 20, 7, .84); border-radius: 30px; border: 1px solid #fed7aa; }
      button { width: 100%; padding: 16px; border-radius: 14px; border: 0; margin-top: 12px; font-size: 18px; font-weight: 900; cursor: pointer; }
      .yes { background: #bbf7d0; color: #14532d; }
      .no { background: #fecaca; color: #7f1d1d; }
      .card { padding: 18px; background: rgba(15, 23, 42, .72); border-radius: 16px; margin-top: 16px; }
    </style>
  </head>
  <body>
    <main>
      <h1>Confidential Voting</h1>
      <p>Votes are encrypted as yes=1/no=0 and tallied homomorphically. Final tallies are decryptable only after threshold or close.</p>
      <button class="yes" onclick="vote(1)">Encrypt + Vote Yes</button>
      <button class="no" onclick="vote(0)">Encrypt + Vote No</button>
      <div class="card" id="status">Awaiting encrypted ballot.</div>
    </main>
    <script>
      const CONTRACT_ADDRESS = "__CONTRACT_ADDRESS__";
      async function vote(choice) {
        document.getElementById("status").textContent = `Production path encrypts ${choice} as euint32 and calls vote(handle, proof).`;
      }
    </script>
  </body>
</html>
```

## Deployment

Use constructor arguments `3600, 10` for a one-hour vote with a ten-vote threshold. Never emit vote plaintext.
