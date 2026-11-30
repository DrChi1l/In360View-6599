import { useQuery } from "@tanstack/react-query";
import { orpc } from "../../lib/api";
import { signOut } from "../../lib/session";
import { Screen,Panel,Line,Action,QueryState } from "../../components/mobile-ui";
export default function Account(){const q=useQuery(orpc.account.me.queryOptions());return <Screen title="Account" subtitle="Your In360View profile"><QueryState loading={q.isPending} error={q.isError} retry={()=>void q.refetch()}/>{q.data&&<Panel><Line>{q.data.name}</Line><Line muted>{q.data.email}</Line><Line muted>{q.data.companyName??""} · {q.data.role}</Line></Panel>}{q.isSuccess&&!q.data&&<Line muted>Account unavailable or disabled. Sign out and contact support if needed.</Line>}<Action label="Sign out" onPress={()=>void signOut()}/><Line muted>Development preview · sessions held only in memory. No Guru model or third-party analytics is connected.</Line></Screen>;}
