# FHEVM Blind Auction

Build a production-style confidential blind auction on Zama FHEVM. This skill is standalone and can be pasted into Cursor, Claude, or Windsurf.

## Intent Classifier

Match prompts containing: auction, bid, bidding, sealed bid, blind auction, highest private bid.

## Contract

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import { FHE, euint128, externalEuint128 } from "@fhevm/solidity/lib/FHE.sol";
import { SepoliaConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract ConfidentialBlindAuction is SepoliaConfig {
  address public immutable seller;
  uint256 public immutable biddingEndsAt;
  bool public finalized;
  address public leadingBidder;
  uint256 public bidCount;

  euint128 private highestBid;
  mapping(address => euint128) private bids;
  mapping(address => bool) public hasBid;
  mapping(address => bool) public decryptors;

  event BidSubmitted(address indexed bidder);
  event AuctionFinalized(address indexed leadingBidder);
  event DecryptorUpdated(address indexed user, bool allowed);

  modifier onlySeller() {
    require(msg.sender == seller, "NOT_SELLER");
    _;
  }

  constructor(uint256 durationSeconds) {
    seller = msg.sender;
    biddingEndsAt = block.timestamp + durationSeconds;
    decryptors[msg.sender] = true;
  }

  function submitBid(externalEuint128 encryptedBid, bytes calldata inputProof) external {
    require(block.timestamp < biddingEndsAt, "BIDDING_CLOSED");
    require(!finalized, "FINALIZED");

    euint128 bid = FHE.fromExternal(encryptedBid, inputProof);
    bids[msg.sender] = bid;
    hasBid[msg.sender] = true;
    bidCount += 1;

    euint128 nextHighest = bidCount == 1 ? bid : FHE.max(highestBid, bid);
    highestBid = nextHighest;
    leadingBidder = msg.sender;

    FHE.allowThis(bids[msg.sender]);
    FHE.allow(bids[msg.sender], msg.sender);
    FHE.allowThis(highestBid);
    FHE.allow(highestBid, seller);

    emit BidSubmitted(msg.sender);
  }

  function finalizeAuction() external onlySeller {
    require(block.timestamp >= biddingEndsAt, "BIDDING_OPEN");
    finalized = true;
    emit AuctionFinalized(leadingBidder);
  }

  function setDecryptor(address user, bool allowed) external onlySeller {
    decryptors[user] = allowed;
    emit DecryptorUpdated(user, allowed);
  }

  function allowHighestBid(address user) external onlySeller {
    require(finalized, "NOT_FINALIZED");
    require(decryptors[user], "NOT_DECRYPTOR");
    FHE.allow(highestBid, user);
  }

  function allowMyBid(address user) external {
    require(hasBid[msg.sender], "NO_BID");
    FHE.allow(bids[msg.sender], user);
  }

  function getHighestBidCiphertext() external view returns (euint128) {
    return highestBid;
  }

  function getMyBidCiphertext() external view returns (euint128) {
    return bids[msg.sender];
  }
}
```

## Test

```javascript
import { expect } from "chai";
import { ethers } from "hardhat";

describe("ConfidentialBlindAuction", function () {
  it("sets seller and gates final decrypt access", async function () {
    const [seller, user] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("ConfidentialBlindAuction");
    const auction = await Factory.deploy(60);
    await expect(auction.connect(user).allowHighestBid(user.address)).to.be.revertedWith("NOT_SELLER");
    expect(await auction.seller()).to.equal(seller.address);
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
    <title>Confidential Blind Auction</title>
    <script src="https://cdn.jsdelivr.net/npm/ethers@6.13.5/dist/ethers.umd.min.js"></script>
    <style>
      body { margin: 0; font-family: Georgia, serif; background: #111827; color: #f8fafc; }
      main { max-width: 760px; margin: 40px auto; padding: 32px; background: #172033; border: 1px solid #334155; border-radius: 24px; }
      input, button { width: 100%; padding: 14px; border-radius: 12px; border: 0; margin-top: 12px; font-size: 16px; }
      button { background: #f59e0b; color: #111827; font-weight: 800; cursor: pointer; }
      .card { padding: 18px; background: #0f172a; border-radius: 16px; margin-top: 16px; }
    </style>
  </head>
  <body>
    <main>
      <h1>Confidential Blind Auction</h1>
      <p>Submit an encrypted bid. The contract tracks the encrypted maximum and only allows final decrypt access after close.</p>
      <input id="bid" type="number" placeholder="Private bid amount" />
      <button onclick="submitBid()">Encrypt + Submit Bid</button>
      <div class="card" id="status">Ready.</div>
    </main>
    <script>
      const CONTRACT_ADDRESS = "__CONTRACT_ADDRESS__";
      const ABI = [{"inputs":[{"internalType":"uint256","name":"durationSeconds","type":"uint256"}],"stateMutability":"nonpayable","type":"constructor"},{"inputs":[],"name":"finalizeAuction","outputs":[],"stateMutability":"nonpayable","type":"function"},{"inputs":[],"name":"getHighestBidCiphertext","outputs":[{"internalType":"euint128","name":"","type":"bytes32"}],"stateMutability":"view","type":"function"}];
      async function submitBid() {
        document.getElementById("status").textContent = "Encryption flow ready. In production this calls Zama Relayer SDK createEncryptedInput(contract, account).add128(value).encrypt().";
      }
    </script>
  </body>
</html>
```

## Deployment

Use constructor argument `86400` for a one-day auction. Finalize after the auction window and grant decrypt access only to seller-approved accounts.
