# ChronosJournal

ChronosJournal leverages FHEVM to enable encrypted time tracking with on-chain analytics. Users record activities—work, study, rest—while all data remains encrypted using euint32 and euint8 types throughout. The platform performs calculations including total duration, category breakdown, and efficiency scoring entirely on encrypted data. Decryption occurs locally only when users request their insights, preserving complete data privacy. With goal management features and batch operations optimized for minimal signatures, ChronosJournal demonstrates practical FHEVM applications for real-world privacy scenarios.

## Project Structure

```
chronosjournal/
├── fhevm-hardhat-template/    # Smart contracts and Hardhat setup
├── chronosjournal-frontend/   # Next.js frontend application
└── README.md                  # This file
```

## Features

- **Privacy-Preserving Time Tracking**: All time records are encrypted using FHEVM
- **Encrypted Analytics**: Calculate total time, category breakdown, and efficiency scores on encrypted data
- **Goal Management**: Set and track encrypted time goals
- **Batch Operations**: Optimized batch calculations to minimize user signatures
- **Static Export**: Frontend built as static site for easy deployment

## Tech Stack

### Smart Contracts
- Solidity 0.8.27
- FHEVM v0.9.1
- Hardhat 2.26.0

### Frontend
- Next.js 15 (Static Export)
- React 19
- TypeScript
- TailwindCSS
- ethers.js v6
- FHEVM Relayer SDK / Mock Utils

## Quick Start

### Prerequisites

- Node.js 20+
- npm or yarn
- MetaMask or compatible Web3 wallet

### Smart Contracts

1. Navigate to the contracts directory:
   ```bash
   cd fhevm-hardhat-template
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Set up environment variables:
   ```bash
   npx hardhat vars set MNEMONIC
   npx hardhat vars set INFURA_API_KEY
   ```

4. Compile contracts:
   ```bash
   npm run compile
   ```

5. Run tests:
   ```bash
   npm run test
   ```

6. Deploy to local network:
   ```bash
   npx hardhat node
   npx hardhat deploy --network localhost
   ```

7. Deploy to Sepolia:
   ```bash
   npx hardhat deploy --network sepolia
   ```

### Frontend

1. Navigate to the frontend directory:
   ```bash
   cd chronosjournal-frontend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Generate ABI and contract addresses:
   ```bash
   npm run genabi
   ```

4. Run development server (with mock FHEVM):
   ```bash
   npm run dev:mock
   ```

5. Run development server (with real Relayer):
   ```bash
   npm run dev
   ```

6. Build for production:
   ```bash
   npm run build
   ```

## Deployment

### Smart Contracts

The contract is deployed on Sepolia testnet:
- **Contract Address**: `0x3659618C4aa73e307E2afa188a9c2982A5F2DF8C`

### Frontend

The frontend is deployed on Vercel:
- **Production URL**: `https://cjapp-x7k9m2p4q8w3r5t6y.vercel.app`

## Contract Functions

### Time Records
- `addTimeRecord`: Add a new encrypted time record
- `updateTimeRecord`: Update an existing record
- `deleteTimeRecord`: Delete a record
- `getUserRecords`: Get all records for a user

### Analytics
- `calculateTotalTime`: Calculate total time for selected records
- `calculateCategoryTime`: Calculate time by category
- `calculateEfficiencyScore`: Calculate efficiency score
- `getAnalyticsBatch`: Batch operation for all analytics (optimized for single signature)

### Goals
- `createGoal`: Create a new time goal
- `updateGoalStatus`: Activate/deactivate a goal
- `calculateGoalProgress`: Calculate progress towards a goal
- `getUserGoals`: Get all goals for a user

## Development

### Local Development with Mock FHEVM

Use `dev:mock` script for local development with a mock FHEVM instance. This requires a local Hardhat node running.

### Testing on Sepolia

1. Deploy contracts to Sepolia
2. Update contract addresses in `chronosjournal-frontend/abi/ChronosJournalAddresses.ts`
3. Use `dev` script with MetaMask connected to Sepolia
4. The frontend will automatically use the real FHEVM Relayer SDK

## License

This project is licensed under the BSD-3-Clause-Clear License.

