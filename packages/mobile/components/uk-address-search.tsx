import { useState } from "react";
import { Linking, Pressable } from "react-native";
import { useMutation } from "@tanstack/react-query";
import type { UkAddressSuggestion } from "../../web/src/api/lib/uk-address-search";
import { client } from "@/lib/api";
import { Field } from "@/components/editor-ui";
import { Action, Line, NavRow } from "@/components/mobile-ui";

export function UkAddressSearch({ seed = "", onPick }: { seed?: string; onPick: (row: UkAddressSuggestion) => void }) {
  const [query, setQuery] = useState(seed);
  const [show, setShow] = useState(false);
  const search = useMutation({ mutationFn: (q:string) => client.addresses.searchUk({ q }) });
  const q = query.trim();
  return <>
    <Field label="Find a UK address" value={query} clearable onChange={s => { setShow(false); setQuery(s.slice(0, 100)); }}/>
    <Line muted>Search by postcode or street and town. Some houses and flats may not be listed.</Line>
    <Action kind="secondary" label="Search addresses" icon="search-outline" disabled={q.length < 4 || search.isPending}
      onPress={() => { setShow(true); search.mutate(q); }}/>
    <Line muted>Postcode street matches use open UK data. Other searches send the text to Photon.</Line>
    <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL("https://www.in360view.co.uk/privacy#report-data"); }}>
      <Line muted>Open UK data sources</Line>
    </Pressable>
    <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL("https://www.openstreetmap.org/copyright"); }}>
      <Line muted>© OpenStreetMap contributors</Line>
    </Pressable>
    {show && search.variables === q && (search.isPending ? <Line muted>Searching…</Line> :
      search.isError || search.data?.available === false ? <Line muted>Search is unavailable. You can still enter the address below.</Line> :
      search.data?.results.length ? search.data.results.map((row,i) => <NavRow key={i} icon="location-outline"
        title={[row.line,row.city,row.postcode].filter(Boolean).join(", ")}
        detail={row.kind === "street" ? "Street only. Add the house or flat number." : undefined}
        onPress={() => { onPick(row); setShow(false); }}/>) :
      <Line muted>No mapped addresses found. Try the street and town, or enter the address below.</Line>)}
  </>;
}
