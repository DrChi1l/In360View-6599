import { useState } from "react";
import { Action, Line, NavRow, Panel, reportType } from "@/components/mobile-ui";

type ArchivedReport = { id: string; type: string; reference: string | null; inspectionDate: Date | string };

export function PropertyReportArchive({ reports, open }: { reports?: ArchivedReport[]; open: (id: string) => void }) {
 const [expanded, setExpanded] = useState(false);
 if (!reports?.length) return null;
 return <Panel>
  <Action kind="quiet" icon={expanded ? "chevron-up" : "archive-outline"} label={expanded ? "Hide archived reports" : `Archived reports (${reports.length})`} onPress={() => setExpanded(!expanded)}/>
  {expanded && <>
   <Line muted>These reports were removed from active lists without deleting the evidence. Open a report to restore it.</Line>
   {reports.map(report => <NavRow key={report.id} title={reportType(report.type)} icon="archive-outline"
    detail={[report.reference,new Date(report.inspectionDate).toLocaleDateString("en-GB")].filter(Boolean).join(" · ")}
    onPress={() => open(report.id)}/>)}
  </>}
 </Panel>;
}
