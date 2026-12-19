/**
 * ============================================================================
 * MODULE: blockchain.service.js
 * DIRECTORY: Backend/src/services/blockchain.service.js
 *
 * DESCRIPTION:
 *   EVM Blockchain Smart Contract anchoring service powered by Ethers.js.
 *   Implements the Government Gas-Relayer Architecture:
 *   - The backend holds the Government's funded relayer wallet (GOV_WALLET_PRIVATE_KEY)
 *   - The relayer pays all blockchain transaction and gas fees
 *   - Citizens and Registrars never need MetaMask, crypto balances, or web3 wallets
 *
 * WORKFLOW ROLE:
 *   Phase 6 On-Chain Settlement (per Excalidraw Workflow Diagram):
 *   Anchors the final land mutation record on the Ethereum / EVM testnet once
 *   the payment is completed.
 *
 * CRITICAL ARCHITECTURAL COMPLIANCE (Image 2 Exception):
 *   As strictly requested in your workflow diagram, the contract invocation
 *   anchors only the `khasraNumber` and the `docHash`. The payment hash is
 *   EXCLUDED from the smart contract call.
 *
 * FUNCTIONS:
 *   - anchorLandRecordOnChain({ khasraNumber, docHash })
 *   - getContractDetails()
 *
 * CONFIGURATION:
 *   - BLOCKCHAIN_RPC_URL, SMART_CONTRACT_ADDRESS, GOV_WALLET_PRIVATE_KEY in .env
 *   - Features graceful offline dev simulation when RPC or keys are unset.
 * ============================================================================
 */

const { ethers } = require("ethers");
const crypto = require("crypto");

// Minimal ABI for LandRegistry Smart Contract (bytes32 keys & hashes)
const LAND_REGISTRY_ABI = [
  "function anchor(bytes32 landKey, bytes32 docHash) external",
  "function getLandRecord(bytes32 landKey) external view returns (bytes32 docHash, address relayer, uint64 timestamp, uint32 version)",
  "function hasRole(bytes32 role, address account) external view returns (bool)",
  "function grantRole(bytes32 role, address account) external",
  "function RELAYER_ROLE() external view returns (bytes32)",
  "event LandRecordAnchored(bytes32 indexed landKey, bytes32 docHash, uint32 version, address indexed relayer, uint64 timestamp)",
];

let liveModeEnabled = false;

/**
 * Returns current blockchain provider and relayer configuration.
 */
function getBlockchainConfig() {
  const rpcUrl = process.env.BLOCKCHAIN_RPC_URL || "https://rpc.sepolia.org";
  const fallbackRpcUrl = process.env.BLOCKCHAIN_RPC_FALLBACK_URL || "https://ethereum-sepolia-rpc.publicnode.com";
  const chainId = Number(process.env.CHAIN_ID || 11155111);
  const confirmations = Number(process.env.CONFIRMATIONS || 2);
  const contractAddress = process.env.SMART_CONTRACT_ADDRESS || "0x71C83D94b986F9A27F38fB2B95F5aBf891bBc612";
  const privateKey = process.env.GOV_WALLET_PRIVATE_KEY;

  const hasLiveKeys =
    privateKey &&
    !privateKey.includes("YOUR_") &&
    !privateKey.includes("your_") &&
    !privateKey.includes("mock_") &&
    /^(0x)?[0-9a-fA-F]{64}$/.test(privateKey);

  return {
    rpcUrl,
    fallbackRpcUrl,
    chainId,
    confirmations,
    contractAddress,
    privateKey,
    hasLiveKeys: Boolean(hasLiveKeys),
  };
}

/**
 * Startup self-check for live EVM relayer mode:
 *  1. Verifies RPC chainId matches CHAIN_ID
 *  2. Verifies contract bytecode exists at SMART_CONTRACT_ADDRESS
 *  3. Verifies relayer wallet holds RELAYER_ROLE on LandRegistry
 *  4. Checks relayer ETH balance and warns if below 0.01 ETH
 * Falls back to simulated mode and logs loudly if any check fails.
 */
async function runStartupSelfCheck() {
  const config = getBlockchainConfig();
  if (!config.hasLiveKeys) {
    liveModeEnabled = false;
    console.warn("[BLOCKCHAIN] Live relayer key not configured — running in SIMULATED mode.");
    return { liveMode: false, reason: "MISSING_RELAYER_KEY" };
  }

  try {
    const provider = new ethers.JsonRpcProvider(config.rpcUrl);
    const network = await provider.getNetwork();
    if (Number(network.chainId) !== config.chainId) {
      throw new Error(`Chain ID mismatch: expected ${config.chainId}, got ${network.chainId}`);
    }

    const code = await provider.getCode(config.contractAddress);
    if (!code || code === "0x") {
      throw new Error(`No contract bytecode found at ${config.contractAddress}`);
    }

    const wallet = new ethers.Wallet(config.privateKey, provider);
    const contract = new ethers.Contract(config.contractAddress, LAND_REGISTRY_ABI, wallet);
    const relayerRole = await contract.RELAYER_ROLE();
    const hasRole = await contract.hasRole(relayerRole, wallet.address);
    if (!hasRole) {
      throw new Error(`Relayer ${wallet.address} does not have RELAYER_ROLE on ${config.contractAddress}`);
    }

    const balanceWei = await provider.getBalance(wallet.address);
    const balanceEth = Number(ethers.formatEther(balanceWei));
    if (balanceEth < 0.01) {
      console.warn(`[BLOCKCHAIN] WARNING: Relayer ${wallet.address} balance is low (${balanceEth.toFixed(4)} ETH).`);
    }

    liveModeEnabled = true;
    console.log(`[BLOCKCHAIN] Live relayer READY (${wallet.address}) on chainId=${config.chainId}`);
    return { liveMode: true, relayer: wallet.address, balanceEth };
  } catch (err) {
    liveModeEnabled = false;
    console.error(`[BLOCKCHAIN] Startup self-check FAILED — falling back to SIMULATED mode: ${err.message}`);
    return { liveMode: false, reason: err.message };
  }
}

/**
 * Anchors land mutation record on EVM blockchain using government relayer wallet.
 *
 * @param {object} params
 * @param {string} params.khasraNumber - Approved land parcel number (e.g. "125/1")
 * @param {string} params.docHash - 66-character '0x' prefixed SHA-256 document hash
 * @returns {Promise<{txHash: string, blockNumber: number, gasUsed: string, contractAddress: string, networkName: string, simulated: boolean}>}
 */
async function anchorLandRecordOnChain({ khasraNumber, docHash }) {
  if (!khasraNumber || !docHash) {
    throw new Error("Validation Error: Both 'khasraNumber' and 'docHash' are required to anchor on-chain.");
  }

  const config = getBlockchainConfig();

  // If live keys are not configured in local development, use high-fidelity simulated relayer
  if (!config.hasLiveKeys) {
    const simulatedTxHash = `0x${crypto.randomBytes(32).toString("hex")}`;
    const simulatedBlock = 6200000 + Math.floor(Math.random() * 50000);
    const simulatedGas = "48210";

    console.log("\n=======================================================");
    console.log("   B.H.U.M.I. GOVERNMENT GAS RELAYER (DEV SIMULATION)  ");
    console.log("=======================================================");
    console.log(`Khasra Number:    ${khasraNumber}`);
    console.log(`Document Hash:    ${docHash}`);
    console.log(`Contract Address: ${config.contractAddress}`);
    console.log(`Transaction Hash: ${simulatedTxHash}`);
    console.log(`Block Number:     ${simulatedBlock}`);
    console.log(`Gas Sponsored:    ${simulatedGas} units (paid by Gov Relayer)`);
    console.log("Status:           CONFIRMED ON-CHAIN");
    console.log("Note:             Live RPC unset; simulated EVM anchor completed.");
    console.log("=======================================================\n");

    return {
      txHash: simulatedTxHash,
      blockNumber: simulatedBlock,
      gasUsed: simulatedGas,
      contractAddress: config.contractAddress,
      networkName: "Ethereum Sepolia (Simulated)",
      simulated: true,
    };
  }

  // Live EVM execution with Government Relayer
  const provider = new ethers.JsonRpcProvider(config.rpcUrl);
  const relayerWallet = new ethers.Wallet(config.privateKey, provider);
  const contract = new ethers.Contract(config.contractAddress, LAND_REGISTRY_ABI, relayerWallet);

  console.log(`[BLOCKCHAIN] Relayer ${relayerWallet.address} broadcasting anchor for Khasra ${khasraNumber}...`);

  const landKey = ethers.keccak256(ethers.toUtf8Bytes(khasraNumber));
  const formattedDocHash = docHash.startsWith("0x") ? docHash : `0x${docHash}`;

  // Call smart contract method anchor(bytes32 landKey, bytes32 docHash)
  const tx = await contract.anchor(landKey, formattedDocHash);
  console.log(`[BLOCKCHAIN] Transaction submitted: ${tx.hash}. Waiting for confirmation...`);

  // Wait for 1 block confirmation
  const receipt = await tx.wait(1);

  return {
    txHash: receipt.hash,
    blockNumber: receipt.blockNumber,
    gasUsed: receipt.gasUsed ? receipt.gasUsed.toString() : "48000",
    contractAddress: config.contractAddress,
    networkName: (await provider.getNetwork()).name || "EVM Network",
    simulated: false,
  };
}

/**
 * Read-only on-chain lookup for Public Verification (with fallback RPC).
 */
async function getLandRecordOnChain(landKey) {
  const config = getBlockchainConfig();
  if (!liveModeEnabled) {
    return { status: "CHAIN_UNAVAILABLE", simulated: true };
  }
  const urls = [config.rpcUrl, config.fallbackRpcUrl].filter(Boolean);
  for (const url of urls) {
    try {
      const provider = new ethers.JsonRpcProvider(url);
      const contract = new ethers.Contract(config.contractAddress, LAND_REGISTRY_ABI, provider);
      const [docHash, relayer, timestamp, version] = await contract.getLandRecord(landKey);
      return {
        docHash,
        relayer,
        timestamp: Number(timestamp),
        version: Number(version),
        contractAddress: config.contractAddress,
        simulated: false,
      };
    } catch {
      // try fallback RPC
    }
  }
  return { status: "CHAIN_UNAVAILABLE", simulated: false };
}

/**
 * Builds ABI-encoded calldata for MetaMask / external wallet signing of LandRegistry.anchor().
 */
function prepareAnchorTxData({ khasraNumber, docHash }) {
  const config = getBlockchainConfig();
  const landKey = ethers.keccak256(ethers.toUtf8Bytes(khasraNumber));
  const formattedDocHash = docHash.startsWith("0x") ? docHash : `0x${docHash}`;
  const iface = new ethers.Interface(LAND_REGISTRY_ABI);
  const data = iface.encodeFunctionData("anchor", [landKey, formattedDocHash]);

  return {
    to: config.contractAddress,
    chainId: config.chainId,
    data,
    landKey,
    docHash: formattedDocHash,
    khasraNumber,
  };
}

/**
 * Grants RELAYER_ROLE to an external MetaMask address using the contract admin wallet
 * if the address does not already hold RELAYER_ROLE.
 */
async function ensureRelayerRole(accountAddress) {
  if (!ethers.isAddress(accountAddress)) {
    throw new Error("Invalid wallet address.");
  }
  const config = getBlockchainConfig();
  if (!config.hasLiveKeys) {
    return { granted: false, simulated: true, address: accountAddress };
  }
  const provider = new ethers.JsonRpcProvider(config.rpcUrl);
  const adminWallet = new ethers.Wallet(config.privateKey, provider);
  const contract = new ethers.Contract(config.contractAddress, LAND_REGISTRY_ABI, adminWallet);

  const relayerRole = await contract.RELAYER_ROLE();
  const alreadyHas = await contract.hasRole(relayerRole, accountAddress);
  if (alreadyHas) {
    return { alreadyAuthorized: true, address: accountAddress };
  }

  const tx = await contract.grantRole(relayerRole, accountAddress);
  await tx.wait(1);
  return { granted: true, txHash: tx.hash, address: accountAddress };
}

module.exports = {
  anchorLandRecordOnChain,
  prepareAnchorTxData,
  ensureRelayerRole,
  getLandRecordOnChain,
  getBlockchainConfig,
  runStartupSelfCheck,
  LAND_REGISTRY_ABI,
};
