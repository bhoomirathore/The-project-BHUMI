const { expect } = require("chai");
const { ethers } = require("hardhat");
const { anyValue } = require("@nomicfoundation/hardhat-chai-matchers/withArgs");

describe("LandRegistry", function () {
  let registry;
  let admin, relayer, unauthorized;
  const landKey = ethers.solidityPackedKeccak256(
    ["string", "string", "string", "string"],
    ["jaipur", "sanganer", "testvillage", "125/1"]
  );
  const docHash1 = ethers.keccak256(ethers.toUtf8Bytes("deed-v1"));
  const docHash2 = ethers.keccak256(ethers.toUtf8Bytes("deed-v2"));

  beforeEach(async function () {
    [admin, relayer, unauthorized] = await ethers.getSigners();
    const LandRegistry = await ethers.getContractFactory("LandRegistry");
    registry = await LandRegistry.deploy(admin.address, relayer.address);
    await registry.waitForDeployment();
  });

  it("reverts when called by an unauthorized account", async function () {
    await expect(
      registry.connect(unauthorized).anchor(landKey, docHash1)
    ).to.be.revertedWithCustomError(registry, "AccessControlUnauthorizedAccount");
  });

  it("reverts on EmptyHash (bytes32(0))", async function () {
    await expect(
      registry.connect(relayer).anchor(landKey, ethers.ZeroHash)
    ).to.be.revertedWithCustomError(registry, "EmptyHash");
  });

  it("anchors record, emits LandRecordAnchored, and increments version on resale", async function () {
    const tx1 = await registry.connect(relayer).anchor(landKey, docHash1);
    const receipt1 = await tx1.wait();
    const block1 = await ethers.provider.getBlock(receipt1.blockNumber);

    await expect(tx1)
      .to.emit(registry, "LandRecordAnchored")
      .withArgs(landKey, docHash1, 1, relayer.address, block1.timestamp);

    let rec = await registry.getLandRecord(landKey);
    expect(rec.docHash).to.equal(docHash1);
    expect(rec.relayer).to.equal(relayer.address);
    expect(rec.version).to.equal(1);

    // Second sale (resale) increments version to 2
    await expect(registry.connect(relayer).anchor(landKey, docHash2))
      .to.emit(registry, "LandRecordAnchored")
      .withArgs(landKey, docHash2, 2, relayer.address, anyValue);

    rec = await registry.getLandRecord(landKey);
    expect(rec.docHash).to.equal(docHash2);
    expect(rec.version).to.equal(2);
  });

  it("reverts with AlreadyAnchored on duplicate docHash", async function () {
    await registry.connect(relayer).anchor(landKey, docHash1);
    await expect(
      registry.connect(relayer).anchor(landKey, docHash1)
    ).to.be.revertedWithCustomError(registry, "AlreadyAnchored");
  });

  it("blocks anchor when paused and allows after unpause", async function () {
    await registry.connect(admin).pause();
    await expect(
      registry.connect(relayer).anchor(landKey, docHash1)
    ).to.be.revertedWithCustomError(registry, "EnforcedPause");

    await registry.connect(admin).unpause();
    await expect(registry.connect(relayer).anchor(landKey, docHash1)).to.not.be.reverted;
  });
});
