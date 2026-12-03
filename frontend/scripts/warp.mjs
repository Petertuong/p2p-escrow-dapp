// Moves Anvil's clock forward so deadline features can be demoed without waiting.
// Usage: npm run warp -- 3d     (units: s, m, h, d; e.g. 90m, 2h, 7d)
const arg = process.argv[2] ?? "";
const match = arg.match(/^(\d+)([smhd])$/);
if (!match) {
  console.error("Usage: npm run warp -- <number><s|m|h|d>   e.g. npm run warp -- 3d");
  process.exit(1);
}
const seconds = Number(match[1]) * { s: 1, m: 60, h: 3600, d: 86400 }[match[2]];
const rpc = process.env.RPC_URL ?? "http://127.0.0.1:8545";

async function call(method, params = []) {
  const res = await fetch(rpc, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const json = await res.json();
  if (json.error) throw new Error(`${method}: ${json.error.message}`);
  return json.result;
}

try {
  const chainId = parseInt(await call("eth_chainId"), 16);
  if (chainId !== 31337) throw new Error(`Refusing to warp chain ${chainId}: this only works on Anvil (31337).`);
  await call("evm_increaseTime", [seconds]);
  await call("evm_mine"); // mine a block so the new time is visible
  const block = await call("eth_getBlockByNumber", ["latest", false]);
  console.log(`Warped ${arg}. Chain time is now ${new Date(parseInt(block.timestamp, 16) * 1000).toLocaleString()}`);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
