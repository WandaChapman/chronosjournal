"use client";

import { useMetaMaskEthersSigner } from "@/hooks/metamask/useMetaMaskEthersSigner";
import { clsx } from "clsx";

export function WalletConnect() {
  const {
    isConnected,
    accounts,
    chainId,
    connect,
    error,
  } = useMetaMaskEthersSigner();

  if (isConnected && accounts && accounts.length > 0) {
    const address = accounts[0];
    const shortAddress = `${address.slice(0, 6)}...${address.slice(-4)}`;
    const networkName = chainId === 31337 ? "Hardhat" : chainId === 11155111 ? "Sepolia" : `Chain ${chainId}`;

    return (
      <div className="flex items-center space-x-3">
        <div className="flex items-center space-x-2 text-sm">
          <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
          <span className="font-mono text-muted-foreground">{shortAddress}</span>
          <span className="text-xs text-muted-foreground">({networkName})</span>
        </div>
      </div>
    );
  }

  return (
    <button
      onClick={connect}
      className={clsx(
        "px-4 py-2 rounded-lg font-medium transition-colors",
        "bg-primary text-primary-foreground hover:bg-primary/90",
        "disabled:opacity-50 disabled:cursor-not-allowed"
      )}
      disabled={!!error}
    >
      {error ? "Error Connecting" : "Connect Wallet"}
    </button>
  );
}
