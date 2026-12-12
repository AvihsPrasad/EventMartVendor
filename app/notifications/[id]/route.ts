import { NextResponse } from "next/server";
import { ACTIVE_VENDOR_COOKIE, getMemberships, getVendorUser } from "@/lib/server/auth";
import { openNotification } from "@/lib/server/inbox";

/**
 * Opening a notification: mark it read, switch to the business it is about (only if the user is a member),
 * then go to its link.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getVendorUser();
  if (!me) return NextResponse.redirect(new URL("/sign-in", req.url));
  const n = await openNotification(me.id, (await params).id);
  const target = n?.link && n.link.startsWith("/") && !n.link.startsWith("//") ? n.link : "/dashboard";
  const res = NextResponse.redirect(new URL(target, req.url));
  if (n?.vendorId && (await getMemberships(me.id)).some((m) => m.vendorId === n.vendorId)) {
    res.cookies.set(ACTIVE_VENDOR_COOKIE, String(n.vendorId), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 180,
    });
  }
  return res;
}
