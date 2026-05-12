import { useState } from "react";
import { Contract, JsonRpcSigner, BrowserProvider, type Eip1193Provider } from "ethers";
import { encryptUint32, decryptUint32 } from "../utils/fhe";
import { CONTRACT_ADDRESS } from "../contracts/abi";

interface EmployeePanelProps {
  contract: Contract;
  signer: JsonRpcSigner;
  provider: BrowserProvider;
  eip1193Provider: Eip1193Provider;
  address: string;
}

export function EmployeePanel({ contract, signer, provider, eip1193Provider, address }: EmployeePanelProps) {
  const [balance, setBalance] = useState<number | null>(null);
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [claimLoading, setClaimLoading] = useState(false);
  const [queryLoading, setQueryLoading] = useState(false);
  const [withdrawLoading, setWithdrawLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const refreshBalance = async () => {
    try {
      const handle = await contract.getMyBalance();
      const decrypted = await decryptUint32(handle, CONTRACT_ADDRESS, signer, provider, eip1193Provider);
      setBalance(decrypted);
    } catch {
      setBalance(null);
    }
  };

  const handleClaimSalary = async () => {
    setError(null);
    setSuccess(null);
    setClaimLoading(true);

    try {
      const tx = await contract.claimSalary();
      await tx.wait();
      setSuccess("工资领取成功！");
      await refreshBalance();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "领取工资失败";
      setError(msg);
    } finally {
      setClaimLoading(false);
    }
  };

  const handleQueryBalance = async () => {
    setError(null);
    setSuccess(null);
    setQueryLoading(true);

    try {
      await refreshBalance();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "查询余额失败";
      setError(msg);
    } finally {
      setQueryLoading(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setWithdrawLoading(true);

    try {
      if (!withdrawAmount) {
        throw new Error("请输入提取金额");
      }
      const amount = parseInt(withdrawAmount, 10);
      if (isNaN(amount) || amount <= 0) {
        throw new Error("金额必须为正整数");
      }
      if (balance !== null && amount > balance) {
        throw new Error(`提取金额不能超过当前余额 ${balance}`);
      }

      const { handle, inputProof } = await encryptUint32(amount, CONTRACT_ADDRESS, signer, provider, eip1193Provider);
      const tx = await contract.withdraw(handle, inputProof);
      await tx.wait();

      setSuccess(`成功提取 ${amount}`);
      setWithdrawAmount("");
      await refreshBalance();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "提取失败";
      setError(msg);
    } finally {
      setWithdrawLoading(false);
    }
  };

  return (
    <div className="panel employee-panel">
      <h2>员工控制台</h2>
      <p className="address">当前地址: {address}</p>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <section className="card">
        <h3>领取工资</h3>
        <p>领取当前周期的加密工资（管理员需先开启工资周期）</p>
        <button
          className="btn btn-primary"
          onClick={handleClaimSalary}
          disabled={claimLoading}
        >
          {claimLoading ? "处理中..." : "领取工资"}
        </button>
      </section>

      <section className="card">
        <h3>查询余额</h3>
        <p>查询您的加密工资余额（通过 FHE 解密）</p>
        <button
          className="btn btn-primary"
          onClick={handleQueryBalance}
          disabled={queryLoading}
        >
          {queryLoading ? "查询中..." : "查询余额"}
        </button>
        {balance !== null && (
          <div className="balance-display">
            <span className="balance-label">当前余额:</span>
            <span className="balance-value">{balance}</span>
          </div>
        )}
      </section>

      <section className="card">
        <h3>提取工资</h3>
        <form onSubmit={handleWithdraw} className="form">
          <div className="form-group">
            <label htmlFor="withdraw-amount">提取金额 (明文)</label>
            <input
              id="withdraw-amount"
              type="number"
              placeholder="例如: 1000"
              value={withdrawAmount}
              onChange={(e) => setWithdrawAmount(e.target.value)}
              disabled={withdrawLoading}
            />
            {balance !== null && (
              <small className="input-hint">可提取上限: {balance}</small>
            )}
          </div>
          <button type="submit" className="btn btn-primary" disabled={withdrawLoading}>
            {withdrawLoading ? "处理中..." : "提取工资"}
          </button>
        </form>
      </section>
    </div>
  );
}
