import { getVendorUser } from "@/lib/server/auth";
import { inbox, markAllRead } from "@/lib/server/inbox";

export const dynamic = "force-dynamic";

/** GET: the signed-in vendor user's bell (latest 30 across their businesses + unread count). */
export async function GET() {
  const me = await getVendorUser();
  if (!me) return Response.json({ error: "Signed out" }, { status: 401 });
  return Response.json(await inbox(me.id), { headers: { "Cache-Control": "no-store" } });
}

/** POST { action: "read_all" } */
export async function POST(req: Request) {
  const me = await getVendorUser();
  if (!me) return Response.json({ error: "Signed out" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { action?: string } | null;
  if (body?.action !== "read_all") return Response.json({ error: "Unsupported" }, { status: 400 });
  await markAllRead(me.id);
  return Response.json({ ok: true });
}
