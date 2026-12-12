// Stopgap until the admin screens (roadmap M4): approve / deactivate a business.
// Usage: node --env-file=.env.local scripts/set-business-status.mjs <businessId> <alive|pending|inactive|suspended>
//        node --env-file=.env.local scripts/set-business-status.mjs --pending   (list businesses waiting for review)
import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL);
const [arg, status] = process.argv.slice(2);

if (arg === "--pending") {
  const rows = await sql`
    SELECT v.v_id, v.brandname, c.title AS category, v.city, to_char(v.created_at, 'YYYY-MM-DD') AS created
    FROM vendors v LEFT JOIN category c ON c.id = v.cat_id WHERE v.status = 'pending' ORDER BY v.created_at`;
  console.table(rows);
  process.exit(0);
}

const id = Number(arg);
if (!Number.isInteger(id) || !["alive", "pending", "inactive", "suspended"].includes(status)) {
  console.error("Usage: set-business-status.mjs <businessId> <alive|pending|inactive|suspended>  |  --pending");
  process.exit(1);
}
const [row] = await sql`SELECT brandname, status FROM vendors WHERE v_id = ${id}`;
if (!row) {
  console.error(`No business with id ${id}`);
  process.exit(1);
}
await sql.transaction([
  sql`UPDATE vendors SET status = ${status} WHERE v_id = ${id}`,
  sql`INSERT INTO audit_log (actor_id, actor_type, vendor_id, action, entity, entity_id, before, after)
      VALUES ('script:set-business-status', 'system', ${id}, 'business.status', 'vendor', ${String(id)},
              ${JSON.stringify({ status: row.status })}::jsonb, ${JSON.stringify({ status })}::jsonb)`,
]);
console.log(`${row.brandname.trim()} (#${id}): ${row.status} → ${status}`);
