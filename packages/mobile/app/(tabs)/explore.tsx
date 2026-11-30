import { useState } from "react";
import { TextInput } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { useColors } from "../../hooks/use-colors";
import { orpc } from "../../lib/api";
import { Screen,Panel,Line,QueryState } from "../../components/mobile-ui";
export default function Properties(){const c=useColors();const [search,setSearch]=useState("");const q=useQuery(orpc.properties.list.queryOptions({input:{includeArchived:false,limit:100}}));const rows=q.data?.filter(p=>[p.addressLine1,p.addressLine2,p.postcode,p.city,p.reference].filter(Boolean).join(" ").toLowerCase().includes(search.toLowerCase().trim()));return <Screen title="Properties" subtitle="Browse your authorised properties"><TextInput accessibilityLabel="Search properties" placeholder="Search loaded properties" placeholderTextColor={c.mutedForeground} value={search} onChangeText={setSearch} style={{borderWidth:1,borderColor:c.border,borderRadius:12,padding:14,color:c.foreground}}/><QueryState loading={q.isPending} error={q.isError} retry={()=>void q.refetch()}/>{rows?.map(p=><Panel key={p.id}><Line>{p.addressLine1}</Line><Line muted>{[p.city,p.postcode].filter(Boolean).join(" · ")}</Line><Line muted>{p.reportCount} reports</Line></Panel>)}{rows?.length===0&&<Line muted>No matching properties.</Line>}<Line muted>Showing up to 100 properties · read-only preview.</Line></Screen>;}
