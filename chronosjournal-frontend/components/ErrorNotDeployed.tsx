export function errorNotDeployed(chainId: number | undefined) {
  return (
    <div className="grid w-full gap-4 mx-auto font-semibold">
      <div className="col-span-full mx-4">
        <p className="text-2xl leading-relaxed">
          <span className="font-mono bg-red-500 text-white px-2 py-1 rounded">Error</span>:{" "}
          <span className="font-mono bg-card px-2 py-1 rounded">ChronosJournal.sol</span> Contract
          Not Deployed on{" "}
          <span className="font-mono bg-card px-2 py-1 rounded">chainId={chainId}</span>{" "}
          {chainId === 11155111 ? "(Sepolia)" : chainId === 31337 ? "(Hardhat)" : ""} or Deployment Address Missing.
        </p>
        <p className="text-lg leading-relaxed mt-4">
          To deploy <span className="font-mono bg-card px-2 py-1 rounded">ChronosJournal.sol</span>, run:
        </p>
        <p className="font-mono text-lg leading-relaxed bg-black text-white p-4 mt-4 rounded">
          <span className="opacity-50 italic text-red-500">
            # from fhevm-hardhat-template directory
          </span>
          <br />
          npx hardhat deploy --network{" "}
          {chainId === 11155111 ? "sepolia" : "localhost"}
        </p>
      </div>
    </div>
  );
}
