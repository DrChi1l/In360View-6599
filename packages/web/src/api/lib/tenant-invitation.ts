import { escapeHtml } from "./email";
export function tenantInvitation(url:string,address?:string){
 const safe=escapeHtml(url);
 const subject=address?"Please review and sign your inspection report — "+address:"Please review and sign your inspection report";
 const intro="Please review your inspection report, add any comments or photographs, and sign electronically.";
 return {subject,text:intro+"\n\nOpen your private review:\n"+url+"\n\nIf the link does not open, copy the full address into your browser. Do not forward this confidential link.",
 html:`<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#12065C"><h2>Review your inspection</h2><p>${address?escapeHtml(address):""}</p><p>${intro}</p><table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="#12065C" style="border-radius:8px"><a href="${safe}" style="display:inline-block;padding:16px 24px;color:#ffffff;font-size:16px;font-weight:bold;text-decoration:none;border:1px solid #12065C;border-radius:8px">Open report &amp; sign</a></td></tr></table><p>If the button does not open, tap or copy this full address into your browser:</p><p style="overflow-wrap:anywhere;word-break:break-all"><a href="${safe}" style="color:#12065C;text-decoration:underline">${safe}</a></p><p style="font-size:12px;color:#555">This link is confidential. Do not forward it.</p></div>`};
}
