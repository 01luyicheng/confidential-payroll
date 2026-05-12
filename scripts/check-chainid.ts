import { ethers } from "hardhat";

async function main() {
  const provider = new ethers.JsonRpcProvider("http://localhost:8545");
  const network = await provider.getNetwork();
  console.log("Current chain ID:", network.chainId.toString());
  
  const contract = await ethers.getContractAt("ConfidentialPayroll", "0x5FbDB2315678afecb367f032d93F642f64180aa3");
  const protocolId = await contract.confidentialProtocolId();
  console.log("Contract protocol ID:", protocolId.toString());
  
  // Protocol IDs:
  // 1 = Ethereum mainnet
  // 10001 = Sepolia
  // max uint256 = Local
  
  if (protocolId.toString() === "1") {
    console.log("Contract is using ETHEREUM MAINNET config");
  } else if (protocolId.toString() === "10001") {
    console.log("Contract is using SEPOLIA config");
  } else if (protocolId.toString() === ethers.MaxUint256.toString()) {
    console.log("Contract is using LOCAL config");
  } else {
    console.log("Unknown config");
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
