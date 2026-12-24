import { escapeHtml, emailShell } from "./email";

type InvitationDetails = {
 address?: string;
 reportType?: string;
 reference?: string;
 tenantName?: string | null;
 dueAt?: string | null;
 contactName?: string | null;
 contactEmail?: string | null;
 testMode?: boolean;
};

export function tenantInvitation(url:string,details:InvitationDetails){
 const {address,reportType="Inspection",reference,tenantName,dueAt,contactName,contactEmail,testMode}=details;
 const reportLabel=reportType+" report";
 const subject=(testMode?"[TEST] ":"")+"Action required: "+reportLabel+(address?" · "+address:"");
 const greeting=tenantName?.trim()?"Dear "+tenantName.trim()+",":"Hello,";
 const deadline=dueAt?new Intl.DateTimeFormat("en-GB",{dateStyle:"long",timeStyle:"short",timeZone:"Europe/London"}).format(new Date(dueAt))+" (UK time)":"the review deadline shown in your private report";
 const receiptUrl=url+"?step=receipt";
 const reviewUrl=url+"?step=review";
 const intro="Your "+reportLabel+" is ready for review. Please follow these two steps.";
 const receipt="Please acknowledge receipt as soon as possible. This confirms only that you have received access to the report; it is not a signature or agreement with its contents.";
 const review="Check the recorded condition, cleanliness, photographs and other evidence. Add any comments or photographs if you disagree with an entry, then sign and submit your response.";
 const expiry="If the review period ends without a signed response, the inspector may finalise the report without your signature. This does not imply that you agree with the report.";
 const help=contactName?.trim()||"Your inspector";
 const safe=escapeHtml;
 const button=(label:string,href:string)=>`<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td bgcolor="#12065C" style="border-radius:6px;text-align:center"><a href="${safe(href)}" style="display:block;padding:14px 18px;color:#ffffff;font-size:16px;line-height:1.3;font-weight:bold;text-decoration:none;border:1px solid #12065C;border-radius:6px">${safe(label)}</a></td></tr></table>`;
 const card=(step:string,title:string,body:string,buttonHtml:string,extra="")=>`<table width="100%" role="presentation" cellpadding="0" cellspacing="0" style="margin:16px 0;border:1px solid #d7d3ec;border-radius:8px;background-color:#f5f4fb;color:#141220"><tr><td style="padding:20px"><p style="margin:0 0 5px;font-size:12px;letter-spacing:.08em;font-weight:bold;color:#51438c">${step}</p><h2 style="margin:0 0 10px;font-size:19px;color:#12065C">${title}</h2><p style="margin:0 0 14px">${body}</p>${extra}${buttonHtml}</td></tr></table>`;
 const propertyHtml=address?`<p style="margin:0 0 12px;color:#12065C;font-weight:bold">${safe(address)}</p>`:"";
 const refHtml=reference?`<p style="margin:0 0 12px;font-size:13px;color:#5C5A6B">Report reference: ${safe(reference)}</p>`:"";
 const testNotice="Test invitation for your own review only. Receipt, comments, photos and signatures are simulated; the real inspection is unchanged. This preview expires in 24 hours. Do not forward it to the tenant.";
 const body=`${testMode?`<p style="padding:12px;background:#fff2cf;color:#583c00;font-weight:bold">${safe(testNotice)}</p>`:""}<p>${safe(greeting)}</p>${propertyHtml}${refHtml}<p>${safe(intro)}</p>
 ${card("STEP 1","Confirm receipt",safe(receipt),button("Confirm receipt",receiptUrl))}
 ${card("STEP 2","Review and sign",safe(review),button("View report",reviewUrl),`<p style="margin:0 0 14px;font-size:14px"><strong>Complete by ${safe(deadline)}.</strong></p>`)}
 <h2 style="font-size:17px;color:#12065C">What happens next?</h2><p>${safe(expiry)} The inspector will review your submitted feedback before issuing the final report.</p>
 <h2 style="font-size:17px;color:#12065C">Need help?</h2><p>Contact ${safe(help)}${contactEmail?`: <a href="mailto:${safe(contactEmail)}">${safe(contactEmail)}</a>`:"."}</p>
 <p style="font-size:13px">If the buttons do not work, copy the full private report link into your browser:</p><p style="font-size:13px;overflow-wrap:anywhere;word-break:break-all"><a href="${safe(url)}">${safe(url)}</a></p><p style="font-size:12px;color:#5C5A6B">This link is confidential and intended for the recipient only. Do not forward it.</p>`;
 const text=[testMode?testNotice:"",greeting,address,reference?"Report reference: "+reference:"",intro,"STEP 1 — Confirm receipt",receipt,receiptUrl,"STEP 2 — Review and sign",review,"Complete by "+deadline+".",reviewUrl,expiry,"The inspector will review your submitted feedback before issuing the final report.","Need help? Contact "+help+(contactEmail?": "+contactEmail:"."),"Private report link: "+url,"This link is confidential and intended for the recipient only. Do not forward it."].filter(Boolean).join("\n\n");
 return {subject,text,html:emailShell("Important property report information",body,"logo")};
}
