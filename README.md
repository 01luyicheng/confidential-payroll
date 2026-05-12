# Confidential Payroll — 基于 Zama FHEVM 的链上隐私工资发放系统

## 目录

1. [项目简介](#1-项目简介)
2. [FHE 技术价值说明](#2-fhe-技术价值说明)
3. [功能特性](#3-功能特性)
4. [技术栈](#4-技术栈)
5. [项目结构](#5-项目结构)
6. [安装与运行步骤](#6-安装与运行步骤)
7. [合约架构说明](#7-合约架构说明)
8. [前端使用指南](#8-前端使用指南)
9. [测试说明](#9-测试说明)
10. [部署说明](#10-部署说明)
11. [合规与隐私设计说明](#11-合规与隐私设计说明)
12. [创新性说明](#12-创新性说明)
13. [现实价值说明](#13-现实价值说明)
14. [评审标准对应说明](#14-评审标准对应说明)

---

## 1. 项目简介

**Confidential Payroll** 是一个基于 **Zama FHEVM（Fully Homomorphic Encryption Virtual Machine）**
的链上隐私工资发放系统。它利用全同态加密（FHE）技术，在以太坊兼容链上实现工资数据的端到端加密保护，使得员工的工资金额、余额和发放记录在区块链上始终保持加密状态，同时仍支持可信的计算和验证。

传统区块链的透明性虽然带来了可审计性，但也暴露了敏感的工资信息。本项目通过 FHE 技术，在保留区块链不可篡改、可验证的优势的同时，实现了工资数据的隐私保护，为 DAO、企业和自由职业者提供安全、合规的链上薪酬管理方案。

---

## 2. FHE 技术价值说明

### 区块链透明性与隐私保护的矛盾

区块链的核心特性之一是**透明性**：所有交易和状态数据对全网可见。这一特性在工资发放场景中存在明显的弊端：

- **员工薪资泄露**：任何人都可以查询链上数据，获取他人的工资金额
- **竞争情报风险**：竞争对手可以通过链上分析推断企业的薪酬结构和人力成本
- **隐私合规挑战**：GDPR 等法规要求对个人敏感数据进行保护，链上明文存储难以满足

### 全同态加密如何解决这一矛盾

**全同态加密（Fully Homomorphic Encryption, FHE）** 允许在密文上直接进行计算，而无需解密。Zama
FHEVM 将这一能力引入智能合约，使得：

| 能力         | 说明                                                                              |
| ------------ | --------------------------------------------------------------------------------- |
| **加密存储** | 工资和余额以 `euint32` 密文形式存储在链上，任何人都无法直接读取                   |
| **密文计算** | 合约可以在密文上执行加法（发放工资）和减法（提取工资），结果仍为密文              |
| **权限解密** | 通过 ACL（Access Control List）机制，只有数据所有者（员工本人）和合约可以访问密文 |
| **可验证性** | 所有计算由区块链共识验证，确保发放逻辑的正确性和不可篡改性                        |

FHE 实现了**"数据可用不可见"**：链上验证者可以确认工资计算正确执行，但无法获知具体金额。

---

## 3. 功能特性

本项目提供完整的隐私工资管理功能：

### 管理员功能

- **添加员工**：管理员可录入新员工地址并设置加密后的月工资
- **移除员工**：管理员可移除已注册的员工，清除其工资和余额数据
- **更新工资**：管理员可更新员工的加密月工资金额
- **开启工资周期**：管理员开启新的工资周期，员工随后可自行领取当期工资
- **设置发放间隔**：管理员可自定义工资周期的最小时间间隔（默认 30 天）
- **员工列表管理**：查看所有已注册员工的地址列表

### 员工功能

- **领取工资**：员工在管理员开启工资周期后，主动领取当期工资（密文加法，Pull 模式）
- **查询余额**：员工可查询自己的加密工资余额，并通过 FHE 解密查看明文
- **提取工资**：员工可提取指定金额的工资，余额自动扣减（密文减法，含 FHE 防下溢保护）

### 权限与安全

- **ACL 权限控制**：基于 Zama FHEVM 的 ACL 机制，严格限制密文数据的访问权限
- **角色隔离**：管理员和员工的权限完全分离，非员工无法查询或操作任何工资数据
- **防重入保护**：员工地址唯一性校验，防止重复添加；同一工资周期内不可重复领取
- **防下溢保护**：提取金额超过余额时，FHE 比较逻辑自动将提取额置为 0，防止余额为负

---

## 4. 技术栈

| 层级           | 技术                        | 用途                 |
| -------------- | --------------------------- | -------------------- |
| **智能合约**   | Solidity ^0.8.24 (编译器 0.8.27) | 编写 FHE 智能合约    |
| **合约框架**   | Hardhat                     | 编译、测试、部署     |
| **FHE 协议**   | Zama FHEVM                  | 全同态加密虚拟机     |
| **前端框架**   | React 19 + TypeScript       | 用户界面             |
| **构建工具**   | Vite                        | 前端构建与开发服务器 |
| **区块链交互** | Ethers.js v6                | 钱包连接与合约调用   |
| **FHE 客户端** | fhevmjs                     | 前端加密/解密操作    |
| **代码质量**   | ESLint + Prettier + Solhint | 代码规范与格式化     |

---

## 5. 项目结构

```
confidential-payroll/
├── contracts/                          # 智能合约源码
│   ├── ConfidentialPayroll.sol        # 核心隐私工资合约
│   └── FHECounter.sol                 # FHE 计数器示例合约
├── deploy/                             # Hardhat 部署脚本
│   ├── ConfidentialPayroll.ts         # 工资合约部署脚本
│   └── deploy.ts                      # 通用部署入口
├── frontend/                           # 前端应用
│   ├── src/
│   │   ├── components/
│   │   │   ├── AdminPanel.tsx         # 管理员操作面板
│   │   │   └── EmployeePanel.tsx      # 员工操作面板
│   │   ├── contracts/
│   │   │   └── abi.ts                 # 合约 ABI 与地址
│   │   ├── hooks/
│   │   │   └── useWallet.ts           # 钱包连接 Hook
│   │   ├── utils/
│   │   │   └── fhe.ts                 # FHE 加密/解密工具
│   │   ├── App.tsx                    # 应用主组件
│   │   └── main.tsx                   # 入口文件
│   ├── index.html
│   └── package.json
├── test/                               # 测试文件
│   ├── ConfidentialPayroll.ts         # 工资合约完整测试
│   ├── FHECounter.ts                  # 计数器合约测试
│   └── FHECounterSepolia.ts           # Sepolia 网络测试
├── tasks/                              # Hardhat 自定义任务
├── hardhat.config.ts                   # Hardhat 配置
├── package.json                        # 后端依赖与脚本
└── README.md                           # 项目文档
```

---

## 6. 安装与运行步骤

> **目标**：新用户可在 10 分钟内完成本地运行。

### 6.1 环境要求

- **Node.js**：>= 20
- **npm**：>= 7.0.0
- **MetaMask 浏览器插件**：用于前端交互

### 6.2 克隆仓库

```bash
git clone https://github.com/zama-ai/fhevm-hardhat-template.git confidential-payroll
cd confidential-payroll
```

### 6.3 安装依赖

#### 后端合约依赖

```bash
npm install
```

#### 前端依赖

```bash
cd frontend
npm install
cd ..
```

### 6.4 编译合约

```bash
npm run compile
```

编译成功后，合约 ABI 和 TypeChain 类型定义将生成在 `artifacts/` 和 `types/` 目录中。

### 6.5 运行测试

```bash
npm run test
```

测试将自动使用 Hardhat 内置的 FHEVM Mock 环境执行，无需连接外部网络。

### 6.6 部署合约（本地网络）

**步骤 1：启动本地 Hardhat 节点**

```bash
npx hardhat node
```

节点将启动在 `http://127.0.0.1:8545`，并预置 10 个带有测试 ETH 的账户。

**步骤 2：在另一个终端执行部署**

```bash
npx hardhat deploy --network localhost
```

部署成功后，控制台将输出合约地址。请将该地址更新到 `frontend/src/contracts/abi.ts` 中的 `CONTRACT_ADDRESS`。

### 6.7 启动前端

```bash
cd frontend
npm run dev
```

前端开发服务器将启动在 `http://localhost:5173`。打开浏览器，连接 MetaMask 即可使用。

> **MetaMask 本地网络配置**：
>
> - 网络名称：`Hardhat Local`
> - RPC URL：`http://127.0.0.1:8545`
> - 链 ID：`31337`
> - 货币符号：`ETH`

---

## 7. 合约架构说明

### 7.1 核心合约：ConfidentialPayroll.sol

合约地址：[contracts/ConfidentialPayroll.sol](contracts/ConfidentialPayroll.sol)

#### 状态变量

| 变量                  | 类型                          | 说明                                       |
| --------------------- | ----------------------------- | ------------------------------------------ |
| `owner`               | `address`                     | 合约管理员地址                             |
| `isEmployee`          | `mapping(address => bool)`    | 记录地址是否为注册员工                     |
| `encryptedSalary`     | `mapping(address => euint32)` | 员工的加密月工资                           |
| `encryptedBalance`    | `mapping(address => euint32)` | 员工的加密余额                             |
| `lastClaimedPeriod`   | `mapping(address => uint256)` | 员工上次领取工资的周期编号                 |
| `employees`           | `address[]`                   | 员工地址数组，用于遍历                     |
| `currentPeriod`       | `uint256`                     | 当前工资周期编号                           |
| `lastPayrollTimestamp`| `uint256`                     | 上次开启工资周期的时间戳                   |
| `payrollInterval`     | `uint256`                     | 工资周期的最小时间间隔（默认 30 天）       |

#### 核心函数

```solidity
// 添加员工（仅管理员）
function addEmployee(address employee, externalEuint32 salaryEncrypted, bytes calldata inputProof) external onlyOwner;

// 移除员工（仅管理员）
function removeEmployee(address employee) external onlyOwner;

// 更新员工工资（仅管理员）
function updateSalary(address employee, externalEuint32 newSalaryEncrypted, bytes calldata inputProof) external onlyOwner;

// 开启新的工资周期（仅管理员）
function startPayrollPeriod() external onlyOwner;

// 设置工资周期间隔（仅管理员）
function setPayrollInterval(uint256 interval) external onlyOwner;

// 员工领取当期工资（仅员工，Pull 模式）
function claimSalary() external onlyEmployee;

// 查询自己的加密余额（仅员工）
function getMyBalance() external view onlyEmployee returns (euint32);

// 提取工资（仅员工，含 FHE 防下溢保护）
function withdraw(externalEuint32 amountEncrypted, bytes calldata inputProof) external onlyEmployee;

// 查询员工数量
function employeeCount() external view returns (uint256);
```

#### 事件

```solidity
event PayrollIntervalUpdated(uint256 newInterval);
event EmployeeAdded(address indexed employee);
event EmployeeRemoved(address indexed employee);
event SalaryUpdated(address indexed employee);
event PayrollPeriodStarted(uint256 indexed period);
event SalaryClaimed(address indexed employee, uint256 indexed period);
event Withdrawal(address indexed employee);
```

#### 自定义错误

```solidity
error OnlyOwner();
error EmployeeAlreadyExists();
error NotEmployee();
error InvalidAddress();
error AlreadyClaimed();
error NoEmployees();
error PayrollTooSoon();
```

### 7.2 ACL 权限设计

Zama FHEVM 的 ACL（Access Control List）机制是隐私保护的核心。本合约在每个涉及密文状态变更的操作后，显式设置访问权限：

**添加员工时的 ACL 设置**：

```solidity
// 允许合约自身访问该员工的 salary 密文
FHE.allowThis(encryptedSalary[employee]);
// 允许员工本人访问自己的 salary 密文
FHE.allow(encryptedSalary[employee], employee);

// 同上，设置 balance 密文的访问权限
FHE.allowThis(encryptedBalance[employee]);
FHE.allow(encryptedBalance[employee], employee);
```

**员工领取工资后的 ACL 重设**：

```solidity
encryptedBalance[msg.sender] = FHE.add(encryptedBalance[msg.sender], encryptedSalary[msg.sender]);

// 加法操作生成新的密文句柄，必须重新授权
FHE.allowThis(encryptedBalance[msg.sender]);
FHE.allow(encryptedBalance[msg.sender], msg.sender);
```

**员工提取工资后的 ACL 重设**：

```solidity
encryptedBalance[msg.sender] = FHE.sub(encryptedBalance[msg.sender], safeAmount);

// 减法操作生成新的密文句柄，必须重新授权
FHE.allowThis(encryptedBalance[msg.sender]);
FHE.allow(encryptedBalance[msg.sender], msg.sender);
```

**ACL 安全保证**：

- 任何第三方地址（包括其他员工）无法解密他人的工资或余额
- 合约本身可以执行密文计算，但无法泄露明文
- 员工只能通过 `getMyBalance()` 获取自己的加密余额句柄

---

## 8. 前端使用指南

### 8.1 管理员操作

1. **连接钱包**：使用部署合约的地址连接 MetaMask，系统自动识别为管理员角色
2. **添加员工**：
   - 在"添加员工"表单中输入员工钱包地址
   - 输入月工资金额（明文，前端自动加密后上链）
   - 点击"添加员工"按钮，等待交易确认
3. **开启工资周期**：
   - 点击"开启工资周期"按钮，合约将递增周期编号并记录时间戳
   - 开启后，员工即可自行领取当期工资
4. **移除员工**：
   - 在员工列表中点击对应员工旁的"移除"按钮
   - 合约将清除该员工的工资和余额数据
5. **查看员工列表**：页面实时显示所有已注册员工的地址

### 8.2 员工操作

1. **连接钱包**：使用被管理员添加过的地址连接 MetaMask，系统自动识别为员工角色
2. **领取工资**：
   - 管理员开启工资周期后，点击"领取工资"按钮
   - 合约在密文上执行加法，将月工资累加到余额（Pull 模式）
   - 每个周期只能领取一次，重复领取将报 `AlreadyClaimed` 错误
3. **查询余额**：
   - 点击"查询余额"按钮
   - 前端通过 FHE 解密流程获取明文余额并显示
4. **提取工资**：
   - 在"提取工资"表单中输入提取金额
   - 点击"提取工资"按钮，前端自动加密金额后调用合约
   - 合约在密文上执行减法，更新余额
   - 若提取金额超过余额，FHE 比较逻辑自动将提取额置为 0，余额不变

### 8.3 访客模式

未注册地址连接后显示访客模式，提示联系管理员添加。

---

## 9. 测试说明

### 9.1 运行测试

```bash
# 运行全部测试
npm run test

# 运行覆盖率报告
npm run coverage
```

### 9.2 测试覆盖范围

测试文件：[test/ConfidentialPayroll.ts](test/ConfidentialPayroll.ts)

| 测试模块              | 测试用例                     | 说明                                           |
| --------------------- | ---------------------------- | ---------------------------------------------- |
| **addEmployee**       | owner 成功添加员工           | 验证员工状态、加密工资存储正确                 |
|                       | 非 owner 添加失败            | 验证 `OnlyOwner` 错误                          |
|                       | 重复添加失败                 | 验证 `EmployeeAlreadyExists` 错误              |
|                       | 零地址添加失败               | 验证 `InvalidAddress` 错误                     |
| **removeEmployee**    | owner 成功移除员工           | 验证员工状态被清除                             |
|                       | 非 owner 移除失败            | 验证 `OnlyOwner` 错误                          |
|                       | 移除非员工失败               | 验证 `NotEmployee` 错误                        |
| **updateSalary**      | owner 成功更新工资           | 验证加密工资更新正确                           |
|                       | 非 owner 更新失败            | 验证 `OnlyOwner` 错误                          |
|                       | 更新非员工工资失败           | 验证 `NotEmployee` 错误                        |
| **startPayrollPeriod**| owner 成功开启周期           | 验证 currentPeriod 递增                        |
|                       | 非 owner 开启失败            | 验证 `OnlyOwner` 错误                          |
|                       | 无员工时开启失败             | 验证 `NoEmployees` 错误                        |
| **claimSalary**       | 员工成功领取工资             | 验证密文加法、余额正确增加                     |
|                       | 同一周期重复领取失败         | 验证 `AlreadyClaimed` 错误                     |
|                       | 下一周期可再次领取           | 验证跨周期累加正确                             |
|                       | 非员工领取失败               | 验证 `NotEmployee` 错误                        |
|                       | 多员工领取工资               | 验证各员工余额独立正确                         |
| **getMyBalance**      | 员工查询自己余额             | 验证返回正确的加密余额句柄                     |
|                       | 非员工查询失败               | 验证 `NotEmployee` 错误                        |
| **withdraw**          | 员工部分提取                 | 验证密文减法、余额正确扣减                     |
|                       | 提取超过余额（FHE 安全选择） | 验证余额不变，提取额被置为 0                   |
|                       | 非员工提取失败               | 验证 `NotEmployee` 错误                        |
| **ACL isolation**     | 第三方无法解密               | 验证 Bob 无法解密 Alice 的工资和余额           |

所有测试均在 Hardhat FHEVM Mock 环境中运行，无需连接真实网络即可验证 FHE 逻辑的正确性。

---

## 10. 部署说明

### 10.1 本地部署

```bash
# 启动节点
npx hardhat node

# 部署合约
npx hardhat deploy --network localhost
```

### 10.2 Sepolia 测试网部署

**步骤 1：配置环境变量**

```bash
npx hardhat vars set MNEMONIC        # 部署钱包的助记词
npx hardhat vars set INFURA_API_KEY  # Infura API Key
npx hardhat vars set ETHERSCAN_API_KEY  # 可选，用于合约验证
```

**步骤 2：执行部署**

```bash
npx hardhat deploy --network sepolia
```

**步骤 3：验证合约（可选）**

```bash
npx hardhat verify --network sepolia <CONTRACT_ADDRESS>
```

### 10.3 部署脚本

部署脚本位于 [deploy/ConfidentialPayroll.ts](deploy/ConfidentialPayroll.ts)，使用 `hardhat-deploy` 插件管理部署状态。

---

## 11. 合规与隐私设计说明

### 11.1 ACL 权限控制

本项目严格遵循 Zama FHEVM 的 ACL 安全模型：

- **最小权限原则**：每个密文仅授权给合约本身和数据所有者
- **动态授权**：每次密文计算后重新授权，防止权限丢失
- **显式拒绝**：默认情况下，任何未授权地址无法访问密文

### 11.2 数据最小化

- 合约仅存储工资发放所必需的数据：员工地址、加密工资、加密余额
- 不收集任何个人身份信息（PII），如姓名、身份证号等
- 所有敏感数值均以密文形式存储，链上无暴露风险

### 11.3 GDPR 理念

虽然区块链的不可篡改性与 GDPR 的"被遗忘权"存在张力，但 FHE 技术提供了有效的缓解方案：

- **数据保护设计（Privacy by Design）**：从架构层面将敏感数据加密，降低数据泄露风险
- **处理合法性**：工资处理基于合同履行（雇佣关系），符合 GDPR 第 6 条合法性基础
- **数据主体权利**：员工可通过前端自主查询（访问权）和提取（可携带性）自己的工资数据
- **安全处理**：加密存储和 ACL 控制满足 GDPR 第 32 条的安全处理要求

---

## 12. 创新性说明

将 FHE 应用于链上工资发放具有以下创新点：

### 12.1 场景创新

- **首个面向 HR 薪酬场景的 FHE dApp**：不同于常见的隐私投票或隐私交易，本项目聚焦企业级薪酬管理这一高隐私需求场景
- **端到端加密工作流**：从工资录入、周期开启、员工领取到提取工资，全链路数据保持加密状态

### 12.2 技术创新

- **ACL 精细化权限管理**：在 FHE 合约中完整实现 ACL 授权、计算、再授权的安全闭环
- **Pull 模式工资发放**：采用"管理员开启周期 + 员工主动领取"的 Pull 模式，避免管理员一次性为所有员工发放的 Gas 风险，同时确保每个员工独立确认领取
- **前后端 FHE 协同**：前端使用 `fhevmjs` 进行加密输入，合约使用 FHEVM 进行密文计算，形成完整的 FHE 应用架构
- **Re-encrypt 解密流程**：员工查询余额时，通过 EIP-712 签名和重加密机制安全获取明文

### 12.3 产品形态创新

- **双角色界面**：同一 dApp 根据连接地址自动切换管理员/员工视图
- **零知识工资条**：员工可以证明自己有余额，但无需向第三方透露具体金额

---

## 13. 现实价值说明

### 13.1 DAO 隐私工资

去中心化自治组织（DAO）通常需要向贡献者发放报酬，但链上透明性导致所有成员的工资公开可见。Confidential
Payroll 让 DAO 可以在保持财务可审计的同时，保护每位贡献者的隐私。

### 13.2 企业链上薪酬

随着企业探索区块链用于跨境支付和自动化薪酬，工资隐私成为关键障碍。本系统为企业提供合规的链上薪酬方案，满足：

- 员工隐私保护
- 财务审计需求
- 跨境合规要求

### 13.3 自由职业者结算

自由职业平台可以使用本系统实现：

- 项目完成后自动结算
- 不同项目的报酬彼此隔离
- 自由职业者的收入隐私得到保护

### 13.4 未来扩展

- **多币种支持**：扩展为支持多种加密资产的隐私薪酬
- **税务报告**：在保护隐私的前提下生成合规的税务报告
- **绩效奖金**：基于加密绩效评分的自动化奖金发放

---

## 14. 评审标准对应说明

本项目的各项设计逐条对应 Zama Bounty 的 6 项评审标准：

### 14.1 创新性（Innovation）

- **评分要点**：项目的独特性和创意水平
- **对应说明**：本项目是首批将 FHE 技术应用于链上工资发放场景的项目之一，填补了隐私薪酬管理领域的空白。通过 ACL 精细化权限管理和前后端 FHE 协同，实现了端到端的加密薪酬工作流。

### 14.2 合规意识（Compliance Awareness）

- **评分要点**：对隐私法规和合规要求的理解和体现
- **对应说明**：合约设计遵循数据最小化原则，不收集 PII；ACL 机制实现严格的访问控制；文档中详细阐述了 GDPR 合规理念，包括合法性基础、数据主体权利和安全处理要求。

### 14.3 现实价值（Real-world Value）

- **评分要点**：项目解决实际问题的能力和商业潜力
- **对应说明**：针对 DAO、企业和自由职业者三大场景提供隐私薪酬解决方案，具有明确的商业应用价值。解决了区块链透明性与薪酬隐私之间的核心矛盾。

### 14.4 技术实现（Technical Implementation）

- **评分要点**：代码质量、技术选型和架构设计
- **对应说明**：采用 Solidity + Hardhat + FHEVM + React + Vite +
  Ethers.js 的成熟技术栈；合约通过 20+ 项完整测试覆盖所有核心功能；ACL 权限管理在每个密文操作后正确执行；代码通过 ESLint、Prettier 和 Solhint 规范检查。

### 14.5 产品成熟度（Product Maturity）

- **评分要点**：项目的完整度、稳定性和可用性
- **对应说明**：项目包含完整的智能合约、部署脚本、前端应用和测试套件；前端具备自动角色识别、错误处理和加载状态；提供详细的 README 文档，新用户可在 10 分钟内完成本地运行；支持本地网络和 Sepolia 测试网部署。

### 14.6 易用性（Usability）

- **评分要点**：用户体验和界面友好程度
- **对应说明**：前端采用 React +
  Vite 构建，响应式设计；自动识别用户角色并展示对应操作面板；管理员可通过表单添加员工、开启工资周期和移除员工；员工可领取工资、查询余额和提取工资；所有操作都有明确的加载和成功/错误反馈。

---

## 许可证

本项目基于 BSD-3-Clause-Clear 许可证开源。详见 [LICENSE](LICENSE) 文件。

## 支持与社区

- **Zama 文档**：[https://docs.zama.ai/fhevm](https://docs.zama.ai/fhevm)
- **Zama Discord**：[https://discord.gg/zama](https://discord.gg/zama)
- **GitHub Issues**：如有问题或建议，欢迎提交 Issue

---

**Built with ❤️ and FHE by the Confidential Payroll team**
