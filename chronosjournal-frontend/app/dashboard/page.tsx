"use client";

import { useFhevm } from "@/fhevm/useFhevm";
import { useInMemoryStorage } from "@/hooks/useInMemoryStorage";
import { useMetaMaskEthersSigner } from "@/hooks/metamask/useMetaMaskEthersSigner";
import { useChronosJournal } from "@/hooks/useChronosJournal";
import { errorNotDeployed } from "@/components/ErrorNotDeployed";
import { ChronosJournalAddresses } from "@/abi/ChronosJournalAddresses";
import { useEffect, useState, useRef } from "react";
import { ethers } from "ethers";
import Link from "next/link";

const CATEGORY_LABELS: Record<number, string> = {
  1: "Work",
  2: "Study",
  3: "Rest",
  4: "Other",
};

export default function DashboardPage() {
  const { storage: fhevmDecryptionSignatureStorage } = useInMemoryStorage();
  const {
    provider,
    chainId,
    accounts,
    isConnected,
    connect,
    ethersSigner,
    ethersReadonlyProvider,
    initialMockChains,
  } = useMetaMaskEthersSigner();

  const {
    instance: fhevmInstance,
    status: fhevmStatus,
    error: fhevmError,
  } = useFhevm({
    provider,
    chainId,
    initialMockChains,
    enabled: isConnected,
  });

  const chronosJournal = useChronosJournal({
    instance: fhevmInstance,
    chainId,
    ethersSigner,
    ethersReadonlyProvider,
    fhevmDecryptionSignatureStorage,
  });

  const chronosJournalRef = useRef(chronosJournal);
  useEffect(() => {
    chronosJournalRef.current = chronosJournal;
  }, [chronosJournal]);

  const [todayTotal, setTodayTotal] = useState<{ handle?: string; decrypted?: number }>({});
  const [todayEfficiency, setTodayEfficiency] = useState<{ handle?: string; decrypted?: number }>({});
  const [activeGoals, setActiveGoals] = useState(0);
  const [recentRecords, setRecentRecords] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Check if contract is deployed
  const isDeployed = chainId
    ? ChronosJournalAddresses[chainId.toString() as keyof typeof ChronosJournalAddresses]
        ?.address !== "0x0000000000000000000000000000000000000000"
    : false;

  useEffect(() => {
    if (!chronosJournal.isReady || !accounts?.[0] || !isDeployed || !ethersSigner) {
      return;
    }

    let cancelled = false;

    const loadDashboardData = async () => {
      try {
        setIsLoading(true);
        const journal = chronosJournalRef.current;

        // Get user records
        const recordIds = await journal.getUserRecords(accounts[0]);
        
        if (cancelled) return;

        // Get today's date range (start of day to now)
        const now = Math.floor(Date.now() / 1000);
        const todayStart = Math.floor(now / 86400) * 86400; // Start of today (UTC)
        
        const todayRecordIds = await journal.getTimeRecordsByDateRange(
          accounts[0],
          BigInt(todayStart),
          BigInt(now)
        );

        if (cancelled) return;

        // Calculate today's total time (requires transaction, so need signer)
        if (todayRecordIds.length > 0 && ethersSigner) {
          try {
            // Create a new writable array - ethers.js needs a regular array, not a readonly one
            // Convert bigint to string and back to ensure it's a proper bigint
            const writableRecordIds: bigint[] = [];
            for (const id of todayRecordIds) {
              writableRecordIds.push(BigInt(id.toString()));
            }
            const totalTimeHandle = await journal.calculateTotalTime(writableRecordIds);
            if (!cancelled) {
              // calculateTotalTime already returns a formatted string handle
              setTodayTotal({ handle: totalTimeHandle });
            }
          } catch (error) {
            console.error("Failed to calculate total time (may need user approval):", error);
            // Don't fail the whole load if calculation fails
          }
        }

        // Get active goals count
        const goalIds = await journal.getUserGoals(accounts[0]);
        if (!cancelled) {
          let activeCount = 0;
          for (const goalId of goalIds) {
            const goal = await journal.getGoal(goalId);
            if (goal.isActive && Number(goal.deadline) > now) {
              activeCount++;
            }
            if (cancelled) return;
          }
          setActiveGoals(activeCount);
        }

        // Get recent records (last 5)
        const recentRecordData: any[] = [];
        // Create a writable copy and reverse it
        const sortedRecordIds = [...recordIds].slice(-5).reverse(); // Get last 5, newest first

        for (const recordId of sortedRecordIds) {
          if (cancelled) return;
          const record = await journal.getTimeRecord(recordId);
          recentRecordData.push({
            id: recordId,
            categoryHandle: record.category,
            timestamp: BigInt(record.timestamp),
            durationHandle: record.duration,
          });
        }

        if (!cancelled) {
          setRecentRecords(recentRecordData);
        }
      } catch (error) {
        if (!cancelled) {
          console.error("Failed to load dashboard data:", error);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    loadDashboardData();

    return () => {
      cancelled = true;
    };
  }, [chronosJournal.isReady, accounts?.[0], isDeployed, ethersSigner]);

  const handleDecryptTodayTotal = async () => {
    if (!todayTotal.handle || !chronosJournal.contractAddress) return;

    try {
      setTodayTotal((prev) => ({ ...prev, decrypted: undefined }));
      const journal = chronosJournalRef.current;
      
      // Ensure handle is a valid string format (bytes32 hex string)
      let handleStr = todayTotal.handle!;
      if (!handleStr || (typeof handleStr !== 'string' && !ArrayBuffer.isView(handleStr))) {
        throw new Error("Invalid handle: must be a string or Uint8Array");
      }
      if (typeof handleStr !== 'string') {
        // Convert Uint8Array to hex string
        handleStr = ethers.hexlify(handleStr as Uint8Array);
      }
      // Ensure it starts with 0x and is valid hex
      if (!handleStr.startsWith('0x')) {
        handleStr = '0x' + handleStr;
      }
      // Validate it's a valid bytes32 hex string (64 hex chars)
      if (!/^0x[0-9a-fA-F]{64}$/.test(handleStr)) {
        throw new Error(`Invalid handle format: expected bytes32 hex string, got ${handleStr.substring(0, 20)}...`);
      }
      
      const contractAddr = journal.contractAddress;
      if (!contractAddr) {
        throw new Error('Contract address not available');
      }
      const decrypted = await journal.decryptValue(
        handleStr,
        contractAddr
      );
      setTodayTotal((prev) => ({ ...prev, decrypted }));
    } catch (error) {
      console.error("Failed to decrypt today total:", error);
    }
  };

  const formatDate = (timestamp: bigint) => {
    return new Date(Number(timestamp) * 1000).toLocaleString();
  };

  if (!isConnected) {
    return (
      <div className="text-center py-12">
        <p className="text-xl text-muted-foreground mb-4">
          Please connect your wallet to view your dashboard
        </p>
        <button
          onClick={connect}
          className="px-6 py-3 rounded-lg bg-primary text-primary-foreground font-medium hover:bg-primary/90"
        >
          Connect Wallet
        </button>
      </div>
    );
  }

  if (!isDeployed) {
    return errorNotDeployed(chainId);
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Dashboard</h1>
        <p className="text-muted-foreground mt-2">
          Overview of your time tracking and efficiency
        </p>
      </div>

      {fhevmStatus === "loading" && (
        <div className="text-center py-8 text-muted-foreground">
          Initializing FHEVM...
        </div>
      )}

      {fhevmStatus === "error" && (
        <div className="border border-red-500 bg-red-50 dark:bg-red-950 rounded-lg p-4">
          <p className="text-red-800 dark:text-red-200">
            Error initializing FHEVM: {fhevmError?.message}
          </p>
        </div>
      )}

      {fhevmStatus === "ready" && chronosJournal.isReady && (
        <>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            <DashboardCard
              title="Today's Total"
              value={
                todayTotal.decrypted !== undefined
                  ? `${todayTotal.decrypted} minutes`
                  : todayTotal.handle
                  ? "Encrypted (click to decrypt)"
                  : "0 minutes"
              }
              onDecrypt={todayTotal.handle && !todayTotal.decrypted ? handleDecryptTodayTotal : undefined}
            />
            <DashboardCard
              title="Today's Efficiency"
              value="Coming soon"
            />
            <DashboardCard
              title="Active Goals"
              value={activeGoals.toString()}
            />
          </div>

          <div className="mt-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-2xl font-semibold">Recent Records</h2>
              <Link
                href="/records"
                className="text-sm text-primary hover:underline"
              >
                View All →
              </Link>
            </div>
            {isLoading ? (
              <div className="text-center py-8 text-muted-foreground">
                Loading records...
              </div>
            ) : recentRecords.length === 0 ? (
              <div className="border rounded-lg p-8 text-center text-muted-foreground">
                <p>No records yet. Add your first time record to get started.</p>
                <Link
                  href="/records"
                  className="mt-4 inline-block px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90"
                >
                  Add Record
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {recentRecords.map((record) => (
                  <div
                    key={record.id.toString()}
                    className="border rounded-lg p-4 bg-card hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <span className="text-sm text-muted-foreground">
                          {formatDate(record.timestamp)}
                        </span>
                        <span className="text-sm text-muted-foreground">
                          {record.durationHandle ? "Encrypted" : "N/A"}
                        </span>
                      </div>
                      <Link
                        href="/records"
                        className="text-sm text-primary hover:underline"
                      >
                        View →
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function DashboardCard({
  title,
  value,
  onDecrypt,
}: {
  title: string;
  value: string;
  onDecrypt?: () => void;
}) {
  return (
    <div className="border rounded-lg p-6 bg-card">
      <h3 className="text-sm font-medium text-muted-foreground mb-2">{title}</h3>
      <div className="flex items-center justify-between">
        <p className="text-2xl font-bold">{value}</p>
        {onDecrypt && (
          <button
            onClick={onDecrypt}
            className="text-sm text-primary hover:underline"
          >
            Decrypt
          </button>
        )}
      </div>
    </div>
  );
}
