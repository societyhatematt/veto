import deployments from "@/config/deployments.json";

export const CHAIN_ID = 196;
export const RPC_URL = process.env.XLAYER_RPC_URL?.trim() || deployments.rpcUrl || "https://rpc.xlayer.tech";
export const EXPLORER = "https://web3.okx.com/explorer/x-layer";
export const ROUTER = "0x182a927119d56008d921126764bf884221b10f59";
export const WOKB = "0xe538905cf8410324e03A5A23C1c177a474D59b2b";
export const V2_FACTORY = "0xDf38F24fE153761634Be942F9d859f3DBA857E95";
export const ML_DSA_PRECOMPILE = "0x786c617965720000000000000000000000000100";
export const DEAD = "0x000000000000000000000000000000000000dEaD";

export function factoryAddress(): string | null {
  const fromEnv = process.env.VETO_FACTORY_ADDRESS?.trim();
  if (fromEnv && /^0x[0-9a-fA-F]{40}$/.test(fromEnv)) return fromEnv;
  const fromFile = deployments.factory;
  if (typeof fromFile === "string" && /^0x[0-9a-fA-F]{40}$/.test(fromFile)) return fromFile;
  return null;
}

export function deployBlock(): number | null {
  const raw = process.env.VETO_DEPLOY_BLOCK?.trim();
  if (raw && /^\d+$/.test(raw)) return Number(raw);
  return typeof deployments.deployBlock === "number" ? deployments.deployBlock : null;
}

export function feeBps(): number {
  const raw = process.env.FEE_BPS?.trim();
  if (raw && /^\d+$/.test(raw)) return Number(raw);
  return deployments.feeBps ?? 30;
}

export function isDemoMode(): boolean {
  return factoryAddress() === null;
}

export function explorerTx(hash: string): string {
  return `https://www.okx.com/web3/explorer/xlayer/tx/${hash}`;
}

export function explorerAddress(address: string): string {
  return `https://www.okx.com/web3/explorer/xlayer/address/${address}`;
}

export function oklinkTx(hash: string): string {
  return `https://www.oklink.com/xlayer/tx/${hash}`;
}

export function oklinkAddress(address: string): string {
  return `https://www.oklink.com/xlayer/address/${address}`;
}

export function demoVaultAddress(): string | null {
  const value = process.env.DEMO_VAULT_ADDRESS?.trim() ?? "";
  if (/^0x[0-9a-fA-F]{40}$/.test(value)) return value;
  const fromFile = (deployments as { demoVault?: string }).demoVault;
  if (typeof fromFile === "string" && /^0x[0-9a-fA-F]{40}$/.test(fromFile)) return fromFile;
  return null;
}

