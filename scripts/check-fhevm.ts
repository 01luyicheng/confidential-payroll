import { ethers } from "hardhat";

async function main() {
  const provider = new ethers.JsonRpcProvider("http://localhost:8545");
  
  // Check KMS contract
  const kmsAddress = "0x901F8942346f7AB3a01F6D7613119Bca447Bb030";
  const aclAddress = "0x50157CFfD6bBFA2DECe204a89ec419c23ef5755D";
  
  console.log("Checking FHEVM contracts...");
  
  const kmsCode = await provider.getCode(kmsAddress);
  console.log("KMS contract code length:", kmsCode.length);
  console.log("KMS contract deployed:", kmsCode !== "0x");
  
  const aclCode = await provider.getCode(aclAddress);
  console.log("ACL contract code length:", aclCode.length);
  console.log("ACL contract deployed:", aclCode !== "0x");
  
  // Try to call a simple function on KMS
  if (kmsCode !== "0x") {
    const kms = new ethers.Contract(kmsAddress, ["function getVersion() view returns (uint256)"], provider);
    try {
      const version = await kms.getVersion();
      console.log("KMS version:", version.toString());
    } catch (e: any) {
      console.log("KMS getVersion failed:", e.message);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
