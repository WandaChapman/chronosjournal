import { expect } from "chai";
import { ethers, deployments, fhevm } from "hardhat";
import type { ChronosJournal } from "../types";
import { FhevmType } from "@fhevm/hardhat-plugin";

describe("ChronosJournal", function () {
  let chronosJournal: ChronosJournal;
  let deployer: any;
  let user1: any;

  beforeEach(async function () {
    await deployments.fixture(["ChronosJournal"]);
    const signers = await ethers.getSigners();
    deployer = signers[0];
    user1 = signers[1];

    const chronosJournalDeployment = await deployments.get("ChronosJournal");
    chronosJournal = (await ethers.getContractAt(
      "ChronosJournal",
      chronosJournalDeployment.address
    )) as unknown as ChronosJournal;

    await fhevm.initializeCLIApi();
  });

  describe("Deployment", function () {
    it("Should deploy with correct address", async function () {
      expect(chronosJournal.target).to.not.equal(ethers.ZeroAddress);
      expect(chronosJournal.target).to.be.a("string");
    });
  });

  describe("Add Time Record", function () {
    it("Should add a time record", async function () {
      const duration = 60; // 60 minutes
      const category = 1; // Work

      const encryptedInput = await fhevm
        .createEncryptedInput(chronosJournal.target as string, deployer.address)
        .add32(duration)
        .add8(category)
        .encrypt();

      const tx = await chronosJournal
        .connect(deployer)
        .addTimeRecord(
          encryptedInput.handles[0],
          encryptedInput.handles[1],
          [],
          encryptedInput.inputProof
        );

      await tx.wait();

      // Verify record was added
      const userRecords = await chronosJournal.getUserRecords(deployer.address);
      expect(userRecords.length).to.equal(1);
    });
  });

  describe("Calculate Total Time", function () {
    it("Should calculate total time from records", async function () {
      // Add multiple records
      const durations = [30, 60, 90]; // minutes
      const category = 1; // Work

      for (const duration of durations) {
        const encryptedInput = await fhevm
          .createEncryptedInput(chronosJournal.target as string, deployer.address)
          .add32(duration)
          .add8(category)
          .encrypt();

        await (
          await chronosJournal
            .connect(deployer)
            .addTimeRecord(
              encryptedInput.handles[0],
              encryptedInput.handles[1],
              [],
              encryptedInput.inputProof
            )
        ).wait();
      }

      // Get user records
      const userRecords = await chronosJournal.getUserRecords(deployer.address);

      // Calculate total time (encrypted) - create writable copy
      const tx = await chronosJournal.calculateTotalTime([...userRecords]);
      await tx.wait();
      
      // Get the handle via staticCall
      const totalTimeHandle = await chronosJournal.calculateTotalTime.staticCall([...userRecords]);
      
      // Decrypt to verify
      const decryptedTotal = await fhevm.userDecryptEuint(
        FhevmType.euint32,
        totalTimeHandle,
        chronosJournal.target as string,
        deployer
      );

      expect(decryptedTotal).to.equal(180); // 30 + 60 + 90
    });
  });
});
