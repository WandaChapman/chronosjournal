"use client";

import { useFhevm } from "@/fhevm/useFhevm";
import { useInMemoryStorage } from "@/hooks/useInMemoryStorage";
import { useMetaMaskEthersSigner } from "@/hooks/metamask/useMetaMaskEthersSigner";
import { useChronosJournal } from "@/hooks/useChronosJournal";
import { errorNotDeployed } from "@/components/ErrorNotDeployed";
import { ChronosJournalAddresses } from "@/abi/ChronosJournalAddresses";
import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";

const CATEGORY_LABELS: Record<number, string> = {
  1: "Work",
  2: "Study",
  3: "Rest",
  4: "Other",
};

type GoalDisplay = {
  id: bigint;
  targetDurationHandle?: string;
  targetDurationDecrypted?: number;
  categoryHandle?: string;
  categoryDecrypted?: number;
  deadline: bigint;
  createdAt: bigint;
  isActive: boolean;
  progressHandle?: string;
  progressDecrypted?: number;
  isDecryptingProgress?: boolean;
  isDecryptingTarget?: boolean;
  isDecryptingCategory?: boolean;
};

export default function GoalsPage() {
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

  const [goals, setGoals] = useState<GoalDisplay[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  
  // Create form state
  const [targetDuration, setTargetDuration] = useState("");
  const [category, setCategory] = useState("1");
  const [deadline, setDeadline] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);

  // Check if contract is deployed
  const isDeployed = chainId
    ? ChronosJournalAddresses[chainId.toString() as keyof typeof ChronosJournalAddresses]
        ?.address !== "0x0000000000000000000000000000"
    : false;

  const loadGoals = useCallback(async () => {
    const journal = chronosJournalRef.current;
    if (!journal.isReady || !accounts?.[0] || !journal.contractAddress) {
      return;
    }

    try {
      setIsLoading(true);
      const goalIds = await journal.getUserGoals(accounts[0]);
      const goalData: GoalDisplay[] = [];

      for (const goalId of goalIds) {
        const goal = await journal.getGoal(goalId);
        goalData.push({
          id: goalId,
          targetDurationHandle: goal.targetDuration,
          categoryHandle: goal.category,
          deadline: BigInt(goal.deadline.toString()),
          createdAt: BigInt(goal.createdAt.toString()),
          isActive: goal.isActive,
        });
      }

      // Sort by deadline (upcoming first)
      goalData.sort((a, b) => {
        if (a.deadline < b.deadline) return -1;
        if (a.deadline > b.deadline) return 1;
        return 0;
      });

      setGoals(goalData);

      // Load progress for active goals
      for (const goal of goalData) {
        if (goal.isActive && ethersSigner) {
          try {
            const progressHandle = await journal.calculateGoalProgress(goal.id);
            
            // Validate handle format before storing
            let validHandle: string | undefined;
            if (typeof progressHandle === 'string') {
              validHandle = progressHandle.startsWith('0x') ? progressHandle : '0x' + progressHandle;
              if (validHandle.length === 66 && /^0x[0-9a-fA-F]{64}$/.test(validHandle)) {
                setGoals((prev) => {
                  const updated = [...prev];
                  const goalIndex = updated.findIndex((g) => g.id === goal.id);
                  if (goalIndex !== -1) {
                    updated[goalIndex] = { ...updated[goalIndex], progressHandle: validHandle };
                  }
                  return updated;
                });
              } else {
                console.error(`Invalid progress handle format for goal ${goal.id}:`, validHandle);
              }
            } else {
              console.error(`Invalid progress handle type for goal ${goal.id}:`, typeof progressHandle, progressHandle);
            }
          } catch (error) {
            console.error(`Failed to calculate progress for goal ${goal.id}:`, error);
          }
        }
      }
    } catch (error) {
      console.error("Failed to load goals:", error);
    } finally {
      setIsLoading(false);
    }
  }, [accounts, ethersSigner]);

  useEffect(() => {
    if (!chronosJournal.isReady || !accounts?.[0] || !chronosJournal.contractAddress) {
      return;
    }

    loadGoals();
  }, [chronosJournal.isReady, chronosJournal.contractAddress, accounts?.[0], loadGoals]);

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    const durationNum = parseInt(targetDuration, 10);
    if (isNaN(durationNum) || durationNum <= 0) {
      setCreateError("Target duration must be a positive number");
      return;
    }

    const categoryNum = parseInt(category, 10);
    if (categoryNum < 1 || categoryNum > 4) {
      setCreateError("Invalid category");
      return;
    }

    const deadlineTimestamp = new Date(deadline).getTime() / 1000;
    if (deadlineTimestamp <= Date.now() / 1000) {
      setCreateError("Deadline must be in the future");
      return;
    }

    if (!chronosJournal.isReady || !ethersSigner) {
      setCreateError("Wallet not connected or contract not ready");
      return;
    }

    try {
      setIsCreating(true);
      await chronosJournal.createGoal(durationNum, categoryNum, BigInt(Math.floor(deadlineTimestamp)));
      setShowCreateForm(false);
      setTargetDuration("");
      setCategory("1");
      setDeadline("");
      await loadGoals();
    } catch (error) {
      console.error("Failed to create goal:", error);
      setCreateError(error instanceof Error ? error.message : "Failed to create goal");
    } finally {
      setIsCreating(false);
    }
  };

  const handleDecryptProgress = async (goal: GoalDisplay) => {
    if (!chronosJournal.isReady || !chronosJournal.contractAddress || !goal.progressHandle) {
      return;
    }

    // Validate handle format
    let handleToDecrypt = goal.progressHandle;
    if (typeof handleToDecrypt !== 'string') {
      console.error('Invalid progress handle type:', typeof handleToDecrypt, handleToDecrypt);
      return;
    }

    // Ensure handle is a valid bytes32 hex string
    if (!handleToDecrypt.startsWith('0x')) {
      handleToDecrypt = '0x' + handleToDecrypt;
    }

    if (handleToDecrypt.length !== 66 || !/^0x[0-9a-fA-F]{64}$/.test(handleToDecrypt)) {
      console.error('Invalid progress handle format:', handleToDecrypt);
      return;
    }

    try {
      const goalIndex = goals.findIndex((g) => g.id === goal.id);
      if (goalIndex === -1) return;

      setGoals((prev) => {
        const updated = [...prev];
        updated[goalIndex] = { ...updated[goalIndex], isDecryptingProgress: true };
        return updated;
      });

      const journal = chronosJournalRef.current;
      const contractAddr = journal.contractAddress;
      if (!contractAddr) {
        throw new Error('Contract address not available');
      }
      const decrypted = await journal.decryptValue(handleToDecrypt, contractAddr);

      // Get target duration for calculating percentage
      let targetDuration = 1;
      if (goal.targetDurationDecrypted) {
        targetDuration = goal.targetDurationDecrypted;
      } else if (goal.targetDurationHandle) {
        try {
          const decryptedTarget = await journal.decryptValue(
            goal.targetDurationHandle,
            contractAddr
          );
          targetDuration = decryptedTarget;
          setGoals((prev) => {
            const updated = [...prev];
            const goalIdx = updated.findIndex((g) => g.id === goal.id);
            if (goalIdx !== -1) {
              updated[goalIdx] = { ...updated[goalIdx], targetDurationDecrypted: decryptedTarget };
            }
            return updated;
          });
        } catch (error) {
          console.error("Failed to decrypt target duration:", error);
        }
      }

      // Progress is returned as actualTime * 100, so we divide by targetDuration to get percentage
      const percentage = targetDuration > 0 ? (decrypted / targetDuration) : 0;

      setGoals((prev) => {
        const updated = [...prev];
        updated[goalIndex] = {
          ...updated[goalIndex],
          progressDecrypted: Math.min(100, percentage), // Cap at 100%
          isDecryptingProgress: false,
        };
        return updated;
      });
    } catch (error) {
      console.error("Failed to decrypt progress:", error);
      setGoals((prev) => {
        const updated = [...prev];
        const goalIndex = updated.findIndex((g) => g.id === goal.id);
        if (goalIndex !== -1) {
          updated[goalIndex] = { ...updated[goalIndex], isDecryptingProgress: false };
        }
        return updated;
      });
    }
  };

  const handleDecryptTarget = async (goal: GoalDisplay) => {
    if (!chronosJournal.isReady || !chronosJournal.contractAddress || !goal.targetDurationHandle) {
      return;
    }

    try {
      const goalIndex = goals.findIndex((g) => g.id === goal.id);
      if (goalIndex === -1) return;

      setGoals((prev) => {
        const updated = [...prev];
        updated[goalIndex] = { ...updated[goalIndex], isDecryptingTarget: true };
        return updated;
      });

      const journal = chronosJournalRef.current;
      const contractAddr = journal.contractAddress;
      if (!contractAddr) {
        throw new Error('Contract address not available');
      }
      const decrypted = await journal.decryptValue(goal.targetDurationHandle, contractAddr);

      setGoals((prev) => {
        const updated = [...prev];
        updated[goalIndex] = {
          ...updated[goalIndex],
          targetDurationDecrypted: decrypted,
          isDecryptingTarget: false,
        };
        return updated;
      });
    } catch (error) {
      console.error("Failed to decrypt target duration:", error);
      setGoals((prev) => {
        const updated = [...prev];
        const goalIndex = updated.findIndex((g) => g.id === goal.id);
        if (goalIndex !== -1) {
          updated[goalIndex] = { ...updated[goalIndex], isDecryptingTarget: false };
        }
        return updated;
      });
    }
  };

  const handleDecryptCategory = async (goal: GoalDisplay) => {
    if (!chronosJournal.isReady || !chronosJournal.contractAddress || !goal.categoryHandle) {
      return;
    }

    try {
      const goalIndex = goals.findIndex((g) => g.id === goal.id);
      if (goalIndex === -1) return;

      setGoals((prev) => {
        const updated = [...prev];
        updated[goalIndex] = { ...updated[goalIndex], isDecryptingCategory: true };
        return updated;
      });

      const journal = chronosJournalRef.current;
      const contractAddr = journal.contractAddress;
      if (!contractAddr) {
        throw new Error('Contract address not available');
      }
      const decrypted = await journal.decryptValue(goal.categoryHandle, contractAddr);

      setGoals((prev) => {
        const updated = [...prev];
        updated[goalIndex] = {
          ...updated[goalIndex],
          categoryDecrypted: Math.round(decrypted),
          isDecryptingCategory: false,
        };
        return updated;
      });
    } catch (error) {
      console.error("Failed to decrypt category:", error);
      setGoals((prev) => {
        const updated = [...prev];
        const goalIndex = updated.findIndex((g) => g.id === goal.id);
        if (goalIndex !== -1) {
          updated[goalIndex] = { ...updated[goalIndex], isDecryptingCategory: false };
        }
        return updated;
      });
    }
  };

  const handleToggleGoalStatus = async (goalId: bigint, currentStatus: boolean) => {
    if (!chronosJournal.isReady || !ethersSigner) {
      return;
    }

    try {
      await chronosJournal.updateGoalStatus(goalId, !currentStatus);
      await loadGoals();
    } catch (error) {
      console.error("Failed to update goal status:", error);
    }
  };

  if (!isConnected) {
    return (
      <div className="space-y-8">
        <div>
          <h1 className="text-3xl font-bold">Goals</h1>
          <p className="text-muted-foreground mt-2">
            Set and track encrypted time goals
          </p>
        </div>
        <div className="border rounded-lg p-8 text-center">
          <p className="text-muted-foreground mb-4">Please connect your wallet to view goals</p>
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
          <h1 className="text-3xl font-bold">Goals</h1>
          <p className="text-muted-foreground mt-2">
            Set and track encrypted time goals
          </p>
        </div>
        <div className="border rounded-lg p-8 text-center text-destructive">
          <p>Error initializing FHEVM: {fhevmError?.message || "Unknown error"}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Goals</h1>
          <p className="text-muted-foreground mt-2">
            Set and track encrypted time goals
          </p>
        </div>
        <button
          onClick={() => setShowCreateForm(!showCreateForm)}
          className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90"
        >
          {showCreateForm ? "Cancel" : "Create Goal"}
        </button>
      </div>

      {showCreateForm && (
        <div className="border rounded-lg p-6">
          <h2 className="text-xl font-semibold mb-4">Create New Goal</h2>
          <form onSubmit={handleCreateGoal} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-2">Target Duration (minutes)</label>
              <input
                type="number"
                value={targetDuration}
                onChange={(e) => setTargetDuration(e.target.value)}
                className="w-full px-3 py-2 border rounded-md"
                required
                min="1"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 border rounded-md"
                required
              >
                <option value="1">Work</option>
                <option value="2">Study</option>
                <option value="3">Rest</option>
                <option value="4">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Deadline</label>
              <input
                type="datetime-local"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full px-3 py-2 border rounded-md"
                required
              />
            </div>
            {createError && (
              <div className="text-destructive text-sm">{createError}</div>
            )}
            <button
              type="submit"
              disabled={isCreating}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 disabled:opacity-50"
            >
              {isCreating ? "Creating..." : "Create Goal"}
            </button>
          </form>
        </div>
      )}

      {isLoading ? (
        <div className="border rounded-lg p-8 text-center text-muted-foreground">
          <p>Loading goals...</p>
        </div>
      ) : goals.length === 0 ? (
        <div className="border rounded-lg p-8 text-center text-muted-foreground">
          <p>No goals yet. Create your first goal to get started!</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {goals.map((goal) => {
            const deadlineDate = new Date(Number(goal.deadline) * 1000);
            const createdAtDate = new Date(Number(goal.createdAt) * 1000);
            const daysRemaining = Math.ceil((deadlineDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));

            return (
              <div key={goal.id.toString()} className="border rounded-lg p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-4">
                    <h3 className="text-lg font-semibold">
                      {goal.categoryDecrypted !== undefined
                        ? CATEGORY_LABELS[goal.categoryDecrypted] || "Unknown"
                        : goal.categoryHandle ? (
                            <button
                              onClick={() => handleDecryptCategory(goal)}
                              disabled={goal.isDecryptingCategory}
                              className="text-primary hover:underline"
                            >
                              {goal.isDecryptingCategory ? "Decrypting..." : "Decrypt Category"}
                            </button>
                          ) : (
                            "Unknown"
                          )}
                    </h3>
                    <span
                      className={`px-2 py-1 text-xs rounded ${
                        goal.isActive
                          ? "bg-green-100 text-green-800"
                          : "bg-gray-100 text-gray-800"
                      }`}
                    >
                      {goal.isActive ? "Active" : "Inactive"}
                    </span>
                  </div>
                  <button
                    onClick={() => handleToggleGoalStatus(goal.id, goal.isActive)}
                    className="text-sm text-muted-foreground hover:text-foreground"
                  >
                    {goal.isActive ? "Deactivate" : "Activate"}
                  </button>
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm text-muted-foreground">Target Duration</p>
                    <p className="text-lg font-semibold">
                      {goal.targetDurationDecrypted !== undefined
                        ? `${goal.targetDurationDecrypted} minutes`
                        : goal.targetDurationHandle ? (
                            <button
                              onClick={() => handleDecryptTarget(goal)}
                              disabled={goal.isDecryptingTarget}
                              className="text-primary hover:underline"
                            >
                              {goal.isDecryptingTarget ? "Decrypting..." : "Decrypt Target"}
                            </button>
                          ) : (
                            "Unknown"
                          )}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Deadline</p>
                    <p className="text-lg font-semibold">
                      {deadlineDate.toLocaleDateString()} {deadlineDate.toLocaleTimeString()}
                    </p>
                    <p className={`text-sm ${daysRemaining < 0 ? "text-destructive" : daysRemaining < 7 ? "text-orange-500" : "text-muted-foreground"}`}>
                      {daysRemaining < 0
                        ? `Overdue by ${Math.abs(daysRemaining)} days`
                        : `${daysRemaining} days remaining`}
                    </p>
                  </div>
                </div>

                {goal.progressHandle && (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-sm text-muted-foreground">Progress</p>
                      {goal.progressDecrypted !== undefined ? (
                        <p className="text-sm font-semibold">{goal.progressDecrypted.toFixed(1)}%</p>
                      ) : (
                        <button
                          onClick={() => handleDecryptProgress(goal)}
                          disabled={goal.isDecryptingProgress}
                          className="text-sm text-primary hover:underline"
                        >
                          {goal.isDecryptingProgress ? "Decrypting..." : "Decrypt Progress"}
                        </button>
                      )}
                    </div>
                    {goal.progressDecrypted !== undefined && (
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className="bg-primary h-2 rounded-full transition-all"
                          style={{ width: `${Math.min(100, goal.progressDecrypted)}%` }}
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="text-xs text-muted-foreground">
                  Created: {createdAtDate.toLocaleDateString()}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
