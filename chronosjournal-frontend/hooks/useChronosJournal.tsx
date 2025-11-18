"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ethers } from "ethers";
import { ChronosJournalABI } from "@/abi/ChronosJournalABI";
import { ChronosJournalAddresses } from "@/abi/ChronosJournalAddresses";
import type { FhevmInstance } from "@/fhevm/fhevmTypes";
import { FhevmDecryptionSignature } from "@/fhevm/FhevmDecryptionSignature";
import type { GenericStringStorage } from "@/fhevm/GenericStringStorage";

export function useChronosJournal({
  instance,
  chainId,
  ethersSigner,
  ethersReadonlyProvider,
  fhevmDecryptionSignatureStorage,
}: {
  instance: FhevmInstance | undefined;
  chainId: number | undefined;
  ethersSigner: ethers.Signer | undefined;
  ethersReadonlyProvider: ethers.ContractRunner | undefined;
  fhevmDecryptionSignatureStorage: GenericStringStorage;
}) {
  const [contractAddress, setContractAddress] = useState<string | undefined>(undefined);
  const [contract, setContract] = useState<ethers.Contract | undefined>(undefined);
  const [contractWithSigner, setContractWithSigner] = useState<ethers.Contract | undefined>(undefined);

  useEffect(() => {
    if (!chainId || !ethersReadonlyProvider) {
      setContract(undefined);
      setContractWithSigner(undefined);
      setContractAddress(undefined);
      return;
    }

    const chainIdStr = chainId.toString();
    const deployment = ChronosJournalAddresses[chainIdStr as keyof typeof ChronosJournalAddresses];
    
    // Check if contract is deployed on this chain
    if (!deployment || !deployment.address || deployment.address === "0x0000000000000000000000000000000000000000") {
      setContract(undefined);
      setContractWithSigner(undefined);
      setContractAddress(undefined);
      return;
    }

    const contractInstance = new ethers.Contract(
      deployment.address,
      ChronosJournalABI.abi,
      ethersReadonlyProvider
    );

    setContractAddress(deployment.address);
    setContract(contractInstance);

    // Create contract instance with signer for functions that need transactions
    if (ethersSigner) {
      const contractWithSignerInstance = new ethers.Contract(
        deployment.address,
        ChronosJournalABI.abi,
        ethersSigner
      );
      setContractWithSigner(contractWithSignerInstance);
    } else {
      setContractWithSigner(undefined);
    }
  }, [chainId, ethersReadonlyProvider, ethersSigner]);

  const addTimeRecord = useCallback(async (
    duration: number,
    category: number,
    tags: string[] = []
  ) => {
    if (!instance || !contract || !ethersSigner || !contractAddress) {
      throw new Error("FHEVM instance, contract, or signer not available");
    }

    // Encrypt inputs
    const encryptedInput = await instance
      .createEncryptedInput(contractAddress, await ethersSigner.getAddress())
      .add32(duration)
      .add8(category)
      .encrypt();

    // Convert tags to bytes32[]
    const tagHashes = tags.map(tag => ethers.keccak256(ethers.toUtf8Bytes(tag)) as `0x${string}`);

    // Send transaction using contractWithSigner
    const contractToUse = contractWithSigner || contract;
    if (!contractToUse) {
      throw new Error("Contract not available");
    }
    const tx = await (contractToUse as any).addTimeRecord(
      encryptedInput.handles[0],
      encryptedInput.handles[1],
      tagHashes,
      encryptedInput.inputProof
    );

    const receipt = await tx.wait();
    return receipt;
  }, [instance, contract, contractWithSigner, ethersSigner, contractAddress]);

  const decryptValue = useCallback(async (
    handle: string,
    contractAddress: string,
    forceNewSignature: boolean = true
  ): Promise<number> => {
    if (!instance || !ethersSigner) {
      throw new Error("FHEVM instance or signer not available");
    }

    const signer = ethersSigner;
    const userAddress = (await signer.getAddress()) as `0x${string}`;

    // Load or generate decryption signature (forceNewSignature = true to skip cache by default)
    const decryptionSig = await FhevmDecryptionSignature.loadOrSign(
      instance,
      [contractAddress as `0x${string}`],
      signer,
      fhevmDecryptionSignatureStorage,
      undefined,
      forceNewSignature
    );

    if (!decryptionSig) {
      throw new Error("Unable to build FHEVM decryption signature");
    }

    // Decrypt
    const result = await instance.userDecrypt(
      [{ handle: handle as `0x${string}`, contractAddress: contractAddress as `0x${string}` }],
      decryptionSig.privateKey,
      decryptionSig.publicKey,
      decryptionSig.signature,
      decryptionSig.contractAddresses,
      decryptionSig.userAddress,
      decryptionSig.startTimestamp,
      decryptionSig.durationDays
    );

    return Number(result[handle as keyof typeof result]);
  }, [instance, ethersSigner, fhevmDecryptionSignatureStorage]);

  const getUserRecords = useCallback(async (userAddress: string): Promise<bigint[]> => {
    if (!contract) {
      throw new Error("Contract not available");
    }
    return await contract.getUserRecords(userAddress);
  }, [contract]);

  const getTimeRecord = useCallback(async (recordId: bigint) => {
    if (!contract) {
      throw new Error("Contract not available");
    }
    return await contract.getTimeRecord(recordId);
  }, [contract]);

  const updateTimeRecord = useCallback(async (
    recordId: bigint,
    duration: number,
    category: number,
    tags: string[] = []
  ) => {
    if (!instance || !contract || !ethersSigner || !contractAddress) {
      throw new Error("FHEVM instance, contract, or signer not available");
    }

    const encryptedInput = await instance
      .createEncryptedInput(contractAddress, await ethersSigner.getAddress())
      .add32(duration)
      .add8(category)
      .encrypt();

    const tagHashes = tags.map(tag => ethers.keccak256(ethers.toUtf8Bytes(tag)) as `0x${string}`);

    const contractToUse = contractWithSigner || contract;
    if (!contractToUse) {
      throw new Error("Contract not available");
    }
    const tx = await (contractToUse as any).updateTimeRecord(
      recordId,
      encryptedInput.handles[0],
      encryptedInput.handles[1],
      tagHashes,
      encryptedInput.inputProof
    );

    const receipt = await tx.wait();
    return receipt;
  }, [instance, contract, contractWithSigner, ethersSigner, contractAddress]);

  const deleteTimeRecord = useCallback(async (recordId: bigint) => {
    if (!contractWithSigner && !contract) {
      throw new Error("Contract not available");
    }
    if (!ethersSigner) {
      throw new Error("Signer not available");
    }

    const contractToUse = contractWithSigner || contract;
    const tx = await (contractToUse as any).deleteTimeRecord(recordId);
    const receipt = await tx.wait();
    return receipt;
  }, [contract, contractWithSigner, ethersSigner]);

  const getTimeRecordsByDateRange = useCallback(async (
    userAddress: string,
    startDate: bigint,
    endDate: bigint
  ): Promise<bigint[]> => {
    if (!contract) {
      throw new Error("Contract not available");
    }
    return await contract.getTimeRecordsByDateRange(userAddress, startDate, endDate);
  }, [contract]);

  const calculateTotalTime = useCallback(async (recordIds: bigint[]): Promise<string> => {
    // calculateTotalTime requires a transaction (not view), so use contractWithSigner
    const contractToUse = contractWithSigner || contract;
    if (!contractToUse) {
      throw new Error("Contract not available");
    }
    if (!ethersSigner) {
      throw new Error("Signer not available for calculateTotalTime");
    }
    // Ensure we pass a regular array, not a readonly one
    // Create a new array from the input to avoid read-only property errors
    const recordIdsArray: bigint[] = Array.from(recordIds, id => BigInt(id.toString()));
    
    try {
      console.log('[calculateTotalTime] Calling function with recordIds:', recordIdsArray.map(id => id.toString()));
      
      // Try to call the function directly - in some environments (like Hardhat tests),
      // this may return the value directly instead of a TransactionResponse
      const result = await contractToUse.calculateTotalTime(recordIdsArray);
      
      console.log('[calculateTotalTime] Raw result:', result);
      console.log('[calculateTotalTime] Result type:', typeof result);
      console.log('[calculateTotalTime] Is transaction response:', result && typeof result === 'object' && 'hash' in result);
      
      // Check if it's already a handle string (direct return value, like in Hardhat tests)
      if (typeof result === 'string' && result.startsWith('0x') && result.length === 66) {
        console.log('[calculateTotalTime] Got direct handle return:', result);
        return result;
      }
      
      // If it's a TransactionResponse, we need to handle it differently
      if (result && typeof result === 'object' && 'hash' in result && 'wait' in result) {
        console.log('[calculateTotalTime] Got transaction response, waiting for confirmation...');
        const receipt = await result.wait();
        console.log('[calculateTotalTime] Transaction confirmed, block:', receipt.blockNumber);
        
        // In this case, we cannot get the return value directly from the transaction
        // The handle returned by staticCall may differ from the authorized handle
        // This is a known limitation with FHE operations and mock-utils
        // We'll use staticCall as a fallback, but it may not work due to handle mismatch
        console.warn('[calculateTotalTime] WARNING: Cannot get return value directly from transaction. Using staticCall as fallback, but handle may not match authorized handle.');
        
        await new Promise(resolve => setTimeout(resolve, 500));
        
        const staticResult = await contractToUse.calculateTotalTime.staticCall(recordIdsArray);
        console.log('[calculateTotalTime] staticCall result:', staticResult);
        
        let handle: string;
        if (typeof staticResult === 'string') {
          handle = staticResult;
        } else if (Array.isArray(staticResult) && staticResult.length > 0) {
          const firstElement = staticResult[0];
          if (typeof firstElement === 'string') {
            handle = firstElement;
          } else if (firstElement && typeof firstElement === 'object' && '_hex' in firstElement) {
            handle = firstElement._hex;
          } else {
            handle = String(firstElement);
          }
        } else {
          throw new Error(`Unexpected staticCall result format: ${typeof staticResult}`);
        }
        
        if (!handle.startsWith('0x')) {
          handle = '0x' + handle;
        }
        
        if (handle.length !== 66 || !/^0x[0-9a-fA-F]{64}$/.test(handle)) {
          throw new Error(`Invalid handle format from staticCall: ${handle}`);
        }
        
        console.log('[calculateTotalTime] Extracted handle from staticCall:', handle);
        return handle;
      }
      
      // If it's an array, try to extract the first element
      if (Array.isArray(result) && result.length > 0) {
        const handle = result[0];
        if (typeof handle === 'string') {
          return handle;
        }
        if (handle && typeof handle === 'object' && '_hex' in handle) {
          return handle._hex;
        }
        return String(handle);
      }
      
      throw new Error(`Unexpected return type from calculateTotalTime: ${typeof result}`);
    } catch (error) {
      console.error('[calculateTotalTime] Error:', error);
      throw error;
    }
  }, [contract, contractWithSigner, ethersSigner]);

  const calculatePercentage = useCallback(async (
    partHandle: string,
    totalHandle: string
  ): Promise<string> => {
    if (!contract) {
      throw new Error("Contract not available");
    }
    return await contract.calculatePercentage(partHandle, totalHandle);
  }, [contract]);

  const calculateCategoryTime = useCallback(async (
    recordIds: bigint[],
    category: number
  ): Promise<string> => {
    const contractToUse = contractWithSigner || contract;
    if (!contractToUse) {
      throw new Error("Contract not available");
    }
    if (!ethersSigner) {
      throw new Error("Signer not available for calculateCategoryTime");
    }
    // Ensure we pass a regular array, not a readonly one
    const recordIdsArray: bigint[] = Array.from(recordIds, id => BigInt(id.toString()));
    
    try {
      // calculateCategoryTime is a non-view function, so it returns a TransactionResponse
      const result = await contractToUse.calculateCategoryTime(recordIdsArray, category);
      
      // Check if it's already a handle string (direct return value, like in Hardhat tests)
      if (typeof result === 'string' && result.startsWith('0x') && result.length === 66) {
        return result;
      }
      
      // If it's a TransactionResponse, wait for confirmation and use staticCall
      if (result && typeof result === 'object' && 'hash' in result && 'wait' in result) {
        const receipt = await result.wait();
        console.log('[calculateCategoryTime] Transaction confirmed, block:', receipt.blockNumber);
        
        await new Promise(resolve => setTimeout(resolve, 500));
        
        const staticResult = await contractToUse.calculateCategoryTime.staticCall(recordIdsArray, category);
        console.log('[calculateCategoryTime] staticCall result:', staticResult);
        
        let handle: string;
        if (typeof staticResult === 'string') {
          handle = staticResult;
        } else if (Array.isArray(staticResult) && staticResult.length > 0) {
          const firstElement = staticResult[0];
          if (typeof firstElement === 'string') {
            handle = firstElement;
          } else if (firstElement && typeof firstElement === 'object' && '_hex' in firstElement) {
            handle = firstElement._hex;
          } else {
            handle = String(firstElement);
          }
        } else if (staticResult && typeof staticResult === 'object') {
          // Try to extract from various object formats
          if ('_hex' in staticResult) {
            handle = (staticResult as any)._hex;
          } else if ('value' in staticResult) {
            handle = String((staticResult as any).value);
          } else if ('toString' in staticResult && typeof (staticResult as any).toString === 'function') {
            handle = (staticResult as any).toString();
          } else {
            // Try to get the first property value
            const entries = Object.entries(staticResult);
            if (entries.length > 0) {
              handle = String(entries[0][1]);
            } else {
              throw new Error(`Unexpected staticCall result format: ${typeof staticResult}`);
            }
          }
        } else {
          handle = String(staticResult);
        }
        
        if (!handle.startsWith('0x')) {
          handle = '0x' + handle;
        }
        
        if (handle.length !== 66 || !/^0x[0-9a-fA-F]{64}$/.test(handle)) {
          throw new Error(`Invalid handle format from calculateCategoryTime: ${handle}`);
        }
        
        console.log('[calculateCategoryTime] Extracted handle from staticCall:', handle);
        return handle;
      }
      
      // If it's an array, try to extract the first element
      if (Array.isArray(result) && result.length > 0) {
        const handle = result[0];
        if (typeof handle === 'string') {
          return handle;
        }
        if (handle && typeof handle === 'object' && '_hex' in handle) {
          return handle._hex;
        }
        return String(handle);
      }
      
      throw new Error(`Unexpected return type from calculateCategoryTime: ${typeof result}`);
    } catch (error) {
      console.error('[calculateCategoryTime] Error:', error);
      throw error;
    }
  }, [contract, contractWithSigner, ethersSigner]);

  const calculateEfficiencyScore = useCallback(async (
    workTimeHandle: string,
    studyTimeHandle: string,
    totalTimeHandle: string
  ): Promise<string> => {
    const contractToUse = contractWithSigner || contract;
    if (!contractToUse) {
      throw new Error("Contract not available");
    }
    if (!ethersSigner) {
      throw new Error("Signer not available for calculateEfficiencyScore");
    }
    
    try {
      // The contract method is calculateEfficiencyScoreNumerator, which only takes workTime and studyTime
      // It returns (workTime * 60 + studyTime * 40), which needs to be divided by (totalTime * 100) off-chain
      // calculateEfficiencyScoreNumerator is a non-view function, so it returns a TransactionResponse
      const result = await contractToUse.calculateEfficiencyScoreNumerator(workTimeHandle, studyTimeHandle);
      
      // Check if it's already a handle string (direct return value, like in Hardhat tests)
      if (typeof result === 'string' && result.startsWith('0x') && result.length === 66) {
        return result;
      }
      
      // If it's a TransactionResponse, wait for confirmation and use staticCall
      if (result && typeof result === 'object' && 'hash' in result && 'wait' in result) {
        const receipt = await result.wait();
        console.log('[calculateEfficiencyScore] Transaction confirmed, block:', receipt.blockNumber);
        
        await new Promise(resolve => setTimeout(resolve, 500));
        
        const staticResult = await contractToUse.calculateEfficiencyScoreNumerator.staticCall(workTimeHandle, studyTimeHandle);
        console.log('[calculateEfficiencyScore] staticCall result:', staticResult);
        
        let handle: string;
        if (typeof staticResult === 'string') {
          handle = staticResult;
        } else if (Array.isArray(staticResult) && staticResult.length > 0) {
          const firstElement = staticResult[0];
          if (typeof firstElement === 'string') {
            handle = firstElement;
          } else if (firstElement && typeof firstElement === 'object' && '_hex' in firstElement) {
            handle = firstElement._hex;
          } else {
            handle = String(firstElement);
          }
        } else if (staticResult && typeof staticResult === 'object') {
          // Try to extract from various object formats
          if ('_hex' in staticResult) {
            handle = (staticResult as any)._hex;
          } else if ('value' in staticResult) {
            handle = String((staticResult as any).value);
          } else if ('toString' in staticResult && typeof (staticResult as any).toString === 'function') {
            handle = (staticResult as any).toString();
          } else {
            // Try to get the first property value
            const entries = Object.entries(staticResult);
            if (entries.length > 0) {
              handle = String(entries[0][1]);
            } else {
              throw new Error(`Unexpected staticCall result format: ${typeof staticResult}`);
            }
          }
        } else {
          handle = String(staticResult);
        }
        
        if (!handle.startsWith('0x')) {
          handle = '0x' + handle;
        }
        
        if (handle.length !== 66 || !/^0x[0-9a-fA-F]{64}$/.test(handle)) {
          throw new Error(`Invalid handle format from calculateEfficiencyScore: ${handle}`);
        }
        
        console.log('[calculateEfficiencyScore] Extracted handle from staticCall:', handle);
        return handle;
      }
      
      // If it's an array, try to extract the first element
      if (Array.isArray(result) && result.length > 0) {
        const handle = result[0];
        if (typeof handle === 'string') {
          return handle;
        }
        if (handle && typeof handle === 'object' && '_hex' in handle) {
          return handle._hex;
        }
        return String(handle);
      }
      
      throw new Error(`Unexpected return type from calculateEfficiencyScore: ${typeof result}`);
    } catch (error) {
      console.error('[calculateEfficiencyScore] Error:', error);
      throw error;
    }
  }, [contract, contractWithSigner, ethersSigner]);

  const createGoal = useCallback(async (
    targetDuration: number,
    category: number,
    deadline: bigint
  ) => {
    if (!instance || !contract || !ethersSigner || !contractAddress) {
      throw new Error("FHEVM instance, contract, or signer not available");
    }

    const encryptedInput = await instance
      .createEncryptedInput(contractAddress, await ethersSigner.getAddress())
      .add32(targetDuration)
      .add8(category)
      .encrypt();

    const contractToUse = contractWithSigner || contract;
    if (!contractToUse) {
      throw new Error("Contract not available");
    }
    const tx = await (contractToUse as any).createGoal(
      encryptedInput.handles[0],
      encryptedInput.handles[1],
      deadline,
      encryptedInput.inputProof
    );

    const receipt = await tx.wait();
    return receipt;
  }, [instance, contract, contractWithSigner, ethersSigner, contractAddress]);

  const getUserGoals = useCallback(async (userAddress: string): Promise<bigint[]> => {
    if (!contract) {
      throw new Error("Contract not available");
    }
    return await contract.getUserGoals(userAddress);
  }, [contract]);

  const getGoal = useCallback(async (goalId: bigint) => {
    if (!contract) {
      throw new Error("Contract not available");
    }
    return await contract.getGoal(goalId);
  }, [contract]);

  const calculateGoalProgress = useCallback(async (goalId: bigint): Promise<string> => {
    const contractToUse = contractWithSigner || contract;
    if (!contractToUse) {
      throw new Error("Contract not available");
    }
    if (!ethersSigner) {
      throw new Error("Signer not available for calculateGoalProgress");
    }
    
    try {
      // calculateGoalProgress is a non-view function, so it returns a TransactionResponse
      const result = await contractToUse.calculateGoalProgress(goalId);
      
      // Check if it's already a handle string (direct return value, like in Hardhat tests)
      if (typeof result === 'string' && result.startsWith('0x') && result.length === 66) {
        return result;
      }
      
      // If it's a TransactionResponse, wait for confirmation and use staticCall
      if (result && typeof result === 'object' && 'hash' in result && 'wait' in result) {
        const receipt = await result.wait();
        console.log('[calculateGoalProgress] Transaction confirmed, block:', receipt.blockNumber);
        
        await new Promise(resolve => setTimeout(resolve, 500));
        
        const staticResult = await contractToUse.calculateGoalProgress.staticCall(goalId);
        console.log('[calculateGoalProgress] staticCall result:', staticResult);
        
        let handle: string;
        if (typeof staticResult === 'string') {
          handle = staticResult;
        } else if (Array.isArray(staticResult) && staticResult.length > 0) {
          const firstElement = staticResult[0];
          if (typeof firstElement === 'string') {
            handle = firstElement;
          } else if (firstElement && typeof firstElement === 'object' && '_hex' in firstElement) {
            handle = firstElement._hex;
          } else {
            handle = String(firstElement);
          }
        } else if (staticResult && typeof staticResult === 'object') {
          // Try to extract from various object formats
          if ('_hex' in staticResult) {
            handle = (staticResult as any)._hex;
          } else if ('value' in staticResult) {
            handle = String((staticResult as any).value);
          } else if ('toString' in staticResult && typeof (staticResult as any).toString === 'function') {
            handle = (staticResult as any).toString();
          } else {
            // Try to get the first property value
            const entries = Object.entries(staticResult);
            if (entries.length > 0) {
              handle = String(entries[0][1]);
            } else {
              throw new Error(`Unexpected staticCall result format: ${typeof staticResult}`);
            }
          }
        } else {
          handle = String(staticResult);
        }
        
        if (!handle.startsWith('0x')) {
          handle = '0x' + handle;
        }
        
        if (handle.length !== 66 || !/^0x[0-9a-fA-F]{64}$/.test(handle)) {
          throw new Error(`Invalid handle format from calculateGoalProgress: ${handle}`);
        }
        
        console.log('[calculateGoalProgress] Extracted handle from staticCall:', handle);
        return handle;
      }
      
      // If it's an array, try to extract the first element
      if (Array.isArray(result) && result.length > 0) {
        const handle = result[0];
        if (typeof handle === 'string') {
          return handle;
        }
        if (handle && typeof handle === 'object' && '_hex' in handle) {
          return handle._hex;
        }
        return String(handle);
      }
      
      throw new Error(`Unexpected return type from calculateGoalProgress: ${typeof result}`);
    } catch (error) {
      console.error('[calculateGoalProgress] Error:', error);
      throw error;
    }
  }, [contract, contractWithSigner, ethersSigner]);

  const updateGoalStatus = useCallback(async (goalId: bigint, isActive: boolean) => {
    if (!contractWithSigner && !contract) {
      throw new Error("Contract not available");
    }
    if (!ethersSigner) {
      throw new Error("Signer not available");
    }

    const contractToUse = contractWithSigner || contract;
    const tx = await (contractToUse as any).updateGoalStatus(goalId, isActive);
    const receipt = await tx.wait();
    return receipt;
  }, [contract, contractWithSigner, ethersSigner]);

  const getAnalyticsBatch = useCallback(async (recordIds: bigint[]) => {
    const contractToUse = contractWithSigner || contract;
    if (!contractToUse) {
      throw new Error("Contract not available");
    }
    if (!ethersSigner) {
      throw new Error("Signer not available for getAnalyticsBatch");
    }

    const recordIdsArray: bigint[] = Array.from(recordIds, id => BigInt(id.toString()));
    
    try {
      const result = await contractToUse.getAnalyticsBatch(recordIdsArray);
      
      if (typeof result === 'object' && 'hash' in result && 'wait' in result) {
        await result.wait();
        await new Promise(resolve => setTimeout(resolve, 500));
        
        const staticResult = await contractToUse.getAnalyticsBatch.staticCall(recordIdsArray);
        return staticResult;
      }
      
      return result;
    } catch (error) {
      console.error('[getAnalyticsBatch] Error:', error);
      throw error;
    }
  }, [contract, contractWithSigner, ethersSigner]);

  return {
    contract,
    contractAddress,
    addTimeRecord,
    updateTimeRecord,
    deleteTimeRecord,
    decryptValue,
    getUserRecords,
    getTimeRecord,
    getTimeRecordsByDateRange,
    calculateTotalTime,
    calculatePercentage,
    calculateCategoryTime,
    calculateEfficiencyScore,
    getAnalyticsBatch,
    createGoal,
    getUserGoals,
    getGoal,
    calculateGoalProgress,
    updateGoalStatus,
    isReady: !!contract && !!instance && !!ethersSigner,
  };
}
