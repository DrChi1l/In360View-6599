import { pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { profiles } from "./auth-schema";
const time=(name:string)=>timestamp(name,{withTimezone:true,mode:"date"});

export const nativeBillingTestReceipts=pgTable("native_billing_test_receipts",{
  provider:text("provider").notNull(),
  purchaseKey:text("purchase_key").notNull(),
  ownerId:uuid("owner_id").notNull().references(()=>profiles.id,{onDelete:"cascade"}),
  productId:text("product_id").notNull(),
  validUntil:time("valid_until").notNull(),
  verifiedAt:time("verified_at").notNull(),
}, t=>[primaryKey({columns:[t.provider,t.purchaseKey]})]);
