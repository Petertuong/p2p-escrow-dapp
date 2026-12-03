import { useConnect, useConnection, useConnectors, useDisconnect } from "wagmi";
import { shortAddr } from "../lib/format";
import { errorMessage } from "../lib/errors";

export function ConnectButton() {
  const { address, isConnected } = useConnection();
  const connectors = useConnectors();
  const connect = useConnect();
  const disconnect = useDisconnect();

  if (isConnected) {
    return (
      <div className="row">
        <span className="mono" title={address}>
          {shortAddr(address)}
        </span>
        <button className="secondary" onClick={() => disconnect.mutate()}>
          Disconnect
        </button>
      </div>
    );
  }

  if (typeof window !== "undefined" && !("ethereum" in window)) {
    return (
      <a className="button" href="https://metamask.io/download/" target="_blank" rel="noreferrer">
        Install MetaMask
      </a>
    );
  }

  return (
    <div className="row">
      <button disabled={connect.isPending} onClick={() => connect.mutate({ connector: connectors[0] })}>
        {connect.isPending ? "Connecting…" : "Connect MetaMask"}
      </button>
      {connect.error && <span className="error small">{errorMessage(connect.error)}</span>}
    </div>
  );
}
