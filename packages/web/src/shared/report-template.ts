import { z } from "zod";

export const reportTemplateTypes = ["check_in","check_out","mid_term","inventory_only"] as const;
export const reportTemplatePresets = ["signature","editorial","split","ledger","panorama"] as const;
export const reportTemplateTypeSchema = z.enum(reportTemplateTypes);
export const reportTemplateConfigSchema = z.strictObject({
  preset: z.enum(reportTemplatePresets),
  font: z.enum(["sans","serif","mono"]),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/).transform(s => s.toUpperCase()),
  title: z.string().trim().max(64).refine(s=>!/\p{C}/u.test(s),"Use a single line without control characters."),
  photoFit: z.enum(["contain","cover"]),
  showCoverPhoto: z.boolean(),
});
export type ReportTemplateConfig=z.infer<typeof reportTemplateConfigSchema>;
export type ReportTemplateType=z.infer<typeof reportTemplateTypeSchema>;
export const reportTemplatePresetStyling = {
  signature:{font:"serif",accent:"#856B47",photoFit:"contain"},
  editorial:{font:"serif",accent:"#214F43",photoFit:"cover"},
  split:{font:"sans",accent:"#23567C",photoFit:"cover"},
  ledger:{font:"serif",accent:"#B4834B",photoFit:"contain"},
  panorama:{font:"sans",accent:"#543B97",photoFit:"cover"},
} as const satisfies Record<ReportTemplateConfig["preset"],Pick<ReportTemplateConfig,"font"|"accent"|"photoFit">>;
export const defaultReportTemplateConfig: ReportTemplateConfig = {preset:"signature",...reportTemplatePresetStyling.signature,title:"",showCoverPhoto:true};
export const reportTemplateNameSchema=z.string().trim().min(1).max(60).refine(s=>!/\p{C}/u.test(s),"Use a name without control characters.");
export const reportTemplateDraftSchema=z.strictObject({name:reportTemplateNameSchema,reportType:reportTemplateTypeSchema,config:reportTemplateConfigSchema});
export const reportTemplateReferenceLimit=2*1024*1024;
export const reportTemplateBase64Limit=Math.ceil(reportTemplateReferenceLimit/3)*4;

export function canManageReportTemplates(role:string|null|undefined){return role==="admin"||role==="clerk";}
