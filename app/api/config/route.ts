import { NextResponse } from "next/server";
import { CHAIN_ID, EXPLORER, ROUTER, WOKB, factoryAddress, feeBps, isDemoMode, RPC_URL } from "@/lib/config";
import { storageMode } from "@/lib/db";

export async function GET() {
  return NextResponse.json({
    chainId: CHAIN_ID,
    rpcUrl: RPC_URL,
    explorer: EXPLORER,
    router: ROUTER,
    wokb: WOKB,
    factory: factoryAddress(),
    feeBps: feeBps(),
    demo: isDemoMode(),
    botConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim()),
    relayerConfigured: Boolean(process.env.RELAYER_PRIVATE_KEY?.trim()),
    verdictSignerConfigured: Boolean(process.env.VERDICT_SIGNER_PRIVATE_KEY?.trim()),
    storage: storageMode(),
  });
}
