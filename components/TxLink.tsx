import { okxTx, oklinkTx } from "@/lib/explorer";

export function TxLink({
  hash,
  summary,
}: {
  hash: string;
  summary: string;
}) {
  return (
    <span className="tx-link">
      <span className="small">{summary}</span>
      <span className="tx-links">
        <a href={oklinkTx(hash)} target="_blank" rel="noreferrer">
          OKLink {hash.slice(0, 8)}…{hash.slice(-4)} ↗
        </a>
        <a href={okxTx(hash)} target="_blank" rel="noreferrer">
          OKX explorer fallback ↗
        </a>
      </span>
    </span>
  );
}
