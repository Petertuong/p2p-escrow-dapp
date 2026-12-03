import { createConfig, http } from "wagmi";
import { foundry, sepolia } from "wagmi/chains";
import { injected } from "wagmi/connectors";

// Anvil (chain id 31337) for local development, Sepolia for the public testnet.
// Set VITE_SEPOLIA_RPC_URL in frontend/.env.local to use your own RPC (Alchemy/Infura);
// otherwise viem's default public Sepolia RPC is used.
export const config = createConfig({
  chains: [foundry, sepolia],
  connectors: [injected()], // MetaMask (or any browser wallet)
  transports: {
    [foundry.id]: http("http://127.0.0.1:8545"),
    [sepolia.id]: http(import.meta.env.VITE_SEPOLIA_RPC_URL || undefined),
  },
});

/** 31337 | 11155111 */
export type ChainId = (typeof config)["chains"][number]["id"];

export const chainNames: Record<number, string> = {
  [foundry.id]: "Anvil (local)",
  [sepolia.id]: "Sepolia",
};

export function explorerTx(chainId: number, hash: string): string | undefined {
  return chainId === sepolia.id ? `https://sepolia.etherscan.io/tx/${hash}` : undefined;
}

export function explorerAddress(chainId: number, address: string): string | undefined {
  return chainId === sepolia.id ? `https://sepolia.etherscan.io/address/${address}` : undefined;
}

// Lets wagmi hooks infer our chain ids and types everywhere.
declare module "wagmi" {
  interface Register {
    config: typeof config;
  }
}
