import { useConnection, useSwitchChain } from "wagmi";
import { chainNames, type ChainId } from "../config";
import { deployments } from "../contracts";
import { errorMessage } from "../lib/errors";

/** Shows the current network, or a "Switch" button when the wallet is on an unsupported one. */
export function NetworkBadge() {
  const { chainId, isConnected } = useConnection();
  const switchChain = useSwitchChain();
  if (!isConnected || !chainId) return null;

  if (deployments[chainId]) return <span className="badge network">{chainNames[chainId] ?? `Chain ${chainId}`}</span>;

  const supported = Object.keys(deployments).map(Number);
  return (
    <span className="row">
      <span className="badge wrong">Wrong network</span>
      {supported.map((id) => (
        <button key={id} className="secondary" onClick={() => switchChain.mutate({ chainId: id as ChainId })}>
          Switch to {chainNames[id] ?? id}
        </button>
      ))}
      {switchChain.error && <span className="error small">{errorMessage(switchChain.error)}</span>}
    </span>
  );
}
