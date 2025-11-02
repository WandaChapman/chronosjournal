import { execSync } from "child_process";
import * as fs from "fs";
import * as path from "path";

const CONTRACT_NAME = "ChronosJournal";

// Relative path to fhevm-hardhat-template from chronosjournal-frontend
const rel = "../fhevm-hardhat-template";

const outdir = path.resolve("./abi");

if (!fs.existsSync(outdir)) {
  fs.mkdirSync(outdir, { recursive: true });
}

const dir = path.resolve(rel);
const dirname = path.basename(dir);

const line =
  "\n===================================================================\n";

// Check if ABI files already exist (useful for CI/CD environments like Vercel)
const existingABIFile = path.join(outdir, `${CONTRACT_NAME}ABI.ts`);
const existingAddressesFile = path.join(outdir, `${CONTRACT_NAME}Addresses.ts`);

if (!fs.existsSync(dir)) {
  // If directory doesn't exist but ABI files exist, skip generation
  if (fs.existsSync(existingABIFile) && fs.existsSync(existingAddressesFile)) {
    console.log(`Skipping genabi: ${rel} not found but ABI files already exist.`);
    console.log(`Using existing files: ${existingABIFile}, ${existingAddressesFile}`);
    process.exit(0);
  }
  console.error(
    `${line}Unable to locate ${rel}. Expecting <root>/${dirname}\nABI files not found. Please run 'npm run genabi' locally first.${line}`
  );
  process.exit(1);
}

const deploymentsDir = path.join(dir, "deployments");

function readDeployment(chainName, chainId, contractName, optional) {
  const chainDeploymentDir = path.join(deploymentsDir, chainName);

  if (!fs.existsSync(chainDeploymentDir)) {
    if (!optional) {
      console.error(
        `${line}Unable to locate '${chainDeploymentDir}' directory.\n\n1. Goto '${dirname}' directory\n2. Run 'npx hardhat deploy --network ${chainName}'.${line}`
      );
      process.exit(1);
    }
    return undefined;
  }

  const deploymentFile = path.join(chainDeploymentDir, `${contractName}.json`);
  if (!fs.existsSync(deploymentFile)) {
    if (!optional) {
      console.error(
        `${line}Deployment file not found: ${deploymentFile}\n\n1. Goto '${dirname}' directory\n2. Run 'npx hardhat deploy --network ${chainName}'.${line}`
      );
      process.exit(1);
    }
    return undefined;
  }

  const jsonString = fs.readFileSync(deploymentFile, "utf-8");
  const obj = JSON.parse(jsonString);
  obj.chainId = chainId;

  return obj;
}

// Read deployments
const deployLocalhost = readDeployment("localhost", 31337, CONTRACT_NAME, false);
const deploySepolia = readDeployment("sepolia", 11155111, CONTRACT_NAME, true);

let sepoliaAddress = "0x0000000000000000000000000000000000000000";
if (deploySepolia) {
  sepoliaAddress = deploySepolia.address;
  // Verify ABI consistency
  if (JSON.stringify(deployLocalhost.abi) !== JSON.stringify(deploySepolia.abi)) {
    console.error(
      `${line}Deployments on localhost and Sepolia have different ABIs. Please re-deploy contracts on both networks.${line}`
    );
    process.exit(1);
  }
}

const tsCode = `
/*
  This file is auto-generated.
  Command: 'npm run genabi'
*/
export const ${CONTRACT_NAME}ABI = ${JSON.stringify({ abi: deployLocalhost.abi }, null, 2)} as const;
`;

const tsAddresses = `
/*
  This file is auto-generated.
  Command: 'npm run genabi'
*/
export const ${CONTRACT_NAME}Addresses = { 
  "11155111": { address: "${sepoliaAddress}", chainId: 11155111, chainName: "sepolia" },
  "31337": { address: "${deployLocalhost.address}", chainId: 31337, chainName: "hardhat" },
};
`;

console.log(`Generated ${path.join(outdir, `${CONTRACT_NAME}ABI.ts`)}`);
console.log(`Generated ${path.join(outdir, `${CONTRACT_NAME}Addresses.ts`)}`);

fs.writeFileSync(path.join(outdir, `${CONTRACT_NAME}ABI.ts`), tsCode, "utf-8");
fs.writeFileSync(
  path.join(outdir, `${CONTRACT_NAME}Addresses.ts`),
  tsAddresses,
  "utf-8"
);
