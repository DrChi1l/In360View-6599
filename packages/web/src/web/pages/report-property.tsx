import {useState} from "react";
import {Link,useLocation} from "wouter";
import {UkPostcodePicker} from "../components/uk-postcode-picker";
import {AppShell} from "../components/app-shell";
import {Card} from "../components/ui/field";
import {ukPostcode} from "../../api/lib/uk-postcode";
import {useMe} from "../queries/account";
import {midTermOnlyRole} from "../../api/lib/domain";

export default function ReportProperty(){
 const [postcode,setPostcode]=useState("");
 const [,go]=useLocation();
 const me=useMe();
 const restricted=midTermOnlyRole(me.data?.role);
 const full=ukPostcode(postcode);
 const newProperty=`/properties/new?next=inspection${full?"&postcode="+encodeURIComponent(full):""}`;
 return <AppShell title="New inspection" subtitle="Choose a property first" back="/reports">
  <Card className="grid gap-4 p-4">
   {restricted?<Link href="/mid-term/new" className="text-sm underline">Start a mid-term inspection</Link>:<>
    <UkPostcodePicker value={postcode} onChange={setPostcode} directory={false} onSaved={row=>go(`/properties/${row.id}/inspect`)}/>
    <div className="flex flex-wrap gap-4 text-sm underline"><Link href={newProperty}>Add a property</Link><Link href="/properties">Browse saved properties</Link></div>
   </>}
  </Card>
 </AppShell>;
}
