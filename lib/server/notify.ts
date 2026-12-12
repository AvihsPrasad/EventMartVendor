import "server-only";
import { sql } from "./db";

// In-app notifications (the bell) for vendor users and admins. Same table and rules as
// ../EventMartAdmin/lib/notify.ts and ../newEMApple/lib/server/notify.ts.

export type Note = { kind: string; title: string; body?: string | null; link?: string | null; key?: string | null };

/** Never let a notification failure break the action that triggered it. */
async function safely(what: string, run: () => Promise<unknown>) {
  try {
    await run();
  } catch (e) {
    console.error(`Notification failed (${what}):`, e instanceof Error ? e.message : e);
  }
}

/** Members of a business: everyone, or only owners; optionally skipping the person who caused it. */
export const notifyVendor = (vendorId: number, n: Note, opts: { ownersOnly?: boolean; except?: number } = {}) =>
  safely(n.kind, () => sql`
    INSERT INTO notifications (recipient_type, recipient_id, vendor_id, kind, title, body, link, dedupe_key)
    SELECT 'vendor_user', m.vendor_user_id::text, ${vendorId}::int, ${n.kind}, ${n.title}, ${n.body ?? null}::text, ${n.link ?? null}::text, ${n.key ?? null}::text
    FROM vendor_members m
    WHERE m.vendor_id = ${vendorId}::int AND m.vendor_user_id IS NOT NULL
      AND (${!!opts.ownersOnly}::boolean = false OR m.role = 'owner')
      AND (${opts.except ?? null}::int IS NULL OR m.vendor_user_id <> ${opts.except ?? null}::int)
    ON CONFLICT (recipient_type, recipient_id, dedupe_key) DO NOTHING`);

/** Active admins (optionally only some roles). */
export const notifyAdmins = (n: Note, roles?: ("super_admin" | "admin" | "support")[]) =>
  safely(n.kind, () => sql`
    INSERT INTO notifications (recipient_type, recipient_id, kind, title, body, link, dedupe_key)
    SELECT 'admin', id, ${n.kind}, ${n.title}, ${n.body ?? null}::text, ${n.link ?? null}::text, ${n.key ?? null}::text
    FROM admin_users WHERE status = 'active' AND (${roles ?? null}::text[] IS NULL OR role = ANY(${roles ?? null}::text[]))
    ON CONFLICT (recipient_type, recipient_id, dedupe_key) DO NOTHING`);

/** V13: tell the business when a date has used up its daily capacity (non-hall bookings). */
export async function notifyIfDayFull(vendorId: number, date: string) {
  await safely("day-full", async () => {
    const [r] = (await sql`
      SELECT (SELECT count(*)::int FROM bookings WHERE vendor_id = ${vendorId} AND event_date = ${date}::date
                AND status = 'confirmed' AND hall_package_id IS NULL) AS n,
             daily_capacity AS cap, to_char(${date}::date, 'FMDD Mon YYYY') AS day
      FROM vendors WHERE v_id = ${vendorId}`) as { n: number; cap: number; day: string }[];
    if (r && r.n >= r.cap) {
      await notifyVendor(vendorId, {
        kind: "calendar.day_full",
        title: `${r.day} is now fully booked`,
        body: `${r.n} of ${r.cap} daily booking${r.cap === 1 ? "" : "s"} taken. Customers can’t book that date any more.`,
        link: `/calendar?view=day&date=${date}`,
        key: `day-full-${vendorId}-${date}`,
      });
    }
  });
}

const digestDone = new Set<string>();
/**
 * V3: once a day per business, a "today / tomorrow" summary when there are events. Created lazily when anyone from the
 * business opens the portal (no scheduler needed). Re-checked on each visit until it exists, so a booking made later
 * in the day still produces it.
 */
export async function ensureDailyDigest(vendorId: number, today: string) {
  const k = `${vendorId}-${today}`;
  if (digestDone.has(k)) return;
  if (digestDone.size > 5000) digestDone.clear();
  await safely("daily-digest", async () => {
    const [c] = (await sql`
      SELECT count(*) FILTER (WHERE event_date = ${today}::date)::int AS today,
             count(*) FILTER (WHERE event_date = ${today}::date + 1)::int AS tomorrow
      FROM bookings WHERE vendor_id = ${vendorId} AND status = 'confirmed'
        AND event_date BETWEEN ${today}::date AND ${today}::date + 1`) as { today: number; tomorrow: number }[];
    if (!c || (!c.today && !c.tomorrow)) return; // nothing yet: check again on the next visit
    const part = (n: number, when: string) => (n ? `${n} event${n === 1 ? "" : "s"} ${when}` : null);
    await notifyVendor(vendorId, {
      kind: "calendar.daily_digest",
      title: [part(c.today, "today"), part(c.tomorrow, "tomorrow")].filter(Boolean).join(" · "),
      body: "Check timings, guest counts and any balance to collect.",
      link: "/orders?tab=upcoming",
      key: `digest-${vendorId}-${today}`,
    });
    digestDone.add(k);
  });
}

// ---------------------------------------------------------------------------------------------------------
// Customer push (mirrors newEMApple/lib/server/push.ts): Expo push to the customer's devices, deduped through
// notification_log. Honours the customer's topic switches when CUSTOMER_CLERK_SECRET_KEY (the customer Clerk
// app's secret) is set; otherwise uses the defaults (bookings/payments/reminders on, offers off).

type PushCategory = "bookings" | "payments" | "reminders" | "offers";
const DEFAULT_ON: Record<PushCategory, boolean> = { bookings: true, payments: true, reminders: true, offers: false };
export type CustomerPush = { category: PushCategory; title: string; body: string; key: string; bookingId?: number };

async function wants(userId: string, category: PushCategory) {
  const secret = process.env.CUSTOMER_CLERK_SECRET_KEY;
  if (!secret) return DEFAULT_ON[category];
  try {
    const r = await fetch(`https://api.clerk.com/v1/users/${encodeURIComponent(userId)}`, { headers: { Authorization: `Bearer ${secret}` } });
    if (!r.ok) return DEFAULT_ON[category];
    const prefs = ((await r.json()) as { unsafe_metadata?: { notificationPrefs?: Partial<Record<PushCategory, boolean>> } }).unsafe_metadata?.notificationPrefs;
    return prefs?.[category] ?? DEFAULT_ON[category];
  } catch {
    return DEFAULT_ON[category];
  }
}

/** Tells super admins (at most once a day) that customer push is failing. Scenario A8. */
export const reportPushProblem = (detail: string) =>
  notifyAdmins(
    {
      kind: "system.push_failed",
      title: "Customer push notifications are failing",
      body: detail.slice(0, 300),
      key: `push-problem-${new Date().toISOString().slice(0, 10)}`,
    },
    ["super_admin"],
  );

export async function pushToCustomer(userId: string, msg: CustomerPush): Promise<number> {
  let sent = 0;
  await safely(msg.key, async () => {
    const [seen] = await sql`SELECT 1 FROM notification_log WHERE key = ${msg.key}`;
    if (seen || !(await wants(userId, msg.category))) return;
    const tokens = (await sql`SELECT token FROM push_tokens WHERE user_clerk_id = ${userId}`).map((r) => r.token as string);
    if (!tokens.length) return;
    const res = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(process.env.EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` } : {}),
      },
      body: JSON.stringify(
        tokens.map((to) => ({
          to,
          title: msg.title,
          body: msg.body,
          sound: "default",
          priority: "high",
          channelId: "default",
          data: { category: msg.category, ...(msg.bookingId ? { bookingId: msg.bookingId } : {}) },
        })),
      ),
    });
    if (!res.ok) {
      await reportPushProblem(`Expo push service answered HTTP ${res.status}.`);
      return;
    }
    const tickets = ((await res.json()) as { data?: { status: string; details?: { error?: string }; message?: string }[] }).data ?? [];
    const dead: string[] = [];
    const errors = new Set<string>();
    tickets.forEach((t, i) => {
      if (t.status === "ok") sent++;
      else if (t.details?.error === "DeviceNotRegistered") dead.push(tokens[i]);
      else errors.add(t.details?.error ?? t.message ?? "unknown");
    });
    if (dead.length) await sql`DELETE FROM push_tokens WHERE token = ANY(${dead})`;
    if (errors.size) {
      await reportPushProblem(
        errors.has("InvalidCredentials")
          ? "Push credentials are missing in Expo (InvalidCredentials). Upload the Android FCM key / iOS APNs key."
          : `Expo rejected some messages: ${[...errors].join(", ")}.`,
      );
    }
    if (sent) {
      await sql`INSERT INTO notification_log (key, user_clerk_id, category, title, tokens_sent)
                VALUES (${msg.key}, ${userId}, ${msg.category}, ${msg.title}, ${sent}) ON CONFLICT (key) DO NOTHING`;
    }
  });
  return sent;
}
