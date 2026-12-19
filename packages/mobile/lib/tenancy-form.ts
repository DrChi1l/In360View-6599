/** Only seed the form from the selected property's existing tenant; never
 * guess a tenancy start date or create one without an explicit save. */
export function savedTenantFields(name:string|null|undefined,email:string|null|undefined){
 return {names:name??"",email:email??""};
}
/** Preserve the server's existing create/reuse contract, but accept an ordinary
 * UK date as well as ISO. Invalid dates are rejected before sending. */
export function tenancyInput(propertyId:string,namesValue:string,emailValue:string,dateValue:string){
 const names=namesValue.trim(), tenantEmail=emailValue.trim()||null;
 if(!names||names.length>400)throw Error("Enter the tenants’ names (up to 400 characters).");
 if(tenantEmail&&(tenantEmail.length>200||!/^\S+@\S+\.\S+$/.test(tenantEmail)))throw Error("Enter a valid email address, or leave it blank.");
 let startDate=dateValue.trim()||null;
 if(startDate){
  const uk=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(startDate);
  if(uk)startDate=uk[3]+"-"+uk[2]!.padStart(2,"0")+"-"+uk[1]!.padStart(2,"0");
  const parsed=new Date(startDate+"T00:00:00Z");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(startDate)||startDate<"1900-01-01"||!Number.isFinite(+parsed)||parsed.toISOString().slice(0,10)!==startDate)throw Error("Enter a valid start date in DD/MM/YYYY format, or leave it blank.");
 }
 return {propertyId,names,tenantEmail,startDate};
}
type Tenancy={id:string;tenantName:string;tenantEmail:string|null;startDate:string|null};
/** A reused tenancy must replace its existing entry, not appear twice. */
export function withSavedTenancy(rows:Tenancy[],saved:Tenancy):Tenancy[]{
 const {id,tenantName,tenantEmail,startDate}=saved;
 const entry={id,tenantName,tenantEmail,startDate};
 return rows.some(t=>t.id===id)?rows.map(t=>t.id===id?entry:t):[entry,...rows];
}
