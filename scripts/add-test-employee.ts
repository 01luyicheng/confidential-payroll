import { ethers } from "hardhat";

async function main() {
  const contractAddress = "0x5FbDB2315678afecb367f032d93F642f64180aa3";
  const [owner] = await ethers.getSigners();
  
  console.log("Using owner:", owner.address);
  
  const contract = await ethers.getContractAt("ConfidentialPayroll", contractAddress, owner);
  
  // Test employee address (Hardhat account #1)
  const employeeAddress = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";
  
  // Salary: 1000 tokens - we need to create a mock encrypted value for testing
  // In production, this would be properly encrypted using fhevmjs
  const mockEncryptedSalary = ethers.zeroPadValue(ethers.toUtf8Bytes("1000"), 32);
  const mockInputProof = "0x";
  
  console.log("Adding employee:", employeeAddress);
  console.log("Mock encrypted salary:", mockEncryptedSalary);
  
  try {
    const tx = await contract.addEmployee(
      employeeAddress,
      mockEncryptedSalary,
      mockInputProof
    );
    
    await tx.wait();
    console.log("Employee added successfully!");
    
    // Verify
    const isEmp = await contract.isEmployee(employeeAddress);
    console.log("Is employee:", isEmp);
    
    const count = await contract.employeeCount();
    console.log("Total employees:", count.toString());
    
  } catch (error: any) {
    console.error("Error adding employee:", error.message);
    if (error.data) {
      console.error("Error data:", error.data);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
