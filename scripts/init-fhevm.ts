import { ethers } from "hardhat";

async function main() {
  console.log("Initializing FHEVM on localhost...");
  
  const hre = require("hardhat");
  
  // Initialize the FHEVM CLI API (this deploys FHEVM contracts on localhost)
  await hre.fhevm.initializeCLIApi();
  
  console.log("FHEVM initialized successfully!");
  
  // Check all FHEVM contract addresses
  const provider = new ethers.JsonRpcProvider("http://localhost:8545");
  
  // Check code at all known addresses
  const addresses = [
    { name: "KMS", addr: "0x901F8942346f7AB3a01F6D7613119Bca447Bb030" },
    { name: "ACL", addr: "0x50157CFfD6bBFA2DECe204a89ec419c23ef5755D" },
    { name: "InputVerifier", addr: "0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0" },
    { name: "FHEVMExecutor", addr: "0x057efac22EeEC0258E2355141f3c657345a806d8" },
  ];
  
  for (const { name, addr } of addresses) {
    try {
      const code = await provider.getCode(addr);
      console.log(`${name} (${addr}): ${code !== "0x" ? "DEPLOYED" : "NOT DEPLOYED"} (length: ${code.length})`);
    } catch (e: any) {
      console.log(`${name} (${addr}): ERROR - ${e.message}`);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
