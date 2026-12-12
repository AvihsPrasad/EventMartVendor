import "server-only";
import { sql } from "./db";

export type ActorType = "vendor_user" | "customer" | "admin" | "system";

/** Query for an audit_log row. Return it inside the same sql.transaction([...]) as the change it records. */
export function auditQuery(a: {
  actor: string; // vendor_users.id for vendor actions (VendorContext.actorId)
  actorType?: ActorType;
  vendorId: number;
  action: string;
  entity: string;
  entityId?: string | number | null;
  before?: unknown;
  after?: unknown;
}) {
  return sql`
    INSERT INTO audit_log (actor_id, actor_type, vendor_id, action, entity, entity_id, before, after)
    VALUES (${a.actor}, ${a.actorType ?? "vendor_user"}, ${a.vendorId}, ${a.action}, ${a.entity},
            ${a.entityId === undefined || a.entityId === null ? null : String(a.entityId)},
            ${a.before === undefined ? null : JSON.stringify(a.before)}::jsonb,
            ${a.after === undefined ? null : JSON.stringify(a.after)}::jsonb)`;
}
