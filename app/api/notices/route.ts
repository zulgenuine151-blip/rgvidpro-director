import { NextResponse } from "next/server";
import { currentOwner } from "@/lib/userkey";
import { take } from "@/lib/notices";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Notis potongan kredit Swdbot terkini untuk pengguna ini
export async function GET() {
  return NextResponse.json({ notices: take(currentOwner()) });
}
