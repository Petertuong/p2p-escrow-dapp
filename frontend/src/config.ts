import { createConfig, fallback, http } from "wagmi";
import { foundry, sepolia } from "wagmi/chains";
import { injected } from "wagmi/connectors";

// Anvil (chain id 31337) for local development, Sepolia for the public testnet.
// Sepolia reads go to public RPCs that allow eth_getLogs over the whole deal history
// (Alchemy's free tier only allows 10 blocks, which would break the History panel).
// VITE_SEPOLIA_RPC_URL in frontend/.env.local overrides this.
export const config = createConfig({
  chains: [foundry, sepolia],
  connectors: [injected()], // MetaMask (or any browser wallet)
  transports: {
    [foundry.id]: http("http://127.0.0.1:8545"),
    [sepolia.id]: import.meta.env.VITE_SEPOLIA_RPC_URL
      ? http(import.meta.env.VITE_SEPOLIA_RPC_URL)
      : fallback([http("https://ethereum-sepolia-rpc.publicnode.com"), http()]), // http() = viem's default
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
