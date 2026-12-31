import { NextResponse } from "next/server";
import { readProof } from "@/lib/proof";

export async function GET() {
  const proof = await readProof();
  return NextResponse.json(proof);
}
