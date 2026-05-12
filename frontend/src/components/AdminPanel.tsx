import { useState, useCallback, useEffect } from "react";
import { Contract, JsonRpcSigner, BrowserProvider, type Eip1193Provider, isAddress } from "ethers";
import { encryptUint32 } from "../utils/fhe";
import { CONTRACT_ADDRESS } from "../contracts/abi";

interface AdminPanelProps {
  contract: Contract;
  signer: JsonRpcSigner;
  provider: BrowserProvider;
  eip1193Provider: Eip1193Provider;
  address: string;
  refreshRole: () => Promise<void>;
}

interface EmployeeInfo {
  address: string;
  index: number;
}

export function AdminPanel({ contract, signer, provider, eip1193Provider, address, refreshRole }: AdminPanelProps) {
  const [newEmployeeAddr, setNewEmployeeAddr] = useState("");
  const [newEmployeeSalary, setNewEmployeeSalary] = useState("");
  const [employees, setEmployees] = useState<EmployeeInfo[]>([]);
  const [listLoading, setListLoading] = useState(false);
  const [addLoading, setAddLoading] = useState(false);
  const [removeLoading, setRemoveLoading] = useState<string | null>(null);
  const [periodLoading, setPeriodLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const fetchEmployees = useCallback(async () => {
    try {
      setListLoading(true);
      const count: bigint = await contract.employeeCount();
      const list: EmployeeInfo[] = [];
      for (let i = 0; i < Number(count); i++) {
        const empAddr = await contract.employees(i);
        if (empAddr === "0x0000000000000000000000000000000000000000") {
          continue;
        }
        list.push({ address: empAddr, index: i });
      }
      setEmployees(list);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "获取员工列表失败";
      setError(msg);
    } finally {
      setListLoading(false);
    }
  }, [contract]);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setAddLoading(true);

    try {
      if (!newEmployeeAddr || !newEmployeeSalary) {
        throw new Error("请填写完整信息");
      }
      if (!isAddress(newEmployeeAddr)) {
        throw new Error("请输入有效的以太坊地址");
      }
      const salary = parseInt(newEmployeeSalary, 10);
      if (isNaN(salary) || salary <= 0) {
        throw new Error("工资必须为正整数");
      }

      const { handle, inputProof } = await encryptUint32(salary, CONTRACT_ADDRESS, signer, provider, eip1193Provider);
      const tx = await contract.addEmployee(newEmployeeAddr, handle, inputProof);
      await tx.wait();

      setSuccess(`成功添加员工: ${newEmployeeAddr}`);
      setNewEmployeeAddr("");
      setNewEmployeeSalary("");
      await fetchEmployees();
      await refreshRole();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "添加员工失败";
      setError(msg);
    } finally {
      setAddLoading(false);
    }
  };

  const handleStartPayrollPeriod = async () => {
    setError(null);
    setSuccess(null);
    setPeriodLoading(true);

    try {
      const tx = await contract.startPayrollPeriod();
      await tx.wait();
      setSuccess("新工资周期已开启！员工现在可以领取工资。");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "开启工资周期失败";
      setError(msg);
    } finally {
      setPeriodLoading(false);
    }
  };

  const handleRemoveEmployee = async (empAddress: string) => {
    const confirmed = window.confirm(`确定要移除员工 ${empAddress} 吗？此操作不可撤销。`);
    if (!confirmed) return;

    setError(null);
    setSuccess(null);
    setRemoveLoading(empAddress);

    try {
      const tx = await contract.removeEmployee(empAddress);
      await tx.wait();
      setSuccess(`已移除员工: ${empAddress}`);
      await fetchEmployees();
      await refreshRole();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "移除员工失败";
      setError(msg);
    } finally {
      setRemoveLoading(null);
    }
  };

  return (
    <div className="panel admin-panel">
      <h2>管理员控制台</h2>
      <p className="address">当前地址: {address}</p>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <section className="card">
        <h3>添加员工</h3>
        <form onSubmit={handleAddEmployee} className="form">
          <div className="form-group">
            <label htmlFor="emp-addr">员工地址</label>
            <input
              id="emp-addr"
              type="text"
              placeholder="0x..."
              value={newEmployeeAddr}
              onChange={(e) => setNewEmployeeAddr(e.target.value)}
              disabled={addLoading}
            />
          </div>
          <div className="form-group">
            <label htmlFor="emp-salary">月工资 (明文)</label>
            <input
              id="emp-salary"
              type="number"
              placeholder="例如: 5000"
              value={newEmployeeSalary}
              onChange={(e) => setNewEmployeeSalary(e.target.value)}
              disabled={addLoading}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={addLoading}>
            {addLoading ? "处理中..." : "添加员工"}
          </button>
        </form>
      </section>

      <section className="card">
        <h3>开启工资周期</h3>
        <p>点击按钮开启新的工资周期，员工即可领取当期工资</p>
        <button
          className="btn btn-primary"
          onClick={handleStartPayrollPeriod}
          disabled={periodLoading}
        >
          {periodLoading ? "处理中..." : "开启工资周期"}
        </button>
      </section>

      <section className="card">
        <h3>员工列表</h3>
        {listLoading && employees.length === 0 ? (
          <p className="empty">加载中...</p>
        ) : employees.length === 0 ? (
          <p className="empty">暂无员工</p>
        ) : (
          <ul className="employee-list">
            {employees.map((emp) => (
              <li key={emp.address} className="employee-item">
                <span className="employee-index">#{emp.index + 1}</span>
                <span className="employee-address">{emp.address}</span>
                <button
                  className="btn btn-small btn-danger"
                  onClick={() => handleRemoveEmployee(emp.address)}
                  disabled={removeLoading !== null}
                >
                  {removeLoading === emp.address ? "移除中..." : "移除"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
