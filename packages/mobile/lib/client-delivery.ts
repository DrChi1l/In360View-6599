export type Recipient={id:string;name:string;companyName:string|null;email:string;role:string};
export const isRecipientRole=(role?:string|null)=>role==="agency"||role==="landlord";
export function mayPublish(account:{id:string;role?:string|null}|null|undefined,ownerId?:string|null){return account?.role==="admin"&&!!ownerId&&account.id===ownerId;}
export function filterRecipients<T extends Recipient>(rows:readonly T[],search:string,role?:string){const term=search.trim().toLowerCase();return rows.filter(c=>isRecipientRole(c.role)&&(!role||c.role===role)&&[c.name,c.companyName,c.email].some(v=>v?.toLowerCase().includes(term)));}
export function recipientEmails(value:string){const emails=[...new Set(value.split(/[,;\s]+/).map(v=>v.trim()).filter(Boolean))];if(!emails.length||emails.length>5||emails.some(v=>!/^\S+@\S+\.\S+$/.test(v)))return null;return emails;}
