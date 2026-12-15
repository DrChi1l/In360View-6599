export type Guide={slug:string;category:string;title:string;summary:string;steps:ReadonlyArray<readonly [string,string]>;next?:{href:string;label:string};keywords:string};

export const softwareGuides:ReadonlyArray<Guide>=[
 {slug:"account-and-beta",category:"Accounts",title:"Join the beta or access your account",summary:"Understand what the waitlist does, where to sign in and which route to use if you’re an agency or landlord.",keywords:"signup sign up registration login sign in email password founding 50 free trial clerk agency landlord",
 steps:[
  ["If you’re looking for software access","Join Founding 50 and confirm your email from the message we send. Waitlist confirmation does not create a paid plan or take payment. Follow the instructions in your invitation when it arrives."],
  ["If you already have a workspace","Use Sign in with the email linked to your workspace. Signing in does not enrol you in the waitlist. If your organisation gave you access, use the email they intended for that account."],
  ["If the email hasn’t arrived","Check spam and verify the address you entered. If you still can’t get in, email software support. Never share a password, reset link or sign-in code."],
 ],next:{href:"/founding-50#waitlist",label:"Join the waitlist"}},
 {slug:"first-inspection",category:"Inspections",title:"Create your first inspection",summary:"Set up a fictional property, choose a report type and capture the right evidence room by room.",keywords:"new property create check-in check-out mid-term inventory room condition cleanliness photos assessment sample",
 steps:[
  ["Start with a fictional property","From the workspace, open Properties to add a practice address. Begin an inspection for that property and select a report type that your account supports."],
  ["Build the room list","Walk through the space in order. Add or select the right room, then record the item, its condition and cleanliness, and any observations the reader needs to understand."],
  ["Attach evidence to the right place","Add a few fictional or non-identifying practice images. Check they are under the intended room or item. Review any suggested text before using it; only record what the inspection supports."],
  ["Mark it complete when it’s ready","Go back to the inspection overview. Complete the relevant room entries, and make sure your photos have uploaded before generating the report."],
 ],next:{href:"/sample-reports",label:"Compare with sample reports"}},
 {slug:"phone-offline-sync",category:"Mobile app",title:"Capture on your phone and sync later",summary:"Prepare for a low-signal visit and make sure the evidence reaches your workspace.",keywords:"iphone android phone mobile offline lost internet no signal sync upload camera fotos download testflight",
 steps:[
  ["Prepare while online","Sign in before the visit. Open the phone app and use its offline option when you need a local draft. If someone else is working on the job, don’t assume your two offline drafts will merge."],
  ["Capture on the device","Use the app to add rooms, observations and photos. Work in the same draft and keep the app and its data on the phone while anything is pending."],
  ["Reconnect and sync","Choose the app’s sync action when you have a stable connection. Check the intended inspection and verify its pending and failed photos before leaving the app or trying to issue the PDF."],
  ["If an upload stalls","Check the connection and retry on the same device. Don’t uninstall, clear app data or make a second inspection as a workaround until you’ve checked which work is saved."],
 ],next:{href:"/welcome#software",label:"Explore the phone demo"}},
 {slug:"tenant-review",category:"Tenant review",title:"Send a tenant review, get comments and sign",summary:"Share a check-in or check-out review, handle the deadline and understand what happens if the tenant doesn’t sign.",keywords:"sign signature tenant approval dispute comments photos link expired deadline 7 seven days send",
 steps:[
  ["Send only to the intended tenant","On an eligible check-in or check-out, complete the inspection first. Open Tenant review and send the review link, or copy it to share privately. The tenant doesn’t need a workspace account."],
  ["Let the tenant add their own evidence","The tenant can add comments and photos against the relevant parts of the report, then sign and submit. This does not alter the inspection’s original entries."],
  ["Check the seven-day deadline","The clock starts when a new review link is issued. The report’s admin or clerk and its assigned agency can view the deadline. A new submission can’t be made after the deadline passes."],
  ["Know what can be issued","Review the tenant’s submitted observations before finalising. If no signed response arrives, an unchanged and complete report with a clerk signature can be prepared on the first staff visit to the expired review. An unfinished saved response needs attention first. A missing signature is not tenant agreement."],
 ],next:{href:"/sample-reports",label:"See report examples"}},
 {slug:"pdf-preview-and-delivery",category:"Reports",title:"Preview, download and send a PDF",summary:"Finish the report without missing evidence and keep the issued record intact.",keywords:"pdf export print preview download email resend locked failed audit trail redraft amend edit revised",
 steps:[
  ["Preview before issuing","Open the report’s PDF controls and generate a preview. Check the property, reference, rooms, images and which signatures are present. The original photos in the workspace are not changed by previewing."],
  ["If preview fails","Read the error and check pending photo uploads, report status and signatures. If a tenant signed a different version, don't use the old signature to issue your changes."],
  ["Preserve signed evidence","If you must change an issued report, use Re-draft report where available. The new version needs fresh signatures; the original stays on record. Use the separate audit trail when you need a record of actions."],
  ["Download or email to the right people","Once the report is ready to issue, use the download or email option. Check recipients before sending, and don’t reuse someone’s private tenant link as a public attachment."],
 ],next:{href:"/sample-reports",label:"Open downloadable samples"}},
 {slug:"report-branding",category:"Branding",title:"Add your logo to a report",summary:"Set report branding without changing your account picture or turning the app into a white-label product.",keywords:"white label whitelabel logo company pdf branding badge account custom brand cover",
 steps:[
  ["Open your report branding settings","Open Account and find the report logo controls. A profile picture identifies your account; a report logo is a separate setting."],
  ["Upload and preview","Choose a supported image. Generate a fresh preview of a draft before issuing to check how your logo looks with the report title and layout."],
  ["Know what the logo changes","The branding applies to supported report documents. The login, app and website remain In360View, and the artwork of a previously issued PDF is not rewritten."],
 ],next:{href:"/branded-reports",label:"Explore report branding"}},
 {slug:"privacy-and-report-links",category:"Privacy",title:"Share reports and photos carefully",summary:"Know who can access the report, what to exclude from a support email and when a fresh link is needed.",keywords:"gdpr data security safety access share tenant photo cookies forwarding consent privacy storage",
 steps:[
  ["Send private links deliberately","Verify who should receive the report. Use the assigned client workspace or intended recipient, and avoid sending the same private link in public messages."],
  ["Treat a forwarded PDF as sensitive","A downloaded PDF can be copied. Some full-size photo links inside an existing PDF can still be opened if forwarded. Only share the PDF and links with people who need them."],
  ["Take only what you need","Check photographs for unrelated documents and other personal details before sharing. For support messages, give the error and device, not tenant names, private links or unredacted images."],
  ["Know where to direct a request","For an independent inspection, ask the inspector or agency about the report and how it uses the evidence. Our privacy notice explains how to contact In360View about the platform or your account."],
 ],next:{href:"/privacy",label:"Read the privacy notice"}},
 {slug:"plans-and-billing",category:"Plans & billing",title:"Understand planned prices and the free month",summary:"Separate Founding 50 access from your workspace account and from a paid subscription.",keywords:"pricing bills cost vat subscription cancellation monthly yearly annual free trial add ons upgrade plan",
 steps:[
  ["Joining the waitlist is free","You do not enter payment details to join. Confirm your email so we can place you in the correct waitlist order."],
  ["An invitation and a paid plan are separate","If invited to Founding 50, you can try the software for one month from activation. Nothing rolls into a paid subscription automatically."],
  ["Compare plans before choosing","The software pricing page shows planned allowances, team sizes and monthly and yearly amounts. Confirm the final charges and terms before committing when payment is available."],
 ],next:{href:"/software-pricing",label:"Compare software plans"}},
];
