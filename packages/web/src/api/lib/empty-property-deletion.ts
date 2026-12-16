import {sql} from "drizzle-orm";
import type {db} from "../database";

type Reader = Pick<typeof db,"execute">;
type Property = {id:string; frontPhotoKey:string|null; frontPhotoThumbKey:string|null; agencyUserId:string|null};

// Older property IDs can belong to UUID-based booking and inventory tables.
// Do not allow physical deletion through this route for any legacy ID.
export const modernPropertyId = (id:string) => /^prp_[A-Za-z0-9]{8,40}$/.test(id);

export async function canDeleteEmptyProperty(db:Reader,property:Property){
  if(!modernPropertyId(property.id)||property.frontPhotoKey||property.frontPhotoThumbKey||property.agencyUserId)return false;
  // Fail closed on older deployments and local schemas without the guards.
  const [installed]=await db.execute<{ready:boolean}>(sql`
    SELECT count(*) FILTER (WHERE confdeltype='r' AND (
      (conname='reports_property_guard_fk' AND conrelid='public.reports'::regclass)
      OR (conname='photos_property_guard_fk' AND conrelid='public.photos'::regclass)
      OR (conname='scheduled_property_guard_fk' AND conrelid='public.scheduled_inspections'::regclass)
    ))=3
    AND count(DISTINCT conrelid) FILTER (WHERE conrelid IN (
      to_regclass('public.compliance_documents'),to_regclass('public.property_tenancies')
    ))=2 AS ready
    FROM pg_constraint
    WHERE contype='f' AND confrelid='public.properties'::regclass
  `);
  if(!installed?.ready)return false;
  // Do not limit checks to this owner's rows: links from another account,
  // cancelled diary entries, archived reports and legacy compliance data count.
  const id=property.id;
  const [state]=await db.execute<{empty:boolean}>(sql`
    SELECT NOT (
      EXISTS (SELECT 1 FROM public.reports WHERE property_id=${id})
      OR EXISTS (SELECT 1 FROM public.photos WHERE property_id=${id})
      OR EXISTS (SELECT 1 FROM public.scheduled_inspections WHERE property_id=${id})
      OR EXISTS (SELECT 1 FROM public.property_tenancies WHERE property_id=${id})
      OR EXISTS (SELECT 1 FROM public.compliance_documents WHERE property_id=${id})
    ) AS empty
  `);
  return state?.empty === true;
}
