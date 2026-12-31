export const OKLINK_TX = "https://www.oklink.com/xlayer/tx/";
export const OKLINK_ADDRESS = "https://www.oklink.com/xlayer/address/";
export const OKX_TX = "https://www.okx.com/web3/explorer/xlayer/tx/";
export const OKX_ADDRESS = "https://www.okx.com/web3/explorer/xlayer/address/";

export function oklinkTx(hash: string): string {
  return `${OKLINK_TX}${hash}`;
}

export function okxTx(hash: string): string {
  return `${OKX_TX}${hash}`;
}

export function oklinkAddress(address: string): string {
  return `${OKLINK_ADDRESS}${address}`;
}

export function okxAddress(address: string): string {
  return `${OKX_ADDRESS}${address}`;
}

export function txLinks(hash: string): { oklink: string; fallback: string } {
  return { oklink: oklinkTx(hash), fallback: okxTx(hash) };
}

export function formatTxReply(summary: string, hash: string): string {
  const links = txLinks(hash);
  return `${summary}\n${links.oklink}\nFallback: ${links.fallback}`;
}
