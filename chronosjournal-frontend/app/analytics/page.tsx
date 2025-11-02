"use client";

import { useFhevm } from "@/fhevm/useFhevm";
import { useInMemoryStorage } from "@/hooks/useInMemoryStorage";
import { useMetaMaskEthersSigner } from "@/hooks/metamask/useMetaMaskEthersSigner";
import { useChronosJournal } from "@/hooks/useChronosJournal";
import { errorNotDeployed } from "@/components/ErrorNotDeployed";
import { ChronosJournalAddresses } from "@/abi/ChronosJournalAddresses";
import { useEffect, useState, useCallback, useRef } from "react";

const CATEGORY_LABELS: Record<number, string> = {
  1: "Work",
  2: "Study",
  3: "Rest",
  4: "Other",
};

const CATEGORY_COLORS: Record<number, string> = {
  1: "#3b82f6", // blue
  2: "#10b981", // green
  3: "#f59e0b", // orange
  4: "#8b5cf6", // purple
};

type CategoryStats = {
  category: number;
  timeHandle?: string;
  timeDecrypted?: number;
  percentage?: number;
  isDecrypting?: boolean;
};

type AnalyticsData = {
  totalTimeHandle?: string;
  totalTimeDecrypted?: number;
  categoryStats: CategoryStats[];
  efficiencyHandle?: string;
  efficiencyDecrypted?: number;
  isDecryptingTotal?: boolean;
  isDecryptingEfficiency?: boolean;
  isLoading?: boolean;
};

export default function AnalyticsPage() {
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

  const [dateRange, setDateRange] = useState<"today" | "week" | "month" | "custom">("week");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [analytics, setAnalytics] = useState<AnalyticsData>({
    categoryStats: [],
  });

  // Check if contract is deployed
  const isDeployed = chainId
    ? ChronosJournalAddresses[chainId.toString() as keyof typeof ChronosJournalAddresses]
        ?.address !== "0x0000000000000000000000000000"
    : false;

  const getDateRange = useCallback((): { start: bigint; end: bigint } => {
    const now = Math.floor(Date.now() / 1000);
    let start: number;

    switch (dateRange) {
      case "today":
        start = Math.floor(now / 86400) * 86400; // Start of today
        break;
      case "week":
        start = now - 7 * 24 * 60 * 60; // 7 days ago
        break;
      case "month":
        start = now - 30 * 24 * 60 * 60; // 30 days ago
        break;
      case "custom":
        if (customStartDate && customEndDate) {
          start = Math.floor(new Date(customStartDate).getTime() / 1000);
          const end = Math.floor(new Date(customEndDate).getTime() / 1000);
          return { start: BigInt(start), end: BigInt(end) };
        }
        start = now - 7 * 24 * 60 * 60; // Default to week
        break;
      default:
        start = now - 7 * 24 * 60 * 60;
    }

    return { start: BigInt(start), end: BigInt(now) };
  }, [dateRange, customStartDate, customEndDate]);

  const loadAnalytics = useCallback(async () => {
    const journal = chronosJournalRef.current;
    if (!journal.isReady || !accounts?.[0] || !journal.contractAddress || !ethersSigner) {
      return;
    }

    try {
      setAnalytics((prev) => ({ ...prev, isLoading: true }));

      const { start, end } = getDateRange();
      const recordIds = await journal.getTimeRecordsByDateRange(accounts[0], start, end);

      if (recordIds.length === 0) {
        setAnalytics({
          categoryStats: [],
          isLoading: false,
        });
        return;
      }

      // Create writable arrays
      const writableRecordIds: bigint[] = [];
      for (const id of recordIds) {
        writableRecordIds.push(BigInt(id.toString()));
      }

      // Batch calculate all metrics in ONE transaction (only 1 signature needed!)
      console.log("[Analytics] Starting batch calculation (1 signature for all 6 operations)...");
      
      const batchResult = await journal.getAnalyticsBatch(writableRecordIds);
      
      const totalTimeHandle = batchResult.totalHandle;
      const categoryHandles = batchResult.categoryHandles || [];
      let efficiencyHandle = batchResult.efficiencyHandle;

      console.log("[Analytics] Batch calculation completed");

      // Build category stats from batch result
      const categoryStats: CategoryStats[] = [
        { category: 1, timeHandle: categoryHandles[0] },
        { category: 2, timeHandle: categoryHandles[1] },
        { category: 3, timeHandle: categoryHandles[2] },
        { category: 4, timeHandle: categoryHandles[3] },
      ];

      // Validate efficiency handle
      if (efficiencyHandle && typeof efficiencyHandle === 'string') {
        const validHandle = efficiencyHandle.startsWith('0x') ? efficiencyHandle : '0x' + efficiencyHandle;
        if (validHandle.length === 66 && /^0x[0-9a-fA-F]{64}$/.test(validHandle)) {
          efficiencyHandle = validHandle;
        } else {
          efficiencyHandle = undefined;
        }
      } else {
        efficiencyHandle = undefined;
      }

      // Auto-decrypt all data with a single signature (forceNewSignature = true for first call)
      try {
        // Decrypt total time
        let totalTimeDecrypted: number | undefined;
        if (totalTimeHandle) {
          try {
            totalTimeDecrypted = await journal.decryptValue(totalTimeHandle, journal.contractAddress, true);
          } catch (error) {
            console.warn("Failed to auto-decrypt total time:", error);
          }
        }

        // Decrypt category times (reuse same signature, forceNewSignature = false)
        const decryptedCategoryStats = await Promise.all(
          categoryStats.map(async (stat) => {
            if (stat.timeHandle && journal.contractAddress) {
              try {
                const decrypted = await journal.decryptValue(stat.timeHandle, journal.contractAddress, false);
                let percentage: number | undefined;
                if (totalTimeDecrypted && totalTimeDecrypted > 0) {
                  percentage = (decrypted / totalTimeDecrypted) * 100;
                }
                return { ...stat, timeDecrypted: decrypted, percentage };
              } catch (error) {
                console.warn(`Failed to auto-decrypt category ${stat.category}:`, error);
                return stat;
              }
            }
            return stat;
          })
        );

        // Decrypt efficiency score (reuse same signature, forceNewSignature = false)
        let efficiencyDecrypted: number | undefined;
        if (efficiencyHandle && totalTimeDecrypted) {
          try {
            const efficiencyNumerator = await journal.decryptValue(efficiencyHandle, journal.contractAddress, false);
            // efficiency = (workTime * 60 + studyTime * 40) / (totalTime * 100)
            // Then multiply by 100 to get percentage
            const efficiency = totalTimeDecrypted > 0 ? efficiencyNumerator / (totalTimeDecrypted * 100) : 0;
            efficiencyDecrypted = Math.min(100, Math.max(0, efficiency * 100)); // Scale to 0-100%
          } catch (error) {
            console.warn("Failed to auto-decrypt efficiency score:", error);
          }
        }

        setAnalytics({
          totalTimeHandle,
          totalTimeDecrypted,
          categoryStats: decryptedCategoryStats,
          efficiencyHandle,
          efficiencyDecrypted,
          isLoading: false,
        });
      } catch (error) {
        console.error("Failed to auto-decrypt analytics data:", error);
        setAnalytics({
          totalTimeHandle,
          categoryStats,
          efficiencyHandle,
          isLoading: false,
        });
      }
    } catch (error) {
      console.error("Failed to load analytics:", error);
      setAnalytics((prev) => ({ ...prev, isLoading: false }));
    }
  }, [accounts, ethersSigner, getDateRange]);

  useEffect(() => {
    if (!chronosJournal.isReady || !accounts?.[0] || !chronosJournal.contractAddress) {
      return;
    }

    loadAnalytics();
  }, [chronosJournal.isReady, chronosJournal.contractAddress, accounts?.[0], loadAnalytics, dateRange, customStartDate, customEndDate]);

  const handleDecryptTotal = async () => {
    if (!chronosJournal.isReady || !chronosJournal.contractAddress || !analytics.totalTimeHandle) {
      return;
    }

    // Validate handle format
    let handleToDecrypt = analytics.totalTimeHandle;
    if (typeof handleToDecrypt !== 'string') {
      console.error('Invalid total time handle type:', typeof handleToDecrypt, handleToDecrypt);
      return;
    }

    // Ensure handle is a valid bytes32 hex string
    if (!handleToDecrypt.startsWith('0x')) {
      handleToDecrypt = '0x' + handleToDecrypt;
    }

    if (handleToDecrypt.length !== 66 || !/^0x[0-9a-fA-F]{64}$/.test(handleToDecrypt)) {
      console.error('Invalid total time handle format:', handleToDecrypt);
      return;
    }

    try {
      setAnalytics((prev) => ({ ...prev, isDecryptingTotal: true }));
      const journal = chronosJournalRef.current;
      const contractAddr = journal.contractAddress;
      if (!contractAddr) {
        throw new Error('Contract address not available');
      }
      const decrypted = await journal.decryptValue(handleToDecrypt, contractAddr, false);
      setAnalytics((prev) => ({
        ...prev,
        totalTimeDecrypted: decrypted,
        isDecryptingTotal: false,
      }));
    } catch (error) {
      console.error("Failed to decrypt total time:", error);
      setAnalytics((prev) => ({ ...prev, isDecryptingTotal: false }));
    }
  };

  const handleDecryptCategory = async (category: number) => {
    if (!chronosJournal.isReady || !chronosJournal.contractAddress) {
      return;
    }

    const categoryStat = analytics.categoryStats.find((s) => s.category === category);
    if (!categoryStat || !categoryStat.timeHandle) {
      return;
    }

    // Validate handle format
    let handleToDecrypt = categoryStat.timeHandle;
    if (typeof handleToDecrypt !== 'string') {
      console.error(`Invalid category ${category} handle type:`, typeof handleToDecrypt, handleToDecrypt);
      return;
    }

    // Ensure handle is a valid bytes32 hex string
    if (!handleToDecrypt.startsWith('0x')) {
      handleToDecrypt = '0x' + handleToDecrypt;
    }

    if (handleToDecrypt.length !== 66 || !/^0x[0-9a-fA-F]{64}$/.test(handleToDecrypt)) {
      console.error(`Invalid category ${category} handle format:`, handleToDecrypt);
      return;
    }

    try {
      setAnalytics((prev) => ({
        ...prev,
        categoryStats: prev.categoryStats.map((s) =>
          s.category === category ? { ...s, isDecrypting: true } : s
        ),
      }));

      const journal = chronosJournalRef.current;
      const contractAddr = journal.contractAddress;
      if (!contractAddr) {
        throw new Error('Contract address not available');
      }
      const decrypted = await journal.decryptValue(handleToDecrypt, contractAddr, false);

      // Calculate percentage if total is decrypted
      let percentage: number | undefined;
      if (analytics.totalTimeDecrypted && analytics.totalTimeDecrypted > 0) {
        percentage = (decrypted / analytics.totalTimeDecrypted) * 100;
      }

      setAnalytics((prev) => ({
        ...prev,
        categoryStats: prev.categoryStats.map((s) =>
          s.category === category
            ? { ...s, timeDecrypted: decrypted, percentage, isDecrypting: false }
            : s
        ),
      }));
    } catch (error) {
      console.error(`Failed to decrypt category ${category} time:`, error);
      setAnalytics((prev) => ({
        ...prev,
        categoryStats: prev.categoryStats.map((s) =>
          s.category === category ? { ...s, isDecrypting: false } : s
        ),
      }));
    }
  };

  const handleDecryptEfficiency = async () => {
    if (!chronosJournal.isReady || !chronosJournal.contractAddress || !analytics.efficiencyHandle || !analytics.totalTimeHandle) {
      return;
    }

    // Validate handle format
    let handleToDecrypt = analytics.efficiencyHandle;
    if (typeof handleToDecrypt !== 'string') {
      console.error('Invalid efficiency handle type:', typeof handleToDecrypt, handleToDecrypt);
      return;
    }

    // Ensure handle is a valid bytes32 hex string
    if (!handleToDecrypt.startsWith('0x')) {
      handleToDecrypt = '0x' + handleToDecrypt;
    }

    if (handleToDecrypt.length !== 66 || !/^0x[0-9a-fA-F]{64}$/.test(handleToDecrypt)) {
      console.error('Invalid efficiency handle format:', handleToDecrypt);
      return;
    }

    try {
      setAnalytics((prev) => ({ ...prev, isDecryptingEfficiency: true }));
      const journal = chronosJournalRef.current;
      const contractAddr = journal.contractAddress;
      if (!contractAddr) {
        throw new Error('Contract address not available');
      }

      // Efficiency score is returned as (workTime * 60 + studyTime * 40), so we need to divide by totalTime * 100
      // First decrypt the efficiency numerator
      const efficiencyNumerator = await journal.decryptValue(handleToDecrypt, contractAddr, false);

      // Get total time if not already decrypted
      let totalTime = analytics.totalTimeDecrypted;
      if (!totalTime && analytics.totalTimeHandle) {
        totalTime = await journal.decryptValue(analytics.totalTimeHandle, contractAddr, false);
        setAnalytics((prev) => ({ ...prev, totalTimeDecrypted: totalTime }));
      }

      // Calculate final efficiency: numerator / (totalTime * 100)
      const efficiency = totalTime && totalTime > 0 ? efficiencyNumerator / (totalTime * 100) : 0;

      setAnalytics((prev) => ({
        ...prev,
        efficiencyDecrypted: Math.min(100, Math.max(0, efficiency * 100)), // Scale to 0-100
        isDecryptingEfficiency: false,
      }));
    } catch (error) {
      console.error("Failed to decrypt efficiency score:", error);
      setAnalytics((prev) => ({ ...prev, isDecryptingEfficiency: false }));
    }
  };

  const handleDecryptAll = async () => {
    // Decrypt total first, then categories and efficiency
    if (analytics.totalTimeHandle) {
      await handleDecryptTotal();
    }

    // Wait a bit for total to decrypt
    await new Promise((resolve) => setTimeout(resolve, 500));

    // Decrypt all categories
    for (const categoryStat of analytics.categoryStats) {
      if (categoryStat.timeHandle) {
        await handleDecryptCategory(categoryStat.category);
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
    }

    // Decrypt efficiency
    if (analytics.efficiencyHandle) {
      await handleDecryptEfficiency();
    }
  };

  if (!isConnected) {
    return (
      <div className="space-y-8">
        <div>
          <h1 className="text-3xl font-bold">Analytics</h1>
          <p className="text-muted-foreground mt-2">
            Encrypted analytics and efficiency insights
          </p>
        </div>
        <div className="border rounded-lg p-8 text-center">
          <p className="text-muted-foreground mb-4">Please connect your wallet to view analytics</p>
          <button
            onClick={connect}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90"
          >
            Connect Wallet
          </button>
        </div>
      </div>
    );
  }

  if (!isDeployed) {
    return errorNotDeployed(chainId);
  }

  if (fhevmError || fhevmStatus === "error") {
    return (
      <div className="space-y-8">
        <div>
          <h1 className="text-3xl font-bold">Analytics</h1>
          <p className="text-muted-foreground mt-2">
            Encrypted analytics and efficiency insights
          </p>
        </div>
        <div className="border rounded-lg p-8 text-center text-destructive">
          <p>Error initializing FHEVM: {fhevmError?.message || "Unknown error"}</p>
        </div>
      </div>
    );
  }

  const hasEncryptedData = analytics.totalTimeHandle || analytics.categoryStats.some((s) => s.timeHandle);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Analytics</h1>
        <p className="text-muted-foreground mt-2">
          Encrypted analytics and efficiency insights
        </p>
      </div>

      {/* Date Range Selector */}
      <div className="border rounded-lg p-4 space-y-4">
        <div className="flex flex-wrap gap-4 items-center">
          <label className="text-sm font-medium">Time Range:</label>
          <div className="flex gap-2">
            {(["today", "week", "month", "custom"] as const).map((range) => (
              <button
                key={range}
                onClick={() => setDateRange(range)}
                className={`px-3 py-1 text-sm rounded-md ${
                  dateRange === range
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:bg-muted/80"
                }`}
              >
                {range.charAt(0).toUpperCase() + range.slice(1)}
              </button>
            ))}
          </div>
          {dateRange === "custom" && (
            <div className="flex gap-2 items-center">
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="px-3 py-1 border rounded-md text-sm"
              />
              <span className="text-sm text-muted-foreground">to</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="px-3 py-1 border rounded-md text-sm"
              />
            </div>
          )}
          {hasEncryptedData && (
            <button
              onClick={handleDecryptAll}
              className="ml-auto px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 text-sm"
            >
              Decrypt All
            </button>
          )}
        </div>
      </div>

      {analytics.isLoading ? (
        <div className="border rounded-lg p-8 text-center text-muted-foreground">
          <p>Loading analytics...</p>
        </div>
      ) : !hasEncryptedData ? (
        <div className="border rounded-lg p-8 text-center text-muted-foreground">
          <p>No data available for the selected time range.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Total Time */}
          {analytics.totalTimeHandle && (
            <div className="border rounded-lg p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold">Total Time</h2>
                {analytics.totalTimeDecrypted === undefined && (
                  <button
                    onClick={handleDecryptTotal}
                    disabled={analytics.isDecryptingTotal}
                    className="text-sm text-primary hover:underline"
                  >
                    {analytics.isDecryptingTotal ? "Decrypting..." : "Decrypt"}
                  </button>
                )}
              </div>
              <p className="text-3xl font-bold">
                {analytics.totalTimeDecrypted !== undefined
                  ? `${analytics.totalTimeDecrypted} minutes`
                  : "Encrypted"}
              </p>
            </div>
          )}

          {/* Category Breakdown */}
          {analytics.categoryStats.length > 0 && (
            <div className="border rounded-lg p-6">
              <h2 className="text-xl font-semibold mb-4">Time by Category</h2>
              <div className="space-y-4">
                {analytics.categoryStats.map((stat) => (
                  <div key={stat.category} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <div
                          className="w-4 h-4 rounded"
                          style={{ backgroundColor: CATEGORY_COLORS[stat.category] }}
                        />
                        <span className="font-medium">{CATEGORY_LABELS[stat.category]}</span>
                      </div>
                      <div className="flex items-center space-x-4">
                        {stat.timeDecrypted !== undefined ? (
                          <>
                            <span className="font-semibold">{stat.timeDecrypted} min</span>
                            {stat.percentage !== undefined && (
                              <span className="text-sm text-muted-foreground">
                                {stat.percentage.toFixed(1)}%
                              </span>
                            )}
                          </>
                        ) : stat.timeHandle ? (
                          <button
                            onClick={() => handleDecryptCategory(stat.category)}
                            disabled={stat.isDecrypting}
                            className="text-sm text-primary hover:underline"
                          >
                            {stat.isDecrypting ? "Decrypting..." : "Decrypt"}
                          </button>
                        ) : (
                          <span className="text-sm text-muted-foreground">No data</span>
                        )}
                      </div>
                    </div>
                    {stat.percentage !== undefined && (
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className="h-2 rounded-full transition-all"
                          style={{
                            width: `${stat.percentage}%`,
                            backgroundColor: CATEGORY_COLORS[stat.category],
                          }}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Efficiency Score */}
          {analytics.efficiencyHandle && (
            <div className="border rounded-lg p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold">Efficiency Score</h2>
                {analytics.efficiencyDecrypted === undefined && (
                  <button
                    onClick={handleDecryptEfficiency}
                    disabled={analytics.isDecryptingEfficiency}
                    className="text-sm text-primary hover:underline"
                  >
                    {analytics.isDecryptingEfficiency ? "Decrypting..." : "Decrypt"}
                  </button>
                )}
              </div>
              {analytics.efficiencyDecrypted !== undefined ? (
                <div className="space-y-2">
                  <p className="text-3xl font-bold">{analytics.efficiencyDecrypted.toFixed(1)}%</p>
                  <div className="w-full bg-gray-200 rounded-full h-4">
                    <div
                      className="bg-primary h-4 rounded-full transition-all"
                      style={{ width: `${Math.min(100, analytics.efficiencyDecrypted)}%` }}
                    />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Calculated as: (Work Time × 0.6 + Study Time × 0.4) / Total Time × 100%
                  </p>
                </div>
              ) : (
                <p className="text-muted-foreground">Encrypted</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
