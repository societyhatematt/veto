import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Veto vault — rules, buys, and refusals",
};

export default function VaultLayout({ children }: { children: React.ReactNode }) {
  return children;
}
