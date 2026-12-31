import { NextResponse } from "next/server";
import { readProof } from "@/lib/proof";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const proof = await readProof();
  return NextResponse.json(proof, {
    headers: proof.live
      ? {
          "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=60",
          "Vercel-CDN-Cache-Control": "public, s-maxage=60, stale-while-revalidate=60",
        }
      : { "Cache-Control": "no-store" },
  });
}
