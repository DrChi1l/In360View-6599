import { escapeHtml } from "./email";
import type { ReportType } from "./domain";

type Status = "no_response" | "clerk_copy" | "signed" | "completed";
type DeliveryDetails = {
  type: ReportType;
  address: string;
  reference?: string | null;
  status: Status;
  message?: string | null;
};

const labels: Record<ReportType,string> = {
  check_in:"Inventory & Check-In",
  check_out:"Inventory & Check-Out",
  inventory_only:"Property Inventory",
  mid_term:"Mid-Term Inspection",
};
const website="https://www.in360view.co.uk";
const contactEmail="in360view@outlook.com";
const telephone="07990 060618";
const socials = [{label:"Nextdoor",url:"https://nextdoor.co.uk/pages/in360view-high-wycombe-england/"}];

const outcomes: Record<Status,{title:string;description:string}> = {
  no_response: {
    title:"Finalised following expiry of the tenant review period",
    description:"The seven-day tenant review period has expired without a signed response. The report has therefore been finalised and issued as the inventory clerk’s record of the inspection. No tenant signature has been recorded.",
  },
  clerk_copy: {
    title:"Clerk-signed copy",
    description:"The inventory clerk has signed this version. No tenant signature or agreement has been recorded.",
  },
  signed: {
    title:"Final signed report",
    description:"The required signatures have been recorded and the final report is enclosed.",
  },
  completed: {
    title:"Completed inspection report",
    description:"The completed inspection report is enclosed for your records.",
  },
};

export function reportDeliveryEmail(details: DeliveryDetails) {
  const {type,address,reference,status,message}=details;
  const label=labels[type], outcome=outcomes[status];
  const safe=escapeHtml;
  const safeAddress=safe(address).replace(/([A-Z]{1,2}\d[A-Z\d]?) (\d[A-Z]{2})$/i,"$1&nbsp;$2");
  const subject=label+" report"+(status==="clerk_copy"?" (clerk-signed copy)":"")+" | "+address;
  const introduction="Please find attached the "+(status==="clerk_copy"?"clerk-signed ":status==="completed"?"completed ":"final ")+label+" report for the property detailed below.";
  const evidence="The report provides a record of the condition and cleanliness observed at the time of the inspection, together with any photographs and observations recorded.";
  const closing="Please retain the attached PDF for your records. If you have any questions regarding the report, please contact your inventory clerk or reply to this email.";
  const links=socials.map(s=>'<a href="'+safe(s.url)+'" style="color:#12065C;font-weight:bold;text-decoration:underline">'+safe(s.label)+'</a>').join(" &nbsp;·&nbsp; ");
  const p=(value:string)=>'<p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:#282636">'+safe(value)+'</p>';
  const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safe(subject)}</title></head><body style="margin:0;padding:0;background-color:#f2f3f7"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f2f3f7"><tr><td align="center" style="padding:16px 8px"><table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:620px;background-color:#ffffff;color:#282636;font-family:Arial,Helvetica,sans-serif;border:1px solid #e3e3eb;border-radius:10px"><tr><td bgcolor="#12065C" style="background-color:#12065C;height:5px;font-size:0;line-height:0;border-radius:10px 10px 0 0">&nbsp;</td></tr><tr><td style="padding:24px 24px 18px"><img src="${website}/images/logo-wordmark.png" width="180" height="35" alt="In360View" style="display:block;width:180px;height:35px;border:0;background-color:#ffffff;color:#12065C;font:bold 16px Arial"><div style="padding-top:10px;font-size:11px;letter-spacing:1.2px;color:#626079;font-weight:bold">PROPERTY INVENTORIES &amp; INSPECTIONS</div></td></tr><tr><td style="padding:6px 24px 24px">
  <h1 style="margin:0 0 20px;color:#12065C;font-size:25px;line-height:1.25;font-weight:700">${safe(label)} Report</h1>
  ${p("Hello,")}${p(introduction)}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 19px;background:#f5f4fa;border:1px solid #e2dff0;border-radius:6px"><tr><td style="padding:15px 16px"><div style="font-size:11px;color:#656079;letter-spacing:.7px;font-weight:bold">PROPERTY ADDRESS</div><div style="font-size:16px;font-weight:bold;color:#12065C;line-height:1.4;padding-top:5px;word-break:break-word">${safeAddress}</div>${reference?`<div style="padding-top:10px;font-size:13px;color:#5c5872">Report reference: <strong>${safe(reference)}</strong></div>`:""}</td></tr></table>
  ${p(evidence)}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;border:1px solid #e7e2d3;border-left:4px solid ${status==="no_response"||status==="clerk_copy"?"#c18c35":"#3c806a"};background-color:${status==="no_response"||status==="clerk_copy"?"#fff9ee":"#f0f8f5"};border-radius:4px"><tr><td style="padding:13px 14px"><div style="font-size:14px;font-weight:bold;color:#29243d;margin:0 0 6px">${safe(outcome.title)}</div><div style="font-size:14px;line-height:1.55;color:#363241">${safe(outcome.description)}</div></td></tr></table>
  ${message?.trim()?`<p style="margin:0 0 16px;font-size:15px;line-height:1.65;white-space:pre-wrap;word-break:break-word;color:#282636">${safe(message.trim())}</p>`:""}${p(closing)}
  <p style="margin:20px 0 4px;font-size:15px;color:#282636">Kind regards,</p><p style="margin:0;font-size:16px;font-weight:bold;color:#12065C">In360View Team</p>
  </td></tr><tr><td style="padding:17px 24px 21px;border-top:1px solid #e3e3eb;background-color:#fafafd;border-radius:0 0 10px 10px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="#23AAB7" style="background-color:#23AAB7;width:24px;height:4px;font-size:0;line-height:0">&nbsp;</td><td style="width:4px">&nbsp;</td><td bgcolor="#F0AB24" style="background-color:#F0AB24;width:24px;height:4px;font-size:0;line-height:0">&nbsp;</td><td style="width:4px">&nbsp;</td><td bgcolor="#D74286" style="background-color:#D74286;width:24px;height:4px;font-size:0;line-height:0">&nbsp;</td></tr></table><p style="margin:12px 0 8px;font-size:13px;color:#5c5872;line-height:1.65"><strong style="color:#12065C">In360View</strong><br><a href="${website}" style="color:#12065C;text-decoration:underline">www.in360view.co.uk</a><br><a href="mailto:${contactEmail}" style="color:#12065C;text-decoration:underline">${contactEmail}</a><br><a href="tel:+447990060618" style="color:#12065C;text-decoration:underline">${telephone}</a></p><p style="margin:8px 0 0;font-size:12px;color:#5c5872">Connect with us: ${links}</p></td></tr></table></td></tr></table></body></html>`;
  const text=["Hello,",introduction,address,reference?"Report reference: "+reference:"",evidence,outcome.title,outcome.description,message?.trim()||"",closing,"Kind regards,\nIn360View Team",website,contactEmail,telephone,...socials.map(s=>s.label+": "+s.url)].filter(Boolean).join("\n\n");
  return {subject,html,text};
}
