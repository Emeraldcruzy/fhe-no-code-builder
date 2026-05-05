# FHEVM RWA Intelligence

Build encrypted real-world asset intelligence with private signals, homomorphic sentiment, and paid access tiers. This skill is standalone and can be pasted into Cursor, Claude, or Windsurf.

## Intent Classifier

Match prompts containing: RWA, real world asset, intelligence, signal, sentiment, research, alpha, private data, access tiers.

## Contract

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { SepoliaConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract RwaIntelligenceHub is SepoliaConfig {
  address public immutable publisher;
  uint256 public signalCount;
  euint32 private sentimentSum;
  euint32 private confidenceSum;

  mapping(address => uint8) public accessTier;
  mapping(uint256 => euint32) private encryptedSignals;
  mapping(uint256 => euint32) private encryptedConfidence;

  event SignalSubmitted(uint256 indexed signalId, address indexed analyst);
  event AccessTierUpdated(address indexed viewer, uint8 tier);

  modifier onlyPublisher() {
    require(msg.sender == publisher, "NOT_PUBLISHER");
    _;
  }

  constructor() {
    publisher = msg.sender;
    accessTier[msg.sender] = 3;
  }

  function submitSignal(
    externalEuint32 encryptedSentiment,
    externalEuint32 encryptedConfidenceScore,
    bytes calldata sentimentProof,
    bytes calldata confidenceProof
  ) external {
    euint32 sentiment = FHE.fromExternal(encryptedSentiment, sentimentProof);
    euint32 confidence = FHE.fromExternal(encryptedConfidenceScore, confidenceProof);

    encryptedSignals[signalCount] = sentiment;
    encryptedConfidence[signalCount] = confidence;
    sentimentSum = signalCount == 0 ? sentiment : FHE.add(sentimentSum, sentiment);
    confidenceSum = signalCount == 0 ? confidence : FHE.add(confidenceSum, confidence);

    FHE.allowThis(sentiment);
    FHE.allowThis(confidence);
    FHE.allowThis(sentimentSum);
    FHE.allowThis(confidenceSum);
    FHE.allow(sentiment, msg.sender);
    FHE.allow(confidence, msg.sender);
    FHE.allow(sentimentSum, publisher);
    FHE.allow(confidenceSum, publisher);

    emit SignalSubmitted(signalCount, msg.sender);
    signalCount += 1;
  }

  function setAccessTier(address viewer, uint8 tier) external onlyPublisher {
    require(tier <= 3, "BAD_TIER");
    accessTier[viewer] = tier;
    emit AccessTierUpdated(viewer, tier);
  }

  function allowAggregateIntel(address viewer) external onlyPublisher {
    require(accessTier[viewer] >= 2, "TIER_TOO_LOW");
    FHE.allow(sentimentSum, viewer);
    FHE.allow(confidenceSum, viewer);
  }

  function allowRawSignal(uint256 signalId, address viewer) external onlyPublisher {
    require(accessTier[viewer] >= 3, "TIER_TOO_LOW");
    require(signalId < signalCount, "BAD_SIGNAL");
    FHE.allow(encryptedSignals[signalId], viewer);
    FHE.allow(encryptedConfidence[signalId], viewer);
  }

  function getSentimentSumCiphertext() external view returns (euint32) {
    return sentimentSum;
  }

  function getConfidenceSumCiphertext() external view returns (euint32) {
    return confidenceSum;
  }
}
```

## Test

```javascript
import { expect } from "chai";
import { ethers } from "hardhat";

describe("RwaIntelligenceHub", function () {
  it("gates paid intelligence tiers", async function () {
    const [publisher, viewer] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("RwaIntelligenceHub");
    const hub = await Factory.deploy();
    expect(await hub.publisher()).to.equal(publisher.address);
    await expect(hub.connect(viewer).setAccessTier(viewer.address, 2)).to.be.revertedWith("NOT_PUBLISHER");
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
    <title>RWA Intelligence Hub</title>
    <script src="https://cdn.jsdelivr.net/npm/ethers@6.13.5/dist/ethers.umd.min.js"></script>
    <style>
      body { margin: 0; font-family: Palatino, serif; background: conic-gradient(from 180deg, #0f172a, #365314, #713f12, #0f172a); color: #fefce8; }
      main { max-width: 820px; margin: 42px auto; padding: 34px; background: rgba(20, 20, 10, .86); border-radius: 30px; border: 1px solid #bef264; }
      input, button { box-sizing: border-box; width: 100%; padding: 14px; border-radius: 12px; border: 0; margin-top: 12px; font-size: 16px; }
      button { background: #bef264; color: #1a2e05; font-weight: 900; cursor: pointer; }
      .grid { display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); }
      .card { padding: 18px; background: rgba(2, 6, 23, .78); border-radius: 16px; margin-top: 16px; }
    </style>
  </head>
  <body>
    <main>
      <h1>RWA Intelligence Hub</h1>
      <p>Analysts submit encrypted sentiment and confidence signals. Paid tiers unlock aggregate or raw private intelligence.</p>
      <div class="grid">
        <input id="sentiment" type="number" placeholder="Sentiment score 0-100" />
        <input id="confidence" type="number" placeholder="Confidence score 0-100" />
      </div>
      <button onclick="submitSignal()">Encrypt + Submit Signal</button>
      <div class="card" id="status">Ready for encrypted RWA signal.</div>
    </main>
    <script>
      const CONTRACT_ADDRESS = "__CONTRACT_ADDRESS__";
      async function submitSignal() {
        document.getElementById("status").textContent = "Production path encrypts sentiment and confidence as euint32 and calls submitSignal(handles[0], handles[1], proof0, proof1).";
      }
    </script>
  </body>
</html>
```

## Deployment

Use tier 1 for public metadata, tier 2 for encrypted aggregate decrypt access, and tier 3 for raw encrypted signal decrypt access.
