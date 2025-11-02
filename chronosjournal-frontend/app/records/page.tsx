"use client";

import { useFhevm } from "@/fhevm/useFhevm";
import { useInMemoryStorage } from "@/hooks/useInMemoryStorage";
import { useMetaMaskEthersSigner } from "@/hooks/metamask/useMetaMaskEthersSigner";
import { useChronosJournal } from "@/hooks/useChronosJournal";
import { errorNotDeployed } from "@/components/ErrorNotDeployed";
import { ChronosJournalAddresses } from "@/abi/ChronosJournalAddresses";
import { TimeRecordForm, type TimeRecordFormData } from "@/components/TimeRecordForm";
import { useEffect, useState, useCallback, useRef } from "react";
import { ethers } from "ethers";

const CATEGORY_LABELS: Record<number, string> = {
  1: "Work",
  2: "Study",
  3: "Rest",
  4: "Other",
};

type TimeRecordDisplay = {
  id: bigint;
  categoryHandle?: string;
  categoryDecrypted?: number;
  tags: string[];
  timestamp: bigint;
  durationHandle?: string;
  durationDecrypted?: number;
  isDecrypting?: boolean;
  isDecryptingCategory?: boolean;
};

export default function RecordsPage() {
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

  const [records, setRecords] = useState<TimeRecordDisplay[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingRecord, setEditingRecord] = useState<TimeRecordDisplay | null>(null);

  // Use ref to store latest methods to avoid dependency issues
  const chronosJournalRef = useRef(chronosJournal);
  useEffect(() => {
    chronosJournalRef.current = chronosJournal;
  }, [chronosJournal]);

  const isDeployed = chainId
    ? ChronosJournalAddresses[chainId.toString() as keyof typeof ChronosJournalAddresses]
        ?.address !== "0x0000000000000000000000000000000000000000"
    : false;

  const loadRecords = useCallback(async () => {
    const journal = chronosJournalRef.current;
    if (!journal.isReady || !accounts?.[0] || !journal.contractAddress) {
      return;
    }

    try {
      setIsLoading(true);
      const recordIds = await journal.getUserRecords(accounts[0]);
      const recordData: TimeRecordDisplay[] = [];

      for (const recordId of recordIds) {
        const record = await journal.getTimeRecord(recordId);
        recordData.push({
          id: recordId,
          categoryHandle: record.category,
          tags: record.tags.map((tag: string) => {
            // Tags are stored as bytes32, but we can't reverse hash them
            // For now, just show the hash truncated
            return tag.substring(0, 8) + "...";
          }),
          timestamp: BigInt(record.timestamp),
          durationHandle: record.duration,
        });
      }

      // Sort by timestamp (newest first)
      recordData.sort((a, b) => {
        if (a.timestamp > b.timestamp) return -1;
        if (a.timestamp < b.timestamp) return 1;
        return 0;
      });

      setRecords(recordData);
    } catch (error) {
      console.error("Failed to load records:", error);
    } finally {
      setIsLoading(false);
    }
  }, [accounts]);

  useEffect(() => {
    const journal = chronosJournalRef.current;
    if (!journal.isReady || !accounts?.[0] || !journal.contractAddress) {
      return;
    }

    let cancelled = false;

    const fetchRecords = async () => {
      try {
        setIsLoading(true);
        const recordIds = await journal.getUserRecords(accounts[0]);
        
        if (cancelled) return;
        
        const recordData: TimeRecordDisplay[] = [];

        for (const recordId of recordIds) {
          const record = await journal.getTimeRecord(recordId);
          
          if (cancelled) return;
          
          recordData.push({
            id: recordId,
            categoryHandle: record.category,
            tags: record.tags.map((tag: string) => {
              // Tags are stored as bytes32 hashes (plaintext)
              // Show truncated hash for now - in future could maintain a tag mapping
              return tag && tag !== "0x0000000000000000000000000000000000000000000000000000000000000000"
                ? tag.substring(0, 10) + "..."
                : "";
            }).filter((t: string) => t.length > 0),
            timestamp: BigInt(record.timestamp),
            durationHandle: record.duration,
          });
        }

        if (cancelled) return;

        // Sort by timestamp (newest first)
        recordData.sort((a, b) => {
          if (a.timestamp > b.timestamp) return -1;
          if (a.timestamp < b.timestamp) return 1;
          return 0;
        });

        setRecords(recordData);
      } catch (error) {
        if (!cancelled) {
          console.error("Failed to load records:", error);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    fetchRecords();

    return () => {
      cancelled = true;
    };
  }, [chronosJournal.isReady, chronosJournal.contractAddress, accounts?.[0]]);

  const handleAddRecord = async (data: TimeRecordFormData) => {
    if (!chronosJournal.isReady) return;

    try {
      setIsLoading(true);
      await chronosJournal.addTimeRecord(data.duration, data.category, data.tags);
      await loadRecords();
      setShowForm(false);
    } catch (error) {
      console.error("Failed to add record:", error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const handleUpdateRecord = async (data: TimeRecordFormData) => {
    if (!chronosJournal.isReady || !editingRecord) return;

    try {
      setIsLoading(true);
      await chronosJournal.updateTimeRecord(
        editingRecord.id,
        data.duration,
        data.category,
        data.tags
      );
      await loadRecords();
      setEditingRecord(null);
    } catch (error) {
      console.error("Failed to update record:", error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteRecord = async (recordId: bigint) => {
    if (!chronosJournal.isReady || !confirm("Are you sure you want to delete this record?")) {
      return;
    }

    try {
      setIsLoading(true);
      await chronosJournal.deleteTimeRecord(recordId);
      await loadRecords();
    } catch (error) {
      console.error("Failed to delete record:", error);
      alert("Failed to delete record: " + (error instanceof Error ? error.message : String(error)));
    } finally {
      setIsLoading(false);
    }
  };

  const handleDecryptDuration = async (record: TimeRecordDisplay) => {
    if (!chronosJournal.isReady || !chronosJournal.contractAddress || !record.durationHandle) {
      return;
    }

    try {
      const recordIndex = records.findIndex((r) => r.id === record.id);
      if (recordIndex === -1) return;

      setRecords((prev) => {
        const updated = [...prev];
        updated[recordIndex] = { ...updated[recordIndex], isDecrypting: true };
        return updated;
      });

      const journal = chronosJournalRef.current;
      const contractAddr = journal.contractAddress;
      if (!contractAddr) {
        throw new Error('Contract address not available');
      }
      const decrypted = await journal.decryptValue(
        record.durationHandle,
        contractAddr
      );

      setRecords((prev) => {
        const updated = [...prev];
        updated[recordIndex] = {
          ...updated[recordIndex],
          durationDecrypted: decrypted,
          isDecrypting: false,
        };
        return updated;
      });
    } catch (error) {
      console.error("Failed to decrypt duration:", error);
      setRecords((prev) => {
        const updated = [...prev];
        const recordIndex = updated.findIndex((r) => r.id === record.id);
        if (recordIndex !== -1) {
          updated[recordIndex] = { ...updated[recordIndex], isDecrypting: false };
        }
        return updated;
      });
    }
  };

  const handleDecryptCategory = async (record: TimeRecordDisplay) => {
    if (!chronosJournal.isReady || !chronosJournal.contractAddress || !record.categoryHandle) {
      return;
    }

    try {
      const recordIndex = records.findIndex((r) => r.id === record.id);
      if (recordIndex === -1) return;

      setRecords((prev) => {
        const updated = [...prev];
        updated[recordIndex] = { ...updated[recordIndex], isDecryptingCategory: true };
        return updated;
      });

      const journal = chronosJournalRef.current;
      const contractAddr = journal.contractAddress;
      if (!contractAddr) {
        throw new Error('Contract address not available');
      }
      const decrypted = await journal.decryptValue(
        record.categoryHandle,
        contractAddr
      );

      setRecords((prev) => {
        const updated = [...prev];
        updated[recordIndex] = {
          ...updated[recordIndex],
          categoryDecrypted: decrypted,
          isDecryptingCategory: false,
        };
        return updated;
      });
    } catch (error) {
      console.error("Failed to decrypt category:", error);
      setRecords((prev) => {
        const updated = [...prev];
        const recordIndex = updated.findIndex((r) => r.id === record.id);
        if (recordIndex !== -1) {
          updated[recordIndex] = { ...updated[recordIndex], isDecryptingCategory: false };
        }
        return updated;
      });
    }
  };

  const handleDecryptBoth = async (record: TimeRecordDisplay) => {
    if (!chronosJournal.isReady || !chronosJournal.contractAddress) {
      return;
    }

    const recordIndex = records.findIndex((r) => r.id === record.id);
    if (recordIndex === -1) return;

    try {
      setRecords((prev) => {
        const updated = [...prev];
        updated[recordIndex] = {
          ...updated[recordIndex],
          isDecrypting: true,
          isDecryptingCategory: true,
        };
        return updated;
      });

      const journal = chronosJournalRef.current;
      const contractAddr = journal.contractAddress;
      if (!contractAddr) {
        throw new Error('Contract address not available');
      }
      const promises: Promise<number>[] = [];

      if (record.durationHandle) {
        promises.push(
          journal.decryptValue(record.durationHandle, contractAddr)
        );
      } else {
        promises.push(Promise.resolve(0));
      }

      if (record.categoryHandle) {
        promises.push(
          journal.decryptValue(record.categoryHandle, contractAddr)
        );
      } else {
        promises.push(Promise.resolve(0));
      }

      const [decryptedDuration, decryptedCategory] = await Promise.all(promises);

      setRecords((prev) => {
        const updated = [...prev];
        updated[recordIndex] = {
          ...updated[recordIndex],
          durationDecrypted: record.durationHandle ? decryptedDuration : undefined,
          categoryDecrypted: record.categoryHandle ? decryptedCategory : undefined,
          isDecrypting: false,
          isDecryptingCategory: false,
        };
        return updated;
      });
    } catch (error) {
      console.error("Failed to decrypt:", error);
      setRecords((prev) => {
        const updated = [...prev];
        const recordIndex = updated.findIndex((r) => r.id === record.id);
        if (recordIndex !== -1) {
          updated[recordIndex] = {
            ...updated[recordIndex],
            isDecrypting: false,
            isDecryptingCategory: false,
          };
        }
        return updated;
      });
    }
  };

  const formatDate = (timestamp: bigint) => {
    return new Date(Number(timestamp) * 1000).toLocaleString();
  };

  if (!isConnected) {
    return (
      <div className="text-center py-12">
        <p className="text-xl text-muted-foreground mb-4">
          Please connect your wallet to manage your time records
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

  if (fhevmStatus !== "ready" || !chronosJournal.isReady) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">Initializing FHEVM...</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Time Records</h1>
          <p className="text-muted-foreground mt-2">
            Manage your encrypted time tracking records
          </p>
        </div>
        <button
          onClick={() => {
            setEditingRecord(null);
            setShowForm(!showForm);
          }}
          className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90"
        >
          {showForm ? "Cancel" : "+ Add Record"}
        </button>
      </div>

      {(showForm || editingRecord) && (
        <div className="border rounded-lg p-6 bg-card">
          <h2 className="text-xl font-semibold mb-4">
            {editingRecord ? "Edit Record" : "Add New Record"}
          </h2>
          <TimeRecordForm
            initialData={editingRecord ? {
              duration: editingRecord.durationDecrypted || 0,
              category: editingRecord.categoryDecrypted || 1,
              tags: editingRecord.tags,
            } : undefined}
            onSubmit={editingRecord ? handleUpdateRecord : handleAddRecord}
            onCancel={() => {
              setShowForm(false);
              setEditingRecord(null);
            }}
            isLoading={isLoading}
          />
        </div>
      )}

      <div className="space-y-4">
        <h2 className="text-2xl font-semibold">Your Records</h2>
        {isLoading && records.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">Loading records...</div>
        ) : records.length === 0 ? (
          <div className="border rounded-lg p-8 text-center text-muted-foreground">
            <p>No records yet. Add your first time record to get started.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {records.map((record) => (
              <div
                key={record.id.toString()}
                className="border rounded-lg p-4 bg-card hover:bg-muted/50 transition-colors"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      {record.categoryDecrypted !== undefined ? (
                        <span className="px-2 py-1 bg-primary/10 text-primary rounded text-sm font-medium">
                          {CATEGORY_LABELS[record.categoryDecrypted] || `Category ${record.categoryDecrypted}`}
                        </span>
                      ) : (
                        <button
                          onClick={() => handleDecryptCategory(record)}
                          disabled={record.isDecryptingCategory || record.isDecrypting}
                          className="px-2 py-1 bg-muted hover:bg-muted/80 rounded text-sm font-medium disabled:opacity-50"
                        >
                          {record.isDecryptingCategory ? "Decrypting..." : "Decrypt Category"}
                        </button>
                      )}
                      <span className="text-sm text-muted-foreground">
                        {formatDate(record.timestamp)}
                      </span>
                      {(record.durationHandle || record.categoryHandle) &&
                       (record.durationDecrypted === undefined || record.categoryDecrypted === undefined) && (
                        <button
                          onClick={() => handleDecryptBoth(record)}
                          disabled={record.isDecrypting || record.isDecryptingCategory}
                          className="ml-auto px-2 py-1 bg-primary/10 hover:bg-primary/20 text-primary rounded text-xs font-medium disabled:opacity-50"
                        >
                          Decrypt All
                        </button>
                      )}
                    </div>
                    {record.tags.length > 0 && (
                      <div className="flex flex-wrap gap-2 mb-2">
                        {record.tags.map((tag, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-1 bg-muted rounded text-xs text-muted-foreground"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="mt-2">
                      {record.durationDecrypted !== undefined ? (
                        <span className="text-lg font-semibold">
                          {record.durationDecrypted} minutes
                        </span>
                      ) : (
                        <button
                          onClick={() => handleDecryptDuration(record)}
                          disabled={record.isDecrypting}
                          className="text-sm text-primary hover:underline disabled:opacity-50"
                        >
                          {record.isDecrypting ? "Decrypting..." : "Decrypt Duration"}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        setShowForm(false);
                        setEditingRecord(record);
                      }}
                      className="px-3 py-1 text-sm border border-border rounded hover:bg-muted"
                      disabled={isLoading}
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDeleteRecord(record.id)}
                      className="px-3 py-1 text-sm border border-destructive text-destructive rounded hover:bg-destructive/10"
                      disabled={isLoading}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
