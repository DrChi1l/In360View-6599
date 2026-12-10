import * as SQLite from "expo-sqlite";
import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import { Platform } from "react-native";
import { client } from "./api";
import { accessToken } from "./session";

const OWNER="in360view.offline.owner.v1", KEY="in360view.offline.key.v1", ENABLED="in360view.offline.enabled.v1";
const options={requireAuthentication:true,authenticationPrompt:"Unlock your offline inspections",keychainService:"in360view-offline-v1",keychainAccessible:SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY};
const MAX_AGE=7*86400000;
export const conditions=["excellent","good","fair","poor","damaged","na"] as const;
export const cleanliness=["clean","generally_clean","fair","poor","very_poor","na"] as const;
type Grade=typeof conditions[number]|null;
type Clean=typeof cleanliness[number]|null;
export type LocalItem={id:string;name:string;condition:Grade;cleanliness:Clean;description:string;notes:string};
export type LocalRoom={id:string;name:string;condition:Grade;cleanliness:Clean;notes:string;completed:boolean;items:LocalItem[]};
export type LocalDraft={id:string;address:string;type:string;reference:string;sourceUpdatedAt:string;downloadedAt:number;photoCounts?:Record<string,number>;uploadedPhotoIds?:string[];rooms:LocalRoom[]};
export type DraftRow={id:string;payload:string;dirty:number;savedAt:number};
export type Vault={owner:string;db:SQLite.SQLiteDatabase};
function nativeOnly(){if(Platform.OS!=="ios"&&Platform.OS!=="android")throw Error("Offline inspections require the native Android or iOS app.");}
async function open(key:string,owner:string):Promise<Vault>{
 if(!/^[a-f0-9]{64}$/.test(key)||!/^[-a-zA-Z0-9]+$/.test(owner))throw Error("Invalid offline vault credentials.");
 const db=await SQLite.openDatabaseAsync("in360view-offline-v1.db",{useNewConnection:true});
 try{
  const cipher=await db.getFirstAsync<{cipher_version:string}>("PRAGMA cipher_version");
  if(!cipher?.cipher_version)throw Error("Encrypted storage is unavailable. Install the native SQLCipher build, not Expo Go.");
  await db.execAsync("PRAGMA key = \"x'"+key+"'\";");
  await db.getFirstAsync("SELECT count(*) FROM sqlite_master");
  await db.execAsync("CREATE TABLE IF NOT EXISTS drafts (id TEXT PRIMARY KEY, owner TEXT NOT NULL, payload TEXT NOT NULL, dirty INTEGER NOT NULL DEFAULT 0, savedAt INTEGER NOT NULL);");
  await db.execAsync(`CREATE TABLE IF NOT EXISTS offline_photos (
    id TEXT PRIMARY KEY, owner TEXT NOT NULL, reportId TEXT NOT NULL, roomId TEXT, itemId TEXT,
    width INTEGER NOT NULL, height INTEGER NOT NULL, caption TEXT NOT NULL, capturedAt INTEGER NOT NULL,
    byteSize INTEGER NOT NULL, image BLOB NOT NULL, thumbnail BLOB NOT NULL, storageKey TEXT, thumbKey TEXT, synced INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS offline_photos_owner_report ON offline_photos(owner,reportId);`);
  const hasSyncedColumn=async()=> (await db.getAllAsync<{name:string}>("PRAGMA table_info(offline_photos)")).some(c=>c.name==="synced");
  if(!await hasSyncedColumn()){
   try{await db.execAsync("ALTER TABLE offline_photos ADD COLUMN synced INTEGER NOT NULL DEFAULT 0");}
   catch(error){if(!await hasSyncedColumn())throw error;}
  }
  return {owner,db};
 }catch(e){await db.closeAsync().catch(()=>{});throw e;}
}
export async function enableVault(owner:string):Promise<Vault>{
 nativeOnly();
 if(!accessToken())throw Error("Sign in online before preparing offline inspections.");
 const me=await client.account.me();
 if(!me||me.id!==owner||me.disabled||!["clerk","admin"].includes(me.role))throw Error("Offline clerk access is not available for this account.");
 if(!SecureStore.canUseBiometricAuthentication())throw Error("Set up device biometrics before enabling offline inspections.");
 const existing=await SecureStore.getItemAsync(OWNER);
 if(existing&&existing!==owner)throw Error("This device contains another account's offline vault. Do not delete unsynchronised drafts; contact support.");
 let key:string|null;
 if(existing){key=await SecureStore.getItemAsync(KEY,options);if(!key)throw Error("The offline encryption key is unavailable. Do not reset the app.");}
 else{
  key=Array.from(await Crypto.getRandomBytesAsync(32),b=>b.toString(16).padStart(2,"0")).join("");
  await SecureStore.setItemAsync(KEY,key,options);
  await SecureStore.setItemAsync(OWNER,owner);
 }
 const vault=await open(key,owner);
 try{await SecureStore.setItemAsync(ENABLED,JSON.stringify({owner,until:Date.now()+MAX_AGE}));return vault;}
 catch(e){await vault.db.closeAsync().catch(()=>{});throw e;}
}
export async function unlockVault():Promise<Vault>{
 nativeOnly();
 const raw=await SecureStore.getItemAsync(ENABLED);
 if(!raw)throw Error("Sign in online and enable offline inspections on this device first.");
 const grant=JSON.parse(raw);
 if(typeof grant.owner!=="string"||!Number.isFinite(grant.until)||grant.until<Date.now())throw Error("Offline access has expired. Reconnect and sign in again; saved drafts are retained.");
 if(await SecureStore.getItemAsync(OWNER)!==grant.owner)throw Error("Offline account mismatch.");
 const key=await SecureStore.getItemAsync(KEY,options);
 if(!key)throw Error("Offline key unavailable. Do not delete the app.");
 return open(key,grant.owner);
}
export async function disableOfflineUnlock(){if(Platform.OS==="android"||Platform.OS==="ios")await SecureStore.deleteItemAsync(ENABLED);}
export async function listDrafts(v:Vault){return v.db.getAllAsync<DraftRow>("SELECT id,payload,dirty,savedAt FROM drafts WHERE owner=? ORDER BY savedAt DESC",v.owner);}
export async function saveDraft(v:Vault,draft:LocalDraft){
 const r=await v.db.runAsync("UPDATE drafts SET payload=?,dirty=1,savedAt=? WHERE id=? AND owner=?",JSON.stringify(draft),Date.now(),draft.id,v.owner);
 if(r.changes!==1)throw Error("Draft not found. Changes were not saved.");
}
export async function downloadDraft(v:Vault,id:string){
 if(!accessToken())throw Error("Reconnect and sign in to download a report.");
 const me=await client.account.me();if(!me||me.id!==v.owner||me.disabled||!["clerk","admin"].includes(me.role))throw Error("Account mismatch.");
 const [d,evidence]=await Promise.all([client.reports.get({id}),client.photos.offlineState({reportId:id})]);
 if(d.report.lockedAt||d.report.status!=="draft")throw Error("Only unsigned draft inspections may be prepared offline.");
 const grade=(s:string|null):Grade=>conditions.includes(s as NonNullable<Grade>)?s as Grade:null;
 const clean=(s:string|null):Clean=>cleanliness.includes(s as NonNullable<Clean>)?s as Clean:null;
 const photoCounts:Record<string,number>={};
 for(const p of d.photos)if(p.itemId)photoCounts[p.itemId]=(photoCounts[p.itemId]??0)+1;
 const draft:LocalDraft={id,address:[d.property.addressLine1,d.property.postcode].filter(Boolean).join(", "),type:d.report.type,reference:d.report.reference??id,sourceUpdatedAt:new Date(d.report.updatedAt).toISOString(),downloadedAt:Date.now(),photoCounts,uploadedPhotoIds:evidence.photos.flatMap(p=>p.clientId?[p.clientId]:[]),rooms:d.rooms.map(r=>({id:r.id,name:r.name,condition:grade(r.condition),cleanliness:clean(r.cleanliness),notes:r.notes??"",completed:r.completed,items:r.items.map(i=>({id:i.id,name:i.name,condition:grade(i.condition),cleanliness:clean(i.cleanliness),description:i.description??"",notes:i.notes??""}))}))};
 const result=await v.db.runAsync("INSERT INTO drafts(id,owner,payload,dirty,savedAt) VALUES(?,?,?,0,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,savedAt=excluded.savedAt WHERE drafts.owner=excluded.owner AND drafts.dirty=0",id,v.owner,JSON.stringify(draft),Date.now());
 if(result.changes!==1)throw Error("Unsynchronised edits already exist. The local draft has not been replaced.");
 return draft;
}


// A server deletion cannot recover photos or edits still saved only on this device.
export async function assertNoPendingOfflineReport(owner:string, reportId:string){
 if(Platform.OS!=="android"&&Platform.OS!=="ios")return;
 if(await SecureStore.getItemAsync(OWNER)!==owner)return;
 const key=await SecureStore.getItemAsync(KEY,options);
 if(!key)throw Error("Unlock your offline workspace before removing this report.");
 const vault=await open(key,owner);
 try{
  const pending=await vault.db.getFirstAsync<{pending:number}>(`SELECT (
   EXISTS (SELECT 1 FROM offline_photos WHERE owner=? AND reportId=? AND synced=0) OR
   EXISTS (SELECT 1 FROM drafts WHERE owner=? AND id=? AND dirty=1)
  ) AS pending`,owner,reportId,owner,reportId);
  if(pending?.pending)throw Error("This report has unsynced work on this phone. Open Offline workspace and save or sync it before removing the report.");
 }finally{await vault.db.closeAsync();}
}
