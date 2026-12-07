import { useId, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import type { UkAddressSuggestion } from "../../api/lib/uk-address-search";
import { orpc } from "../lib/api";
import { Button } from "./ui/button";
import { Field, Input } from "./ui/field";

export function UkAddressSearch({ seed = "", onPick }: {
  seed?: string;
  onPick: (address: UkAddressSuggestion) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState(seed);
  const [shown, setShown] = useState(false);
  const search = useMutation(orpc.addresses.searchUk.mutationOptions());
  const ready = query.trim().length >= 4;
  const run = () => {
    if (!ready || search.isPending) return;
    setShown(true);
    search.mutate({ q: query.trim() });
  };
  const display = shown && search.variables?.q === query.trim();
  return <div className="grid gap-2">
    <Field label="Find a UK address" htmlFor={id} hint="Search by postcode or street and town. Some houses and flats may not be listed.">
      <div className="flex items-center gap-2">
        <Input id={id} type="search" autoComplete="off" enterKeyHint="search" maxLength={100}
          value={query} placeholder="Postcode or street and town"
          onChange={e => { setShown(false); setQuery(e.target.value); }}
          onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); run(); } }}/>
        <Button type="button" variant="outline" disabled={!ready || search.isPending} onClick={run}>Search</Button>
      </div>
    </Field>
    <p className="text-xs text-ink-500">Postcode street matches use <a className="underline" href="/privacy#report-data" target="_blank" rel="noreferrer">open UK data</a>. Other searches send the text to Photon. <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></p>
    {display && <div aria-live="polite" className="text-sm">
      {search.isPending ? <p>Searching…</p> :
        search.isError || search.data?.available === false ? <p>Search is unavailable. You can still enter the address below.</p> :
        search.data?.results.length ? <ul aria-label="UK address suggestions" className="max-h-56 divide-y overflow-auto rounded-lg border">
          {search.data.results.map((row, i) => <li key={i}><button type="button"
            className="block w-full px-3 py-2 text-left hover:bg-brand-50"
            onClick={() => { onPick(row); setShown(false); }}>
            {[row.line, row.city, row.postcode].filter(Boolean).join(", ")}
            {row.kind === "street" && <small className="block text-ink-500">Street only. Add the house or flat number.</small>}
          </button></li>)}
        </ul> : <p>No mapped addresses found. Try the street and town, or enter the address below.</p>}
    </div>}
  </div>;
}
