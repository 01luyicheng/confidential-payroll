import { useWallet } from "./hooks/useWallet";
import { AdminPanel } from "./components/AdminPanel";
import { EmployeePanel } from "./components/EmployeePanel";
import "./App.css";

function App() {
  const {
    address,
    signer,
    provider,
    eip1193Provider,
    contract,
    role,
    isConnecting,
    error,
    connect,
    disconnect,
    refreshRole,
  } = useWallet();

  return (
    <div className="app">
      <header className="header">
        <div className="header-content">
          <h1>Confidential Payroll</h1>
          <p className="subtitle">基于全同态加密的隐私工资系统</p>
        </div>
        <div className="wallet-section">
          {address ? (
            <div className="wallet-info">
              <span className="role-badge" data-role={role || "unknown"}>
                {role === "owner"
                  ? "管理员"
                  : role === "employee"
                  ? "员工"
                  : "访客"}
              </span>
              <span className="address-short">
                {address.slice(0, 6)}...{address.slice(-4)}
              </span>
              <button className="btn btn-outline" onClick={disconnect}>
                断开连接
              </button>
            </div>
          ) : (
            <button
              className="btn btn-primary"
              onClick={connect}
              disabled={isConnecting}
            >
              {isConnecting ? "连接中..." : "连接钱包"}
            </button>
          )}
        </div>
      </header>

      <main className="main">
        {!address ? (
          <div className="connect-prompt">
            <div className="connect-card">
              <h2>欢迎访问隐私工资系统</h2>
              <p>请连接 MetaMask 钱包以继续使用</p>
              {error && <div className="alert alert-error">{error}</div>}
              <button
                className="btn btn-primary btn-large"
                onClick={connect}
                disabled={isConnecting}
              >
                {isConnecting ? "连接中..." : "连接 MetaMask"}
              </button>
            </div>
          </div>
        ) : (
          <>
            {role === "owner" && contract && signer && provider && eip1193Provider && (
              <AdminPanel
                contract={contract}
                signer={signer}
                provider={provider}
                eip1193Provider={eip1193Provider}
                address={address}
                refreshRole={refreshRole}
              />
            )}
            {role === "employee" && contract && signer && provider && eip1193Provider && (
              <EmployeePanel
                contract={contract}
                signer={signer}
                provider={provider}
                eip1193Provider={eip1193Provider}
                address={address}
              />
            )}
            {role === "unknown" && (
              <div className="panel unknown-panel">
                <h2>访客模式</h2>
                <p>
                  当前地址不是管理员也不是注册员工。请联系管理员添加您的地址到员工列表。
                </p>
                <p className="address">当前地址: {address}</p>
              </div>
            )}
          </>
        )}
      </main>

      <footer className="footer">
        <p>Confidential Payroll dApp · Powered by Zama FHEVM</p>
      </footer>
    </div>
  );
}

export default App;
