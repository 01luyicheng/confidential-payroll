import { ethers } from "hardhat";

async function main() {
  const provider = new ethers.JsonRpcProvider("http://localhost:8545");
  
  // Read addresses from cache file
  const fs = await import("fs");
  const cacheFile = "./fhevmTemp/precompiled-fhevm-host-contracts-addresses.json";
  
  // KMSVerifier uses Sepolia address on local mock network
  const KMS_VERIFIER_ADDRESS = "0xbE0E383937d564D7FF0BC3b46c51f0bF8d5C311A";
  
  let addresses: { name: string; addr: string }[];
  
  if (fs.existsSync(cacheFile)) {
    const cache = JSON.parse(fs.readFileSync(cacheFile, "utf8"));
    addresses = [
      { name: "ACL", addr: cache.ACLAddress },
      { name: "FHEVMExecutor", addr: cache.CoprocessorAddress },
      { name: "KMSVerifier (Sepolia addr on local)", addr: KMS_VERIFIER_ADDRESS },
      { name: "InputVerifier", addr: cache.InputVerifierAddress },
      { name: "HCULimit", addr: cache.HCULimitAddress },
    ];
    console.log("Using addresses from cache file + Sepolia KMSVerifier:\n");
  } else {
    addresses = [
      { name: "ACL", addr: "0x50157CFfD6bBFA2DECe204a89ec419c23ef5755D" },
      { name: "FHEVMExecutor", addr: "0xe3a9105a3a932253A70F126eb1E3b589C643dD24" },
      { name: "KMSVerifier", addr: KMS_VERIFIER_ADDRESS },
      { name: "InputVerifier", addr: "0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0" },
      { name: "HCULimit", addr: "0x057efac22EeEC0258E2355141f3c657345a806d8" },
    ];
    console.log("Using hardcoded addresses:\n");
  }
  
  console.log("Checking all FHEVM contracts on localhost...\n");
  
  for (const { name, addr } of addresses) {
    try {
      const checksumAddr = ethers.getAddress(addr);
      const code = await provider.getCode(checksumAddr);
      const status = code !== "0x" ? "✅ DEPLOYED" : "❌ NOT DEPLOYED";
      console.log(`${name} (${checksumAddr}): ${status} (code length: ${code.length})`);
    } catch (e: any) {
      console.log(`${name} (${addr}): ❌ ERROR - ${e.message}`);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
