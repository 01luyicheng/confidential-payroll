import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { ethers, fhevm } from "hardhat";
import { ConfidentialPayroll, ConfidentialPayroll__factory } from "../types";
import { expect } from "chai";
import { FhevmType } from "@fhevm/hardhat-plugin";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
  charlie: HardhatEthersSigner;
};

async function deployFixture() {
  const factory = (await ethers.getContractFactory("ConfidentialPayroll")) as ConfidentialPayroll__factory;
  const payrollContract = (await factory.deploy()) as ConfidentialPayroll;
  const payrollContractAddress = await payrollContract.getAddress();

  return { payrollContract, payrollContractAddress };
}

describe("ConfidentialPayroll", function () {
  let signers: Signers;
  let payrollContract: ConfidentialPayroll;
  let payrollContractAddress: string;

  before(async function () {
    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = {
      deployer: ethSigners[0],
      alice: ethSigners[1],
      bob: ethSigners[2],
      charlie: ethSigners[3],
    };
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      console.warn(`This hardhat test suite cannot run on Sepolia Testnet`);
      this.skip();
    }

    ({ payrollContract, payrollContractAddress } = await deployFixture());

    const tx = await payrollContract.connect(signers.deployer).setPayrollInterval(1);
    await tx.wait();
  });

  async function addEmployeeHelper(employee: HardhatEthersSigner, salary: number) {
    const encryptedSalary = await fhevm
      .createEncryptedInput(payrollContractAddress, signers.deployer.address)
      .add32(salary)
      .encrypt();

    const tx = await payrollContract
      .connect(signers.deployer)
      .addEmployee(employee.address, encryptedSalary.handles[0], encryptedSalary.inputProof);
    await tx.wait();
  }

  async function startPeriodAndClaim(employee: HardhatEthersSigner) {
    let tx = await payrollContract.connect(signers.deployer).startPayrollPeriod();
    await tx.wait();

    tx = await payrollContract.connect(employee).claimSalary();
    await tx.wait();
  }

  describe("addEmployee", function () {
    it("owner can add employee successfully", async function () {
      const salary = 1000;
      await addEmployeeHelper(signers.alice, salary);

      expect(await payrollContract.isEmployee(signers.alice.address)).to.equal(true);

      const encryptedSalaryStored = await payrollContract.encryptedSalary(signers.alice.address);
      const decryptedSalary = await fhevm.userDecryptEuint(
        FhevmType.euint32,
        encryptedSalaryStored,
        payrollContractAddress,
        signers.alice,
      );
      expect(decryptedSalary).to.eq(salary);
    });

    it("non-owner cannot add employee", async function () {
      const salary = 1000;
      const encryptedSalary = await fhevm
        .createEncryptedInput(payrollContractAddress, signers.alice.address)
        .add32(salary)
        .encrypt();

      await expect(
        payrollContract
          .connect(signers.alice)
          .addEmployee(signers.bob.address, encryptedSalary.handles[0], encryptedSalary.inputProof),
      ).to.be.revertedWithCustomError(payrollContract, "OnlyOwner");
    });

    it("cannot add duplicate employee", async function () {
      await addEmployeeHelper(signers.alice, 1000);

      const encryptedSalary2 = await fhevm
        .createEncryptedInput(payrollContractAddress, signers.deployer.address)
        .add32(1000)
        .encrypt();

      await expect(
        payrollContract
          .connect(signers.deployer)
          .addEmployee(signers.alice.address, encryptedSalary2.handles[0], encryptedSalary2.inputProof),
      ).to.be.revertedWithCustomError(payrollContract, "EmployeeAlreadyExists");
    });

    it("cannot add zero address as employee", async function () {
      const encryptedSalary = await fhevm
        .createEncryptedInput(payrollContractAddress, signers.deployer.address)
        .add32(1000)
        .encrypt();

      await expect(
        payrollContract
          .connect(signers.deployer)
          .addEmployee(ethers.ZeroAddress, encryptedSalary.handles[0], encryptedSalary.inputProof),
      ).to.be.revertedWithCustomError(payrollContract, "InvalidAddress");
    });
  });

  describe("removeEmployee", function () {
    it("owner can remove employee", async function () {
      await addEmployeeHelper(signers.alice, 1000);
      expect(await payrollContract.isEmployee(signers.alice.address)).to.equal(true);

      const tx = await payrollContract.connect(signers.deployer).removeEmployee(signers.alice.address);
      await tx.wait();

      expect(await payrollContract.isEmployee(signers.alice.address)).to.equal(false);
    });

    it("non-owner cannot remove employee", async function () {
      await addEmployeeHelper(signers.alice, 1000);

      await expect(
        payrollContract.connect(signers.alice).removeEmployee(signers.bob.address),
      ).to.be.revertedWithCustomError(payrollContract, "OnlyOwner");
    });

    it("cannot remove non-employee", async function () {
      await expect(
        payrollContract.connect(signers.deployer).removeEmployee(signers.bob.address),
      ).to.be.revertedWithCustomError(payrollContract, "NotEmployee");
    });
  });

  describe("updateSalary", function () {
    it("owner can update employee salary", async function () {
      await addEmployeeHelper(signers.alice, 1000);

      const newSalary = 2000;
      const encryptedNewSalary = await fhevm
        .createEncryptedInput(payrollContractAddress, signers.deployer.address)
        .add32(newSalary)
        .encrypt();

      const tx = await payrollContract
        .connect(signers.deployer)
        .updateSalary(signers.alice.address, encryptedNewSalary.handles[0], encryptedNewSalary.inputProof);
      await tx.wait();

      const encryptedSalaryStored = await payrollContract.encryptedSalary(signers.alice.address);
      const decryptedSalary = await fhevm.userDecryptEuint(
        FhevmType.euint32,
        encryptedSalaryStored,
        payrollContractAddress,
        signers.alice,
      );
      expect(decryptedSalary).to.eq(newSalary);
    });

    it("non-owner cannot update salary", async function () {
      await addEmployeeHelper(signers.alice, 1000);

      const encryptedNewSalary = await fhevm
        .createEncryptedInput(payrollContractAddress, signers.alice.address)
        .add32(2000)
        .encrypt();

      await expect(
        payrollContract
          .connect(signers.alice)
          .updateSalary(signers.alice.address, encryptedNewSalary.handles[0], encryptedNewSalary.inputProof),
      ).to.be.revertedWithCustomError(payrollContract, "OnlyOwner");
    });

    it("cannot update salary of non-employee", async function () {
      const encryptedNewSalary = await fhevm
        .createEncryptedInput(payrollContractAddress, signers.deployer.address)
        .add32(2000)
        .encrypt();

      await expect(
        payrollContract
          .connect(signers.deployer)
          .updateSalary(signers.bob.address, encryptedNewSalary.handles[0], encryptedNewSalary.inputProof),
      ).to.be.revertedWithCustomError(payrollContract, "NotEmployee");
    });
  });

  describe("startPayrollPeriod", function () {
    it("owner can start payroll period", async function () {
      await addEmployeeHelper(signers.alice, 1000);

      const tx = await payrollContract.connect(signers.deployer).startPayrollPeriod();
      await tx.wait();

      expect(await payrollContract.currentPeriod()).to.eq(1);
    });

    it("non-owner cannot start payroll period", async function () {
      await expect(
        payrollContract.connect(signers.alice).startPayrollPeriod(),
      ).to.be.revertedWithCustomError(payrollContract, "OnlyOwner");
    });

    it("cannot start period with no employees", async function () {
      await expect(
        payrollContract.connect(signers.deployer).startPayrollPeriod(),
      ).to.be.revertedWithCustomError(payrollContract, "NoEmployees");
    });
  });

  describe("claimSalary", function () {
    it("employee can claim salary after period starts", async function () {
      const salary = 1000;
      await addEmployeeHelper(signers.alice, salary);

      let tx = await payrollContract.connect(signers.deployer).startPayrollPeriod();
      await tx.wait();

      tx = await payrollContract.connect(signers.alice).claimSalary();
      await tx.wait();

      const encryptedBalance = await payrollContract.encryptedBalance(signers.alice.address);
      const decryptedBalance = await fhevm.userDecryptEuint(
        FhevmType.euint32,
        encryptedBalance,
        payrollContractAddress,
        signers.alice,
      );
      expect(decryptedBalance).to.eq(salary);
    });

    it("employee cannot claim twice in same period", async function () {
      await addEmployeeHelper(signers.alice, 1000);

      let tx = await payrollContract.connect(signers.deployer).startPayrollPeriod();
      await tx.wait();

      tx = await payrollContract.connect(signers.alice).claimSalary();
      await tx.wait();

      await expect(
        payrollContract.connect(signers.alice).claimSalary(),
      ).to.be.revertedWithCustomError(payrollContract, "AlreadyClaimed");
    });

    it("employee can claim in next period", async function () {
      const salary = 1000;
      await addEmployeeHelper(signers.alice, salary);

      let tx = await payrollContract.connect(signers.deployer).startPayrollPeriod();
      await tx.wait();

      tx = await payrollContract.connect(signers.alice).claimSalary();
      await tx.wait();

      tx = await payrollContract.connect(signers.deployer).startPayrollPeriod();
      await tx.wait();

      tx = await payrollContract.connect(signers.alice).claimSalary();
      await tx.wait();

      const encryptedBalance = await payrollContract.encryptedBalance(signers.alice.address);
      const decryptedBalance = await fhevm.userDecryptEuint(
        FhevmType.euint32,
        encryptedBalance,
        payrollContractAddress,
        signers.alice,
      );
      expect(decryptedBalance).to.eq(salary * 2);
    });

    it("non-employee cannot claim salary", async function () {
      await addEmployeeHelper(signers.alice, 1000);

      const tx = await payrollContract.connect(signers.deployer).startPayrollPeriod();
      await tx.wait();

      await expect(
        payrollContract.connect(signers.bob).claimSalary(),
      ).to.be.revertedWithCustomError(payrollContract, "NotEmployee");
    });

    it("multiple employees can claim salary", async function () {
      const salary1 = 1000;
      const salary2 = 2000;
      await addEmployeeHelper(signers.alice, salary1);
      await addEmployeeHelper(signers.bob, salary2);

      let tx = await payrollContract.connect(signers.deployer).startPayrollPeriod();
      await tx.wait();

      tx = await payrollContract.connect(signers.alice).claimSalary();
      await tx.wait();

      tx = await payrollContract.connect(signers.bob).claimSalary();
      await tx.wait();

      const encryptedBalance1 = await payrollContract.encryptedBalance(signers.alice.address);
      const decryptedBalance1 = await fhevm.userDecryptEuint(
        FhevmType.euint32,
        encryptedBalance1,
        payrollContractAddress,
        signers.alice,
      );
      expect(decryptedBalance1).to.eq(salary1);

      const encryptedBalance2 = await payrollContract.encryptedBalance(signers.bob.address);
      const decryptedBalance2 = await fhevm.userDecryptEuint(
        FhevmType.euint32,
        encryptedBalance2,
        payrollContractAddress,
        signers.bob,
      );
      expect(decryptedBalance2).to.eq(salary2);
    });
  });

  describe("getMyBalance", function () {
    it("employee can query own encrypted balance", async function () {
      const salary = 1000;
      await addEmployeeHelper(signers.alice, salary);
      await startPeriodAndClaim(signers.alice);

      const encryptedBalance = await payrollContract.connect(signers.alice).getMyBalance();
      const decryptedBalance = await fhevm.userDecryptEuint(
        FhevmType.euint32,
        encryptedBalance,
        payrollContractAddress,
        signers.alice,
      );
      expect(decryptedBalance).to.eq(salary);
    });

    it("non-employee cannot query balance", async function () {
      await expect(payrollContract.connect(signers.bob).getMyBalance()).to.be.revertedWithCustomError(
        payrollContract,
        "NotEmployee",
      );
    });
  });

  describe("withdraw", function () {
    it("employee can withdraw partial amount and balance decreases", async function () {
      const salary = 1000;
      await addEmployeeHelper(signers.alice, salary);
      await startPeriodAndClaim(signers.alice);

      const withdrawAmount = 300;
      const encryptedWithdraw = await fhevm
        .createEncryptedInput(payrollContractAddress, signers.alice.address)
        .add32(withdrawAmount)
        .encrypt();

      const tx = await payrollContract
        .connect(signers.alice)
        .withdraw(encryptedWithdraw.handles[0], encryptedWithdraw.inputProof);
      await tx.wait();

      const encryptedBalance = await payrollContract.encryptedBalance(signers.alice.address);
      const decryptedBalance = await fhevm.userDecryptEuint(
        FhevmType.euint32,
        encryptedBalance,
        payrollContractAddress,
        signers.alice,
      );
      expect(decryptedBalance).to.eq(salary - withdrawAmount);
    });

    it("withdraw more than balance results in no change (FHE safe select)", async function () {
      const salary = 100;
      await addEmployeeHelper(signers.alice, salary);
      await startPeriodAndClaim(signers.alice);

      const withdrawAmount = 500;
      const encryptedWithdraw = await fhevm
        .createEncryptedInput(payrollContractAddress, signers.alice.address)
        .add32(withdrawAmount)
        .encrypt();

      const tx = await payrollContract
        .connect(signers.alice)
        .withdraw(encryptedWithdraw.handles[0], encryptedWithdraw.inputProof);
      await tx.wait();

      const encryptedBalance = await payrollContract.encryptedBalance(signers.alice.address);
      const decryptedBalance = await fhevm.userDecryptEuint(
        FhevmType.euint32,
        encryptedBalance,
        payrollContractAddress,
        signers.alice,
      );
      expect(decryptedBalance).to.eq(salary);
    });

    it("non-employee cannot withdraw", async function () {
      const withdrawAmount = 100;
      const encryptedWithdraw = await fhevm
        .createEncryptedInput(payrollContractAddress, signers.bob.address)
        .add32(withdrawAmount)
        .encrypt();

      await expect(
        payrollContract.connect(signers.bob).withdraw(encryptedWithdraw.handles[0], encryptedWithdraw.inputProof),
      ).to.be.revertedWithCustomError(payrollContract, "NotEmployee");
    });
  });

  describe("setPayrollInterval", function () {
    it("owner can set payroll interval successfully", async function () {
      const newInterval = 86400; // 1 day
      const tx = await payrollContract.connect(signers.deployer).setPayrollInterval(newInterval);
      await tx.wait();

      expect(await payrollContract.payrollInterval()).to.eq(newInterval);
    });

    it("non-owner cannot set payroll interval", async function () {
      await expect(
        payrollContract.connect(signers.alice).setPayrollInterval(86400),
      ).to.be.revertedWithCustomError(payrollContract, "OnlyOwner");
    });
  });

  describe("Events", function () {
    it("PayrollPeriodStarted event emits correct period", async function () {
      await addEmployeeHelper(signers.alice, 1000);

      const tx = await payrollContract.connect(signers.deployer).startPayrollPeriod();
      await tx.wait();

      await expect(tx)
        .to.emit(payrollContract, "PayrollPeriodStarted")
        .withArgs(1);
    });

    it("SalaryClaimed event emits correct employee and period", async function () {
      await addEmployeeHelper(signers.alice, 1000);

      let tx = await payrollContract.connect(signers.deployer).startPayrollPeriod();
      await tx.wait();

      tx = await payrollContract.connect(signers.alice).claimSalary();
      await tx.wait();

      await expect(tx)
        .to.emit(payrollContract, "SalaryClaimed")
        .withArgs(signers.alice.address, 1);
    });

    it("Withdrawal event emits correct employee", async function () {
      const salary = 1000;
      await addEmployeeHelper(signers.alice, salary);
      await startPeriodAndClaim(signers.alice);

      const withdrawAmount = 300;
      const encryptedWithdraw = await fhevm
        .createEncryptedInput(payrollContractAddress, signers.alice.address)
        .add32(withdrawAmount)
        .encrypt();

      const tx = await payrollContract
        .connect(signers.alice)
        .withdraw(encryptedWithdraw.handles[0], encryptedWithdraw.inputProof);
      await tx.wait();

      const receipt = await tx.wait();
      const event = receipt?.logs.find(
        (log: any) => log.fragment?.name === "Withdrawal"
      );
      expect(event).to.not.be.undefined;
      expect(event?.args[0]).to.equal(signers.alice.address);
    });
  });

  describe("Edge cases", function () {
    it("can add employee with zero salary", async function () {
      const salary = 0;
      await addEmployeeHelper(signers.alice, salary);

      expect(await payrollContract.isEmployee(signers.alice.address)).to.equal(true);

      const encryptedSalaryStored = await payrollContract.encryptedSalary(signers.alice.address);
      const decryptedSalary = await fhevm.userDecryptEuint(
        FhevmType.euint32,
        encryptedSalaryStored,
        payrollContractAddress,
        signers.alice,
      );
      expect(decryptedSalary).to.eq(salary);
    });

    it("withdraw amount of 0 does not change balance", async function () {
      const salary = 1000;
      await addEmployeeHelper(signers.alice, salary);
      await startPeriodAndClaim(signers.alice);

      const withdrawAmount = 0;
      const encryptedWithdraw = await fhevm
        .createEncryptedInput(payrollContractAddress, signers.alice.address)
        .add32(withdrawAmount)
        .encrypt();

      const tx = await payrollContract
        .connect(signers.alice)
        .withdraw(encryptedWithdraw.handles[0], encryptedWithdraw.inputProof);
      await tx.wait();

      const encryptedBalance = await payrollContract.encryptedBalance(signers.alice.address);
      const decryptedBalance = await fhevm.userDecryptEuint(
        FhevmType.euint32,
        encryptedBalance,
        payrollContractAddress,
        signers.alice,
      );
      expect(decryptedBalance).to.eq(salary);
    });

    it("cannot start period with no employees even after adding and removing all", async function () {
      await addEmployeeHelper(signers.alice, 1000);
      const tx = await payrollContract.connect(signers.deployer).removeEmployee(signers.alice.address);
      await tx.wait();

      await expect(
        payrollContract.connect(signers.deployer).startPayrollPeriod(),
      ).to.be.revertedWithCustomError(payrollContract, "NoEmployees");
    });
  });

  describe("ACL isolation", function () {
    it("other address cannot decrypt employee salary or balance", async function () {
      const salary = 1000;
      await addEmployeeHelper(signers.alice, salary);
      await startPeriodAndClaim(signers.alice);

      const encryptedSalaryStored = await payrollContract.encryptedSalary(signers.alice.address);
      const encryptedBalanceStored = await payrollContract.encryptedBalance(signers.alice.address);

      await expect(
        fhevm.userDecryptEuint(FhevmType.euint32, encryptedSalaryStored, payrollContractAddress, signers.bob),
      ).to.be.rejected;

      await expect(
        fhevm.userDecryptEuint(FhevmType.euint32, encryptedBalanceStored, payrollContractAddress, signers.bob),
      ).to.be.rejected;
    });

    it("contract itself can access encrypted data via claimSalary", async function () {
      const salary = 1500;
      await addEmployeeHelper(signers.alice, salary);

      let tx = await payrollContract.connect(signers.deployer).startPayrollPeriod();
      await tx.wait();

      tx = await payrollContract.connect(signers.alice).claimSalary();
      await tx.wait();

      const encryptedBalance = await payrollContract.encryptedBalance(signers.alice.address);
      const decryptedBalance = await fhevm.userDecryptEuint(
        FhevmType.euint32,
        encryptedBalance,
        payrollContractAddress,
        signers.alice,
      );
      expect(decryptedBalance).to.eq(salary);
    });
  });
});
