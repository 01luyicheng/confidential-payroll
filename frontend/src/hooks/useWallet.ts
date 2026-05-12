import { useState, useEffect, useCallback } from "react";
import { BrowserProvider, Contract, JsonRpcSigner, type Eip1193Provider } from "ethers";
import { CONTRACT_ADDRESS, CONTRACT_ABI } from "../contracts/abi";

export type UserRole = "owner" | "employee" | "unknown" | null;

export interface WalletState {
  address: string | null;
  signer: JsonRpcSigner | null;
  provider: BrowserProvider | null;
  eip1193Provider: Eip1193Provider | null;
  contract: Contract | null;
  role: UserRole;
  isConnecting: boolean;
  error: string | null;
  chainId: number | null;
}

export function useWallet() {
  const [state, setState] = useState<WalletState>({
    address: null,
    signer: null,
    provider: null,
    eip1193Provider: null,
    contract: null,
    role: null,
    isConnecting: false,
    error: null,
    chainId: null,
  });

  const detectRole = useCallback(async (address: string, contract: Contract): Promise<UserRole> => {
    try {
      const owner = await contract.owner();
      console.log("[detectRole] Contract owner:", owner);
      console.log("[detectRole] Current address:", address);
      console.log("[detectRole] Match:", owner.toLowerCase() === address.toLowerCase());
      if (owner.toLowerCase() === address.toLowerCase()) {
        return "owner";
      }
      const isEmp = await contract.isEmployee(address);
      console.log("[detectRole] Is employee:", isEmp);
      if (isEmp) {
        return "employee";
      }
      return "unknown";
    } catch (err) {
      console.error("[detectRole] Error:", err);
      return "unknown";
    }
  }, []);

  const connect = useCallback(async () => {
    if (!window.ethereum) {
      setState((prev) => ({
        ...prev,
        error: "请安装 MetaMask 钱包",
      }));
      return;
    }

    setState((prev) => ({ ...prev, isConnecting: true, error: null }));

    try {
      const eip1193Provider = window.ethereum!;
      const provider = new BrowserProvider(eip1193Provider);

      // 先尝试获取已授权的账户，不弹窗
      const existingAccounts = await provider.send("eth_accounts", []);

      let accounts: string[];
      if (!existingAccounts || existingAccounts.length === 0) {
        // 没有已授权账户，才弹窗请求
        accounts = await provider.send("eth_requestAccounts", []);
      } else {
        accounts = existingAccounts as string[];
      }

      if (!accounts || accounts.length === 0) {
        throw new Error("未获取到账户地址");
      }

      const signer = await provider.getSigner();
      const address = await signer.getAddress();
      const network = await provider.getNetwork();
      const chainId = Number(network.chainId);

      console.log("[connect] Using contract address:", CONTRACT_ADDRESS);
      console.log("[connect] Current chainId:", chainId);
      const contract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);

      // 验证合约是否存在（调用一个简单 view 函数）
      try {
        const code = await provider.getCode(CONTRACT_ADDRESS);
        console.log("[connect] Contract code length:", code.length);
        if (code === "0x") {
          throw new Error("合约地址上没有部署合约");
        }
      } catch (codeErr) {
        console.error("[connect] Contract validation error:", codeErr);
      }

      const role = await detectRole(address, contract);
      console.log("[connect] Detected role:", role);

      setState({
        address,
        signer,
        provider,
        eip1193Provider,
        contract,
        role,
        isConnecting: false,
        error: null,
        chainId,
      });
    } catch (err: unknown) {
      console.error("[connect] Error:", err);
      const message = err instanceof Error ? err.message : "连接钱包失败";
      setState((prev) => ({
        ...prev,
        isConnecting: false,
        error: message,
      }));
    }
  }, [detectRole]);

  // 页面加载时自动连接已授权的钱包
  useEffect(() => {
    if (!window.ethereum) return;

    const autoConnect = async () => {
      try {
        const ethereum = window.ethereum;
        if (!ethereum) return;
        const provider = new BrowserProvider(ethereum);
        const accounts = await provider.send("eth_accounts", []);
        if (accounts && accounts.length > 0) {
          await connect();
        }
      } catch {
        // 静默失败，不打扰用户
      }
    };

    void autoConnect();
  }, [connect]);

  const disconnect = useCallback(() => {
    setState({
      address: null,
      signer: null,
      provider: null,
      eip1193Provider: null,
      contract: null,
      role: null,
      isConnecting: false,
      error: null,
      chainId: null,
    });
  }, []);

  const refreshRole = useCallback(async () => {
    if (!state.address || !state.contract) return;
    const role = await detectRole(state.address, state.contract);
    setState((prev) => ({ ...prev, role }));
  }, [state.address, state.contract, detectRole]);

  useEffect(() => {
    if (!window.ethereum) return;

    const handleAccountsChanged = (...args: unknown[]) => {
      const accounts = args[0] as string[];
      if (accounts.length === 0) {
        disconnect();
      } else {
        void connect();
      }
    };

    const handleChainChanged = () => {
      window.location.reload();
    };

    window.ethereum.on("accountsChanged", handleAccountsChanged);
    window.ethereum.on("chainChanged", handleChainChanged);

    return () => {
      if (!window.ethereum) return;
      window.ethereum.removeListener("accountsChanged", handleAccountsChanged);
      window.ethereum.removeListener("chainChanged", handleChainChanged);
    };
  }, [connect, disconnect]);

  return { ...state, connect, disconnect, refreshRole };
}

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
      on: (event: string, ...handlers: ((...args: unknown[]) => void)[]) => void;
      removeListener: (event: string, ...handlers: ((...args: unknown[]) => void)[]) => void;
    };
  }
}
