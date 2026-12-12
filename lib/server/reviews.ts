import "server-only";
import { sql } from "./db";

export const REVIEW_FILTERS = ["all", "unreplied", "replied"] as const;
export type ReviewFilter = (typeof REVIEW_FILTERS)[number];
export const REVIEW_SORTS = ["newest", "oldest", "highest", "lowest"] as const;
export type ReviewSort = (typeof REVIEW_SORTS)[number];
export const REVIEWS_PER_PAGE = 10;

export type ReviewSummary = {
  average: number | null;
  total: number;
  /** count per star, index 0 = 1 star … index 4 = 5 stars */
  stars: [number, number, number, number, number];
  replied: number;
  unreplied: number;
  hidden: number;
  last30: number;
};

export type ReviewRow = {
  id: number;
  rating: number;
  title: string | null;
  body: string | null;
  /** Public display name, "First L." — the same as customers see in the app. Never the email. */
  reviewer: string;
  createdAt: string;
  status: "published" | "hidden" | "pending";
  reply: string | null;
  repliedAt: string | null;
  repliedBy: string | null;
  booking: { ref: string; eventDate: string } | null;
};

/** Rating summary of one business. Average and stars use published reviews only (what customers see). */
export async function reviewSummary(vendorId: number): Promise<ReviewSummary> {
  const [r] = await sql`
    SELECT round(avg(rating) FILTER (WHERE status = 'published')::numeric, 1) AS average,
           count(*) FILTER (WHERE status = 'published')::int AS total,
           count(*) FILTER (WHERE status = 'published' AND rating = 1)::int AS s1,
           count(*) FILTER (WHERE status = 'published' AND rating = 2)::int AS s2,
           count(*) FILTER (WHERE status = 'published' AND rating = 3)::int AS s3,
           count(*) FILTER (WHERE status = 'published' AND rating = 4)::int AS s4,
           count(*) FILTER (WHERE status = 'published' AND rating = 5)::int AS s5,
           count(*) FILTER (WHERE status = 'published' AND vendor_reply IS NOT NULL)::int AS replied,
           count(*) FILTER (WHERE status = 'published' AND vendor_reply IS NULL)::int AS unreplied,
           count(*) FILTER (WHERE status = 'hidden')::int AS hidden,
           count(*) FILTER (WHERE status = 'published' AND created_at > now() - interval '30 days')::int AS last30
    FROM reviews WHERE vendor_id = ${vendorId}`;
  return {
    average: r.average === null ? null : Number(r.average),
    total: r.total,
    stars: [r.s1, r.s2, r.s3, r.s4, r.s5],
    replied: r.replied,
    unreplied: r.unreplied,
    hidden: r.hidden,
    last30: r.last30,
  };
}

/** One page of reviews for the vendor inbox (published + hidden-by-EventMart, never pending moderation). */
export async function listReviews(
  vendorId: number,
  o: { filter: ReviewFilter; rating: number | null; sort: ReviewSort; q: string; page: number },
): Promise<{ rows: ReviewRow[]; total: number }> {
  const like = o.q.trim() ? `%${o.q.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
  const offset = (Math.max(1, o.page) - 1) * REVIEWS_PER_PAGE;
  const rows = await sql`
    SELECT r.id, r.rating, r.title, r.body, r.status, r.vendor_reply,
           to_char(r.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI') AS created_at,
           to_char(r.vendor_replied_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI') AS replied_at,
           nullif(trim(concat_ws(' ', vu.firstname, vu.lastname)), '') AS replied_by,
           trim(coalesce(nullif(trim(u.firstname), ''), 'Guest') || ' ' || coalesce(left(nullif(trim(u.lastname), ''), 1) || '.', '')) AS reviewer,
           b.ref, to_char(b.event_date, 'YYYY-MM-DD') AS event_date,
           count(*) OVER ()::int AS total
    FROM reviews r
    JOIN users u ON u.clerk_id = r.user_clerk_id
    LEFT JOIN bookings b ON b.id = r.booking_id AND b.vendor_id = r.vendor_id
    LEFT JOIN vendor_users vu ON vu.id = r.vendor_replied_by
    WHERE r.vendor_id = ${vendorId}
      AND r.status IN ('published', 'hidden')
      AND (${o.filter} = 'all' OR (${o.filter} = 'unreplied' AND r.vendor_reply IS NULL AND r.status = 'published')
           OR (${o.filter} = 'replied' AND r.vendor_reply IS NOT NULL))
      AND (${o.rating}::int IS NULL OR r.rating = ${o.rating}::int)
      AND (${like}::text IS NULL OR r.title ILIKE ${like} OR r.body ILIKE ${like} OR u.firstname ILIKE ${like} OR b.ref ILIKE ${like})
    ORDER BY
      CASE WHEN ${o.sort} = 'highest' THEN r.rating END DESC NULLS LAST,
      CASE WHEN ${o.sort} = 'lowest' THEN r.rating END ASC NULLS LAST,
      CASE WHEN ${o.sort} = 'oldest' THEN r.created_at END ASC NULLS LAST,
      r.created_at DESC, r.id DESC
    LIMIT ${REVIEWS_PER_PAGE} OFFSET ${offset}`;
  return {
    total: rows[0]?.total ?? 0,
    rows: rows.map((r) => ({
      id: Number(r.id),
      rating: Number(r.rating),
      title: r.title ?? null,
      body: r.body ?? null,
      reviewer: String(r.reviewer),
      createdAt: String(r.created_at),
      status: r.status,
      reply: r.vendor_reply ?? null,
      repliedAt: r.replied_at ?? null,
      repliedBy: r.replied_by ?? null,
      booking: r.ref ? { ref: String(r.ref), eventDate: String(r.event_date) } : null,
    })),
  };
}
