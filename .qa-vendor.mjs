import { createClerkClient } from "@clerk/backend";
import { neon } from "@neondatabase/serverless";
import { randomBytes } from "crypto";
import { writeFileSync, readFileSync } from "fs";
const S = process.argv[3];
const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
const sql = neon(process.env.DATABASE_URL);
if (process.argv[2] === "create") {
  const email = `biz-qa-${Date.now()}+clerk_test@example.com`;
  const password = "QaBiz!" + randomBytes(18).toString("base64url");
  const u = await clerk.users.createUser({ emailAddress: [email], password, firstName: "Ravi", lastName: "Vendor" });
  // Pending claim on an unowned demo business (exercises the same path the 12 legacy memberships use).
  const [v] = await sql`SELECT v_id, brandname FROM vendors v WHERE NOT EXISTS (SELECT 1 FROM vendor_members m WHERE m.vendor_id = v.v_id) ORDER BY v_id LIMIT 1`;
  await sql`INSERT INTO vendor_members (vendor_id, role, pending_email) VALUES (${v.v_id}, 'staff', ${email})`;
  writeFileSync(`${S}/qa-vendor.json`, JSON.stringify({ id: u.id, email, password, vendorId: v.v_id, vendorName: v.brandname.trim() }), { mode: 0o600 });
  console.log("created", u.id, "claim on", v.brandname.trim(), `(#${v.v_id})`);
} else {
  const q = JSON.parse(readFileSync(`${S}/qa-vendor.json`, "utf8"));
  const r = await sql.transaction([
    sql`DELETE FROM audit_log WHERE actor_type = 'vendor_user' AND actor_id IN (SELECT id::text FROM vendor_users WHERE clerk_id = ${q.id}) RETURNING id`,
    sql`DELETE FROM vendor_members WHERE vendor_id = ${q.vendorId} AND (lower(pending_email) = lower(${q.email}) OR vendor_user_id IN (SELECT id FROM vendor_users WHERE clerk_id = ${q.id})) RETURNING id`,
    sql`DELETE FROM vendor_users WHERE clerk_id = ${q.id} RETURNING id`,
  ]);
  await clerk.users.deleteUser(q.id);
  console.log("cleaned audit/members/vendor_users:", r.map((x) => x.length).join("/"), "and deleted Clerk user");
}
