"use client";

import Link from "next/link";
import { WalletConnect } from "@/components/WalletConnect";

export default function HomePage() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[80vh] space-y-12">
      {/* Hero Section */}
      <div className="text-center space-y-6 max-w-4xl">
        <h1 className="text-5xl font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
          ChronosJournal
        </h1>
        <p className="text-2xl text-muted-foreground">
          Privacy-Preserving Time Tracking
        </p>
        <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
          Track your time in complete privacy. Analyze efficiency with encrypted data.
          All your time data is encrypted on-chain using FHEVM.
        </p>
        
        <div className="pt-6">
          <WalletConnect />
        </div>
      </div>

      {/* Features */}
      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 w-full max-w-6xl mt-16">
        <FeatureCard
          icon="🔒"
          title="Fully Encrypted"
          description="All time data encrypted on-chain"
        />
        <FeatureCard
          icon="📊"
          title="Encrypted Analytics"
          description="Privacy-preserving efficiency analysis"
        />
        <FeatureCard
          icon="🎯"
          title="Goal Tracking"
          description="Set and track encrypted time goals"
        />
        <FeatureCard
          icon="👥"
          title="Team Support"
          description="Secure team time statistics"
        />
      </div>

      {/* Tech Info */}
      <div className="mt-16 text-center space-y-4 text-sm text-muted-foreground">
        <p>
          Built with <strong>FHEVM</strong> - Fully Homomorphic Encryption for Ethereum
        </p>
        <p>
          Supported Networks: <strong>Sepolia Testnet</strong> | <strong>Localhost (Hardhat)</strong>
        </p>
      </div>

      {/* CTA */}
      <div className="mt-8">
        <Link
          href="/dashboard"
          className="inline-flex items-center px-8 py-3 rounded-lg bg-primary text-primary-foreground font-medium hover:bg-primary/90 transition-colors"
        >
          Enter Dashboard
        </Link>
      </div>
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: string;
  title: string;
  description: string;
}) {
  return (
    <div className="p-6 rounded-lg border border-border bg-card shadow-sm hover:shadow-md transition-shadow">
      <div className="text-4xl mb-4">{icon}</div>
      <h3 className="text-xl font-semibold mb-2">{title}</h3>
      <p className="text-muted-foreground">{description}</p>
    </div>
  );
}
