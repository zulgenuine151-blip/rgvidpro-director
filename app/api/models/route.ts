import { NextResponse } from "next/server";
import { videoModels } from "@/lib/swdbot";

export const dynamic = "force-dynamic";

export async function GET() {
  try { return NextResponse.json(await videoModels()); }
  catch (e: any) { return NextResponse.json({ error: e.message }, { status: 502 }); }
}
