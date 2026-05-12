// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint32, ebool, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title Confidential Payroll Contract
/// @notice A privacy-preserving payroll system using FHE. Only the owner can add/remove employees,
///         update salaries, and start payroll periods. Employees can claim salary and withdraw.
///         Employee addresses are public; only salary and balance amounts are confidential.
contract ConfidentialPayroll is ZamaEthereumConfig {
    address public owner;

    mapping(address => bool) public isEmployee;
    mapping(address => euint32) public encryptedSalary;
    mapping(address => euint32) public encryptedBalance;
    mapping(address => uint256) public lastClaimedPeriod;
    mapping(address => uint256) public employeeIndex;

    address[] public employees;
    uint256 public currentPeriod;
    uint256 public lastPayrollTimestamp;

    uint256 public payrollInterval;

    event PayrollIntervalUpdated(uint256 newInterval);

    event EmployeeAdded(address indexed employee);
    event EmployeeRemoved(address indexed employee);
    event SalaryUpdated(address indexed employee);
    event PayrollPeriodStarted(uint256 indexed period);
    event SalaryClaimed(address indexed employee, uint256 indexed period);
    event Withdrawal(address indexed employee, euint32 amount);

    error OnlyOwner();
    error EmployeeAlreadyExists();
    error NotEmployee();
    error InvalidAddress();
    error AlreadyClaimed();
    error NoEmployees();
    error PayrollTooSoon();
    error InvalidInterval();

    modifier onlyOwner() {
        if (msg.sender != owner) revert OnlyOwner();
        _;
    }

    modifier onlyEmployee() {
        if (!isEmployee[msg.sender]) revert NotEmployee();
        _;
    }

    constructor() {
        owner = msg.sender;
        payrollInterval = 30 days;
    }

    function setPayrollInterval(uint256 interval) external onlyOwner {
        if (interval == 0) revert InvalidInterval();
        payrollInterval = interval;
        emit PayrollIntervalUpdated(interval);
    }

    /// @notice Add a new employee and set their encrypted salary.
    /// @param employee The address of the employee.
    /// @param salaryEncrypted The encrypted salary value (euint32).
    /// @param inputProof The input proof for the encrypted salary.
    function addEmployee(
        address employee,
        externalEuint32 salaryEncrypted,
        bytes calldata inputProof
    ) external onlyOwner {
        if (employee == address(0)) revert InvalidAddress();
        if (isEmployee[employee]) revert EmployeeAlreadyExists();

        euint32 salary = FHE.fromExternal(salaryEncrypted, inputProof);

        isEmployee[employee] = true;
        encryptedSalary[employee] = salary;
        encryptedBalance[employee] = FHE.asEuint32(0);
        lastClaimedPeriod[employee] = currentPeriod;

        employeeIndex[employee] = employees.length;
        employees.push(employee);

        FHE.allowThis(encryptedSalary[employee]);
        FHE.allow(encryptedSalary[employee], employee);

        FHE.allowThis(encryptedBalance[employee]);
        FHE.allow(encryptedBalance[employee], employee);

        emit EmployeeAdded(employee);
    }

    /// @notice Remove an employee from the payroll system.
    /// @param employee The address of the employee to remove.
    function removeEmployee(address employee) external onlyOwner {
        if (!isEmployee[employee]) revert NotEmployee();

        isEmployee[employee] = false;
        encryptedSalary[employee] = FHE.asEuint32(0);
        encryptedBalance[employee] = FHE.asEuint32(0);
        lastClaimedPeriod[employee] = 0;

        uint256 index = employeeIndex[employee];
        address lastEmployee = employees[employees.length - 1];
        employees[index] = lastEmployee;
        employeeIndex[lastEmployee] = index;
        employees.pop();
        delete employeeIndex[employee];

        emit EmployeeRemoved(employee);
    }

    /// @notice Update an employee's encrypted salary.
    /// @param employee The address of the employee.
    /// @param newSalaryEncrypted The new encrypted salary value.
    /// @param inputProof The input proof for the encrypted salary.
    function updateSalary(
        address employee,
        externalEuint32 newSalaryEncrypted,
        bytes calldata inputProof
    ) external onlyOwner {
        if (!isEmployee[employee]) revert NotEmployee();

        euint32 newSalary = FHE.fromExternal(newSalaryEncrypted, inputProof);
        encryptedSalary[employee] = newSalary;

        FHE.allowThis(encryptedSalary[employee]);
        FHE.allow(encryptedSalary[employee], employee);

        emit SalaryUpdated(employee);
    }

    /// @notice Start a new payroll period. Owner must call this before employees can claim.
    function startPayrollPeriod() external onlyOwner {
        if (employees.length == 0) revert NoEmployees();
        if (block.timestamp < lastPayrollTimestamp + payrollInterval && currentPeriod > 0)
            revert PayrollTooSoon();

        currentPeriod++;
        lastPayrollTimestamp = block.timestamp;

        emit PayrollPeriodStarted(currentPeriod);
    }

    /// @notice Employee claims their salary for the current period (pull pattern).
    function claimSalary() external onlyEmployee {
        if (lastClaimedPeriod[msg.sender] >= currentPeriod) revert AlreadyClaimed();

        lastClaimedPeriod[msg.sender] = currentPeriod;
        encryptedBalance[msg.sender] = FHE.add(encryptedBalance[msg.sender], encryptedSalary[msg.sender]);

        FHE.allowThis(encryptedBalance[msg.sender]);
        FHE.allow(encryptedBalance[msg.sender], msg.sender);

        emit SalaryClaimed(msg.sender, currentPeriod);
    }

    /// @notice Returns the caller's encrypted balance.
    /// @return The encrypted balance of the caller.
    function getMyBalance() external view onlyEmployee returns (euint32) {
        return encryptedBalance[msg.sender];
    }

    /// @notice Withdraw a specified encrypted amount from the caller's balance.
    ///         Uses FHE comparison to prevent underflow: if balance < amount, withdraws 0.
    /// @param amountEncrypted The encrypted amount to withdraw.
    /// @param inputProof The input proof for the encrypted amount.
    function withdraw(externalEuint32 amountEncrypted, bytes calldata inputProof) external onlyEmployee {
        euint32 amount = FHE.fromExternal(amountEncrypted, inputProof);

        ebool hasEnough = FHE.ge(encryptedBalance[msg.sender], amount);
        euint32 safeAmount = FHE.select(hasEnough, amount, FHE.asEuint32(0));

        encryptedBalance[msg.sender] = FHE.sub(encryptedBalance[msg.sender], safeAmount);

        FHE.allowThis(encryptedBalance[msg.sender]);
        FHE.allow(encryptedBalance[msg.sender], msg.sender);

        emit Withdrawal(msg.sender, safeAmount);
    }

    /// @notice Returns the number of employees.
    function employeeCount() external view returns (uint256) {
        return employees.length;
    }
}
