const { ethers } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  const adminAddress = process.env.ADMIN_ADDRESS || deployer.address;
  const relayerAddress = process.env.RELAYER_ADDRESS || deployer.address;

  console.log("Deploying LandRegistry...");
  console.log("  Admin:   ", adminAddress);
  console.log("  Relayer: ", relayerAddress);

  const LandRegistry = await ethers.getContractFactory("LandRegistry");
  const registry = await LandRegistry.deploy(adminAddress, relayerAddress);
  await registry.waitForDeployment();

  const address = await registry.getAddress();
  console.log("LandRegistry deployed to:", address);
  console.log("\nAdd to Backend/.env:");
  console.log(`SMART_CONTRACT_ADDRESS=${address}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
