import { ethers } from "hardhat";

async function main() {
  const contractAddress = "0x5FbDB2315678afecb367f032d93F642f64180aa3";
  const contract = await ethers.getContractAt("ConfidentialPayroll", contractAddress);
  
  console.log("Contract address:", contractAddress);
  console.log("Owner:", await contract.owner());
  console.log("Payroll interval:", (await contract.payrollInterval()).toString());
  console.log("Employee count:", (await contract.employeeCount()).toString());
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
