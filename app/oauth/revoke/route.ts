import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Token ditandatangani, tidak disimpan: membuang connector di aplikasi MCP menghentikan akses.
export function POST() { return NextResponse.json({ ok: true }); }
