import "./tenant-review-theme.css";
import {directTenantUploadWithFallback} from "../lib/tenant-photo-upload";
import {prepareImage} from "../lib/images";
import {isHeifPhoto} from "../lib/heif-format";
import { useEffect, useMemo, useState, useRef } from "react";
import { CheckCircle2, Camera, MessageSquare, Lock, Save, Send } from "lucide-react";
import { Logo } from "../components/logo";
import { Button } from "../components/ui/button";
import { Card, Input, Textarea } from "../components/ui/field";
import { ErrorNote, Loading } from "../components/empty-state";
import { TenantSignature } from "../components/tenant-signature";
import { useTenantReport } from "../queries/tenant-report";
import { client } from "../lib/api";
import { TENANT_DECLARATION, type TenantResponse } from "../../api/lib/tenant-contract";
import { REPORT_TYPE_LABELS, CONDITION_LABELS, CLEANLINESS_LABELS } from "../../api/lib/domain";
import { DISCLAIMER_INTRO, DISCLAIMER_POINTS, SAFETY_INTRO, SAFETY_NOTICES, TERMS_INTRO, TERMS, GUIDANCE_NOTES, INVENTORY_TENANCY_GUIDANCE, INVENTORY_CARE_GUIDANCE } from "../../api/lib/legal";

type Review = Awaited<ReturnType<typeof client.tenantReport.get>>;

export default function TenantReport({ token }: { token: string }) {
  const query = useTenantReport(token);
  useEffect(() => {
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex, nofollow";
    const referrer = document.createElement("meta");
    referrer.name = "referrer";
    referrer.content = "no-referrer";
    document.head.append(robots, referrer);
    return () => {
      robots.remove();
      referrer.remove();
    };
  }, []);
  return (
    <div className="tenant-review-page min-h-screen bg-canvas text-ink-900">
      <header className="border-b border-ink-100 bg-white px-5 py-5">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <div className="tenant-review-logo rounded-lg px-2 py-1"><Logo size={28} /></div>
          <span className="text-right text-xs text-ink-500">
            Private tenant review
            <br />
            No account needed
          </span>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        {query.isLoading ? (
          <Loading />
        ) : query.error || !query.data ? (
          <Card className="p-6">
            <h1 className="mb-3 text-xl font-semibold">We couldn’t open this report</h1>
            <ErrorNote error={query.error ?? new Error("Report not found")} />
            <p className="mt-3 text-sm text-ink-500">
              Check the full link or ask your inspector for a new one.
            </p>
            <Button className="mt-4" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </Card>
        ) : (
          <ReviewForm key={token} token={token} initial={query.data} />
        )}
      </main>
      <footer className="border-t border-ink-100 px-5 py-6 text-center text-xs text-ink-500">
        In360View · This link is confidential. Only share it with the intended tenant. · Tenant review v3
      </footer>
    </div>
  );
}

function ReviewForm({ token, initial }: { token: string; initial: Review }) {
  const [review, setReview] = useState(initial);
  const testMode=initial.testMode===true;
  const localUrls=useRef<string[]>([]);
  useEffect(()=>()=>{for(const url of localUrls.current)URL.revokeObjectURL(url);},[]);
  function localUrl(blob:Blob){const url=URL.createObjectURL(blob);localUrls.current.push(url);return url;}
  const [receiptOnly,setReceiptOnly]=useState(()=>new URLSearchParams(window.location.search).get("step")==="receipt");
  const [receiptBusy,setReceiptBusy]=useState(false);
  const [receiptError,setReceiptError]=useState<unknown>(null);
  const [downloadBusy,setDownloadBusy]=useState(false);
  const [downloadError,setDownloadError]=useState<unknown>(null);
  const [refreshingFinal,setRefreshingFinal]=useState(false);
  async function acknowledgeReceipt(){
    setReceiptBusy(true);
    setReceiptError(null);
    try{
      const result=await client.tenantReport.acknowledgeReceipt({token,acknowledged:true});
      setReview(current=>({...current,receiptConfirmedAt:result.receivedAt}));
    }catch(e){setReceiptError(e);}finally{setReceiptBusy(false);}
  }
  async function downloadFinal(){
    setDownloadBusy(true);setDownloadError(null);
    try{const result=await client.tenantReport.downloadFinal({token});window.location.assign(result.downloadUrl);}
    catch(e){setDownloadError(e);}finally{setDownloadBusy(false);}
  }
  async function refreshFinal(){
    setRefreshingFinal(true);setDownloadError(null);
    try{const fresh=await client.tenantReport.get({token});setReview(fresh);}
    catch(e){setDownloadError(e);}finally{setRefreshingFinal(false);}
  }
  function continueReview(){
    setReceiptOnly(false);
    requestAnimationFrame(()=>document.getElementById("inspection-overview")?.scrollIntoView({behavior:"smooth",block:"start"}));
  }
  const [draft, setDraft] = useState<TenantResponse>(() => ({
    name: initial.tenant.name,
    approval: initial.tenant.approval,
    comments: initial.tenant.comments,
    photos: initial.tenant.photos.map(({ assetId, itemId, roomId, caption }) => ({
      assetId,
      itemId,
      roomId,
      caption,
    })),
    signatureAssetId: initial.tenant.signatureAssetId,
  }));
  const [revision, setRevision] = useState(initial.revision);
  const [signature, setSignature] = useState<Blob | null>(null);
  const [signatureCleared, setSignatureCleared] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState("");
  const [dirty, setDirty] = useState(false);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>(() =>
    Object.fromEntries(initial.tenant.photos.filter((p) => p.url).map((p) => [p.assetId, p.url!])),
  );
  const [activeUpload,setActiveUpload]=useState<string|null>(null);
  const saving=useRef(false);
  const verifiedSignature=useRef<{blob:Blob;assetId:string}|null>(null);
  const [uploadError,setUploadError]=useState<unknown>(null);
  const submitted=review.status==="submitted";
  const [currentTime,setCurrentTime]=useState(Date.now);
  useEffect(()=>{const timer=setInterval(()=>setCurrentTime(Date.now()),1000);return()=>clearInterval(timer);},[]);
  const expired=review.status==="deadline_passed" || (!submitted&&!!review.dueAt&&new Date(review.dueAt).getTime()<=currentTime);
  const locked=submitted||expired;
  const disabled = locked || Boolean(busy);
  const needsComment = draft.approval==="with_observations"&&!draft.comments.length&&!draft.photos.length;
  const report = review.report;
  const hasUtilities = report.meters.length > 0 || report.keys.length > 0 || (report.alarms ?? []).length > 0;
  const sections = useMemo(() => [
    { id: "inspection-overview", name: "Overview" },
    ...report.rooms.map((room, index) => ({ id: `room-${index}`, name: room.name })),
    ...(hasUtilities ? [{ id: "report-utilities", name: "Meters, keys & alarms" }] : []),
    { id: "review-and-sign", name: "Review & sign" },
  ], [report.rooms, hasUtilities]);


  useEffect(() => {
    if (!dirty || locked) return;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty, locked]);

  function update(next: TenantResponse) {
    setDraft(next);
    setDirty(true);
    setNotice("");
  }
  function comment(itemId: string | null, text: string, roomId: string | null = null) {
    update({
      ...draft,
      comments: [
        ...draft.comments.filter((c) => c.itemId !== itemId || (c.roomId ?? null) !== roomId),
        ...(text.trim() ? [{ itemId, roomId, text }] : []),
      ],
    });
  }
  const currentComment = (id: string | null, roomId: string | null = null) =>
    draft.comments
      .filter((c) => c.itemId === id && (c.roomId ?? null) === roomId)
      .map((c) => c.text)
      .join("\n");

  const proxyPhotoLimit=3*1024*1024;
  const blobData=(blob:Blob)=>new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>{const encoded=String(reader.result).split(",")[1];if(encoded)resolve(encoded);else reject(new Error("The image could not be read."));};
    reader.onerror=reader.onabort=()=>reject(new Error("The image could not be read."));
    reader.readAsDataURL(blob);
  });

  async function uploadPhoto(blob: Blob) {
    if (blob.size <= proxyPhotoLimit) return client.tenantReport.savePhoto({token,image:await blobData(blob)});
    return directTenantUploadWithFallback(async () => {
      const reservation = await client.tenantReport.upload({
        token, kind:"photo", bytes:blob.size,
        contentType:blob.type as "image/jpeg" | "image/png" | "image/webp",
      });
      const result=await fetch(reservation.url,{method:"PUT",headers:{"Content-Type":blob.type},body:blob,signal:AbortSignal.timeout(25000)});
      return result.ok ? client.tenantReport.verifyUpload({token,assetId:reservation.assetId}) : null;
    }, async () => {
      const prepared=(await prepareImage(blob)).full;
      if(prepared.size>proxyPhotoLimit)throw new Error("This photo is too large for this browser to upload. Choose a smaller image or open this review in your main browser.");
      return client.tenantReport.savePhoto({token,image:await blobData(prepared)});
    });
  }

  async function addPhotos(files: FileList | null, attachment: string) {
    if (!files?.length) return;
    setActiveUpload(attachment);
    setUploadError(null);
    if (files.length + draft.photos.length > 20) {
      setUploadError(new Error("Maximum 20 tenant photographs."));
      return;
    }
    setBusy("Uploading photographs…");
    setError(null);
    let next = draft;
    try {
      for (const file of Array.from(files)) {
        const prepared=await isHeifPhoto(file)||file.size>8*1024*1024||!["image/jpeg","image/png","image/webp"].includes(file.type)?(await prepareImage(file)).full:file;
        const asset = testMode?{assetId:"test-photo-"+crypto.randomUUID(),url:localUrl(prepared)}:await uploadPhoto(prepared);
        setPhotoUrls((urls) => ({ ...urls, [asset.assetId]: asset.url }));
        next = {
          ...next,
          photos: [
            ...next.photos,
            { assetId: asset.assetId, itemId: attachment.startsWith("room:") ? null : attachment || null, roomId: attachment.startsWith("room:") ? attachment.slice(5) : null, caption: file.name.slice(0, 500) },
          ],
        };
        update(next);
      }
      setNotice(testMode?"Test photograph added on this device only. Nothing was uploaded.":"Photographs uploaded. Save your response to keep them attached.");
    } catch (e) {
      setUploadError(e);
    } finally {
      setBusy("");
    }
  }

  async function persist(submit: boolean) {
    if(saving.current)return;
    saving.current=true;
    setBusy(submit ? "Submitting your response…" : "Saving your response…");
    setError(null);
    setNotice("");
    try {
      let next = { ...draft };
      if (signatureCleared) next.signatureAssetId = null;
      if (submit && (!accepted || !next.name.trim())) throw new Error("Enter your name and accept the declaration before submitting.");
      if(testMode){
        if(submit&&!signature)throw new Error("Draw a test signature before trying submission.");
        if(submit&&(!accepted||!next.name.trim()||needsComment))throw new Error("Complete the review declaration before trying submission.");
        setDirty(false);
        if(submit){
          const at=new Date().toISOString();
          const sampleSignature=signature?{assetId:"test-signature",url:localUrl(signature)}:null;
          setReview(current=>({...current,status:"submitted",tenant:{...current.tenant,...next,
            photos:next.photos.map(p=>({...p,url:photoUrls[p.assetId]??null})),signature:sampleSignature,submittedAt:at}}));
          setNotice("Test completed. No response or signature was sent to the inspector.");
        }else setNotice("Test draft kept in this preview only. Nothing was sent.");
        return;
      }
      if (signature) {
        setBusy("Saving your signature…");
        if(verifiedSignature.current?.blob!==signature){
          const asset=await client.tenantReport.saveSignature({token,png:await blobData(signature)});
          verifiedSignature.current={blob:signature,assetId:asset.assetId};
        }
        next.signatureAssetId=verifiedSignature.current.assetId;
      }
      if (submit) next.approval = next.comments.length || next.photos.length ? "with_observations" : (next.approval ?? "approved");
      if (submit && (!accepted || !next.signatureAssetId || !next.name.trim()))
        throw new Error("Enter your name, draw a signature and accept the declaration.");
      setBusy(submit ? "Submitting signed response…" : "Saving your response…");
      const result = submit
        ? await client.tenantReport.submit({ token, revision, response: next, accepted: true })
        : await client.tenantReport.save({ token, revision, response: next });
      setRevision(result.revision);
      if(signature){setSignature(null);setSignatureCleared(false);verifiedSignature.current=null;}
      setDraft(next);
      setDirty(false);
      // Apply the final lock immediately, even if the follow-up read fails.
      setReview((current) => ({
        ...current,
        revision: result.revision,
        status: result.submittedAt ? "submitted" : "open",
        tenant: {
          ...current.tenant,
          ...next,
          photos: next.photos.map((p) => ({ ...p, url: photoUrls[p.assetId] ?? null })),
          submittedAt: result.submittedAt,
        },
      }));
      setNotice(
        submit
          ? "Your response has been submitted and locked."
          : "Saved. You can return using this same link.",
      );
      try {
        const fresh = await client.tenantReport.get({ token });
        setReview(fresh);
        setPhotoUrls(
          Object.fromEntries(
            fresh.tenant.photos.filter((p) => p.url).map((p) => [p.assetId, p.url!]),
          ),
        );
      } catch {
        setNotice(
          "Your response was saved. Reload this page to refresh photographs and your signature.",
        );
      }
    } catch (e) {
      if(submit){try{const fresh=await client.tenantReport.get({token});if(fresh.status==="submitted"){setReview(fresh);setDirty(false);setNotice("A signed response has been recorded. Reload to view the submitted details.");return;}}catch{/* retain the draft and original error */}}
      setError(e);
    } finally {
      saving.current=false;
      setBusy("");
    }
  }

  function photoArea(itemId:string|null,roomId:string|null,label:string){
    const attachment=itemId??(roomId?"room:"+roomId:"");
    const photos=draft.photos.filter(p=>p.itemId===itemId&&(p.roomId??null)===roomId);
    return <div className="mt-3 space-y-2">
      {!locked&&<TenantPhotoButton label={label} disabled={disabled} onFiles={files=>void addPhotos(files,attachment)}/>}
      {activeUpload===attachment&&<><ErrorNote error={uploadError}/>{busy==="Uploading photographs…"&&<p role="status" className="text-xs">Uploading photos…</p>}</>}
      {photos.length>0&&<div className="grid grid-cols-2 gap-2">{photos.map(photo=><div key={photo.assetId} className="rounded-lg border border-ink-200 bg-white p-2">{photoUrls[photo.assetId]?<a href={photoUrls[photo.assetId]} target="_blank" rel="noreferrer"><img src={photoUrls[photo.assetId]} alt={photo.caption||"Tenant photograph"} className="h-32 w-full object-contain" referrerPolicy="no-referrer"/></a>:<p className="text-xs">Photo unavailable. Reload to refresh.</p>}<Input aria-label={"Caption for "+label} value={photo.caption} maxLength={500} disabled={disabled} onChange={e=>update({...draft,photos:draft.photos.map(p=>p.assetId===photo.assetId?{...p,caption:e.target.value}:p)})}/>{!locked&&<button type="button" disabled={disabled} className="mt-1 text-xs text-danger" onClick={()=>update({...draft,photos:draft.photos.filter(p=>p.assetId!==photo.assetId)})}>Remove photo</button>}</div>)}</div>}
    </div>;
  }

  return (
    <div className="space-y-8" data-tenant-review-form>
      {testMode&&<div role="status" className="rounded-lg border border-amber-500 bg-amber-50 p-4 text-sm text-amber-950"><strong className="block">TEST PREVIEW — not a tenant invitation</strong>Try the receipt, review and signature controls. No tenant response, photographs or signature will be sent to the real inspection. This private preview expires after 24 hours.</div>}
      <section>
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <span className="rounded-md bg-brand-100 px-3 py-1 text-xs font-semibold text-brand-800">
            {REPORT_TYPE_LABELS[report.type]}
          </span>
          <span className="text-xs text-ink-500">{report.reference}</span>
          {locked && (
            <span className="flex items-center gap-1 text-xs font-semibold text-ok">
              <Lock className="size-3" />
              {submitted?(testMode?"Test completed":"Response submitted"):"Review period ended"}
            </span>
          )}
        </div>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          {report.property.address}
        </h1>
        <p className="mt-2 text-ink-500">
          {report.property.postcode && report.property.postcode + " · "}Inspected{" "}
          {new Date(`${report.inspectionDate}T12:00:00`).toLocaleDateString("en-GB")} by{" "}
          {report.inspectorName}
        </p>
        <div className="mt-6 border-l-4 border-brand-800 bg-white p-5 text-sm leading-relaxed">
          <strong className="block">Your review, alongside the original report.</strong>Check the
          entries below, add any observations and photos, then sign and submit. Your feedback does
          not change the inspector’s original record.
          {!locked && " Save your response before leaving the page."}
        </div>
        <p className="mt-3 text-sm leading-relaxed text-ink-700">
          The person who sent this link can explain who will receive the response and handle questions about the inspection. See our{" "}
          <a href="/privacy#report-data" className="font-medium text-brand-800 underline" target="_blank" rel="noopener noreferrer">privacy notice for report evidence</a>.
        </p>
      </section>

      <Card className="space-y-4 p-5" id="receipt-confirmation">
        <div className="text-xs font-semibold uppercase tracking-wide text-brand-800">Step 1 · Receipt</div>
        {review.receiptConfirmedAt?<><h2 className="flex items-center gap-2 text-lg font-semibold"><CheckCircle2 className="size-5 text-ok"/> Receipt acknowledged</h2><p className="text-sm">{testMode?"Test receipt acknowledged":"Received"} {new Date(review.receiptConfirmedAt).toLocaleString("en-GB",{timeZone:"Europe/London"})} UK time. This is not approval of the report or a signature.</p></>:<>
        <h2 className="text-lg font-semibold">Confirm that you received access to this report</h2>
        <p className="text-sm">This acknowledgement confirms receipt only. It does not mean you agree with the contents, and does not sign the report.</p>
        <Button disabled={receiptBusy} onClick={()=>void acknowledgeReceipt()}>{receiptBusy?"Confirming…":"Confirm receipt"}</Button>
        </>}
        <ErrorNote error={receiptError}/>
      </Card>
      <Card className="space-y-3 p-5">
        <div className="text-xs font-semibold uppercase tracking-wide text-brand-800">Step 2 · Review and sign</div>
        <h2 className="text-lg font-semibold">{submitted?(testMode?"Test response completed":"Your signed response is recorded"):expired?"The review period ended":"Review the report and submit your response"}</h2>
        <p className="text-sm">{locked?(testMode?"You can view your simulated response in this preview.":"You can view your recorded report and response."):"Review the condition and cleanliness, photographs and inspection notes. Add any observations or supporting photos, then sign at the end."}</p>
        {!locked&&review.dueAt&&<p className="text-sm font-semibold">Complete by {new Date(review.dueAt).toLocaleString("en-GB",{timeZone:"Europe/London"})} UK time.</p>}
        {receiptOnly&&<Button onClick={continueReview}>View report</Button>}
      </Card>

      {testMode&&submitted&&<Card className="space-y-3 p-5"><h2 className="text-lg font-semibold">Test complete</h2><p className="text-sm">In a real invitation, the inspector would review your response and issue the final report. No final PDF or real signature has been created in this test.</p></Card>}
      {!testMode&&(submitted||expired)&&<Card className="space-y-3 p-5">
        <h2 className="text-lg font-semibold">{review.finalisedAt?"Final report available":"Final report pending"}</h2>
        <p className="text-sm">{review.finalisedAt?(submitted?"Your final report is ready to download.":"The report was finalised without a tenant signature. No agreement is implied."):(submitted?"Your signed response is saved. The inspector will review any feedback and issue the final report.":"The review period has ended. The inspector will prepare the final report without a tenant signature.")}</p>
        {review.finalisedAt?<Button disabled={downloadBusy} onClick={()=>void downloadFinal()}>{downloadBusy?"Preparing download…":"Download report"}</Button>:<Button variant="outline" disabled={refreshingFinal} onClick={()=>void refreshFinal()}>{refreshingFinal?"Checking…":"Check if final report is ready"}</Button>}
        {review.finalisedAt&&<p className="text-xs text-ink-500">Large reports containing many photographs may take a moment to download.</p>}
        <ErrorNote error={downloadError}/>
      </Card>}
      {!receiptOnly&&<>
      {!testMode&&expired&&<Card className="border border-ink-200 p-6"><h2 className="text-lg font-semibold">The seven-day review period has ended</h2><p className="mt-2 text-sm">No signed response was received. This does not mean you agreed with the report. Contact your inspector if you need to raise a concern.</p></Card>}
      {submitted && !testMode && (
        <Card className="border border-ok bg-ok-soft p-6">
          <div className="flex gap-3">
            <CheckCircle2 className="size-6 shrink-0 text-ok" />
            <div>
              <h2 className="text-lg font-semibold">Thank you, {draft.name}</h2>
              <p className="mt-1 text-sm">
                Submitted {new Date(review.tenant.submittedAt!).toLocaleString("en-GB")}. Your
                comments, photographs and signature are recorded below.
              </p>
              <p className="mt-2 text-xs">
                For a later correction, contact your inspector. This response cannot be edited.
              </p>
            </div>
          </div>
        </Card>
      )}

      {!locked&&review.dueAt&&<p className="text-sm">Review and sign by {new Date(review.dueAt).toLocaleString("en-GB",{timeZone:"Europe/London"})} UK time.</p>}
      {report.rooms.length > 0 && <TenantSections sections={sections} />}
      <section id="inspection-overview" tabIndex={-1} className="tenant-section-target space-y-4">
      <RoomGlossary />
      {report.summary && (
        <Card className="p-5">
          <h2 className="mb-2 font-semibold">Inspection summary</h2>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink-700">
            {report.summary}
          </p>
        </Card>
      )}

      <Images urls={report.photoUrls ?? []} label="Property" />
      <Card className="space-y-2 p-4"><h2 id="property-observations" className="tenant-section-target font-semibold">General property observations</h2><Textarea aria-label="General property observations" maxLength={5000} value={currentComment(null)} disabled={disabled} onChange={e=>comment(null,e.target.value)} placeholder="Add a property-wide observation"/>{photoArea(null,null,"property")}</Card>

      </section>

      {report.rooms.map((room, n) => (
        <section key={room.id} id={`room-${n}`} tabIndex={-1} className="tenant-section-target">
          <h2 className="mb-4 border-b-2 border-brand-800 pb-3 text-xl font-semibold">
            {room.name}
          </h2>
          <RoomGlossary />
          {room.notes && (
            <p className="mb-4 whitespace-pre-wrap text-sm text-ink-700">{room.notes}</p>
          )}
          <Images urls={room.photoUrls} label={room.name} />
          <Card className="mb-4 space-y-2 p-4"><label className="text-sm font-semibold">Room observation</label><Textarea disabled={disabled} maxLength={5000} value={currentComment(null,room.id)} onChange={e=>comment(null,e.target.value,room.id)} placeholder="Add a comment about this room"/>{photoArea(null,room.id,room.name)}</Card>
          <div className="space-y-4">
            {room.items.map((item) => (
              <Card key={item.id} className="overflow-hidden">
                <div className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold">
                      {item.name}
                      {item.quantity > 1 ? ` × ${item.quantity}` : ""}
                    </h3>
                    <div className="flex flex-wrap gap-2 text-xs">
                      {item.condition && <TenantRating value={item.condition} label={"Condition: "+CONDITION_LABELS[item.condition]}/>}
                      {item.cleanliness && (
                        <TenantRating value={item.cleanliness} label={"Cleanliness: "+CLEANLINESS_LABELS[item.cleanliness]}/>
                      )}
                    </div>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-ink-700">
                    {item.description || "No additional description recorded."}
                  </p>
                  {item.notes && (
                    <p className="mt-2 whitespace-pre-wrap text-sm text-brand-700">
                      Inspector’s notes: {item.notes}
                    </p>
                  )}
                  <Images urls={item.photoUrls} label={item.name} />
                </div>
                <div className="border-t border-ink-100 bg-brand-50/60 p-5">
                  <label
                    className="mb-2 flex items-center gap-2 text-xs font-semibold text-brand-800"
                    htmlFor={`comment-${item.id}`}
                  >
                    <MessageSquare className="size-3.5" />
                    Your observation
                  </label>
                  <Textarea
                    id={`comment-${item.id}`}
                    disabled={disabled}
                    maxLength={5000}
                    rows={2}
                    value={currentComment(item.id)}
                    onChange={(e) => comment(item.id, e.target.value)}
                    placeholder="Anything you would like to add about this item?"
                  />
                  {photoArea(item.id,null,item.name)}
                </div>
              </Card>
            ))}
          </div>
        </section>
      ))}

      {hasUtilities && (
        <section id="report-utilities" tabIndex={-1} className="tenant-section-target">
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Meters, keys & alarms</h2>
          <div className="space-y-4 text-sm">
            {report.meters.map((m, i) => (
              <div key={i}>
                <p>
                  <strong className="capitalize">{m.type.replace(/_/g, " ")}</strong> · Reading:{" "}
                  {m.reading || "Not recorded"} · Serial: {m.serialNumber || "Not recorded"}
                  {m.location && ` · ${m.location}`}
                </p>
                <Images urls={m.photoUrls ?? []} label={`${m.type} meter`} />
              </div>
            ))}
            {report.keys.map((k, i) => (
              <div key={`k${i}`}>
                <p>
                  {k.quantity} × {k.description}
                  {k.notes && ` — ${k.notes}`}
                </p>
                <Images urls={k.photoUrls ?? []} label={k.description} />
              </div>
            ))}
            {(report.alarms ?? []).map((a, i) => (
              <div key={`a${i}`}>
                <p>
                  <strong className="capitalize">{a.type.replace(/_/g, " ")}</strong> ·{" "}
                  {(a.status ?? "not recorded").replace(/_/g, " ")}
                  {a.location && ` · ${a.location}`}
                  {a.notes && ` — ${a.notes}`}
                </p>
                <Images urls={a.photoUrls ?? []} label={`${a.type} alarm`} />
              </div>
            ))}
          </div>
        </Card>
        </section>
      )}

      <section id="review-and-sign" tabIndex={-1} className="tenant-section-target border-t-2 border-brand-800 pt-6">
        <h2 className="text-xl font-semibold">Review & sign</h2>
        <p className="mt-2 text-sm text-ink-500">{draft.comments.length} observations · {draft.photos.length}/20 supporting photographs. Your uploads are shown against the relevant rooms or items above.</p>
        <div className="mt-5 space-y-6">
          <ReviewGuidance reportType={report.type}/>
          <Card className="p-5 sm:p-6">
            <h3 className="mb-4 font-semibold">Declaration & signature</h3>
            <p className="mb-5 text-sm leading-relaxed text-ink-700">{locked ? review.tenant.declaration : TENANT_DECLARATION}</p>
            <p className="mb-3 text-sm font-medium">{draft.comments.length || draft.photos.length || draft.approval==="with_observations" ? "Signing with observations" : "Approval without additional observations"}</p>
            {!locked&&!draft.comments.length&&!draft.photos.length&&<label className="mb-3 flex items-start gap-3 text-sm leading-relaxed"><input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-brand-800" disabled={disabled} checked={draft.approval==="with_observations"} onChange={e=>update({...draft,approval:e.target.checked?"with_observations":"approved"})}/> I’d like to add a comment or flag something I disagree with.</label>}
            {!locked&&needsComment&&<p className="mb-3 text-sm text-ink-700"><a href="#property-observations" className="font-semibold text-brand-800 underline">Add a comment</a> or a photo above so the inspector knows what to review.</p>}
            <label htmlFor="tenant-name" className="mb-2 block text-sm font-medium">
              Your full name
            </label>
            <Input
              id="tenant-name"
              autoComplete="name"
              value={draft.name}
              maxLength={150}
              disabled={disabled}
              onChange={(e) => update({ ...draft, name: e.target.value })}
            />
            {locked ? (
              review.tenant.signature && (
                <img
                  src={review.tenant.signature.url}
                  referrerPolicy="no-referrer"
                  alt={`Signature of ${draft.name}`}
                  className="tenant-signature-paper mt-4 h-32 max-w-full rounded-lg p-2 object-contain"
                />
              )
            ) : (
              <div className="mt-5">
                <p className="mb-2 text-sm font-medium">
                  {testMode?"Draw a sample signature (not your real signature)":"Draw your signature using your finger or mouse"}
                </p>
                {review.tenant.signature && !signature && !signatureCleared && (
                  <>
                    <p className="mb-2 text-xs text-ok">
                      Saved signature — draw below only to replace it.
                    </p>
                    <img
                      src={review.tenant.signature.url}
                      alt="Saved signature"
                      referrerPolicy="no-referrer"
                      className="tenant-signature-paper mb-3 h-20 max-w-full rounded-lg p-2 object-contain"
                    />
                  </>
                )}
                <TenantSignature
                  disabled={disabled}
                  onError={setError}
                  onChange={(blob) => {
                    setSignature(blob);
                    setError(null);
                    setSignatureCleared(!blob);
                    setDirty(true);
                  }}
                />
                <label className="mt-5 flex items-start gap-3 text-sm leading-relaxed">
                  <input
                    aria-label="Accept declaration"
                    type="checkbox"
                    className="mt-1 size-4 accent-brand-800"
                    checked={accepted}
                    disabled={disabled}
                    onChange={(e) => setAccepted(e.target.checked)}
                  />
                  {testMode?"I understand this is a test only and no actual agreement or signature will be recorded.":"I confirm the declaration above and understand that my signed response cannot be changed unless the inspector issues a new review."}
                </label>
              </div>
            )}
          </Card>
          {error !== null && <ErrorNote error={error} />}
          {(notice || busy) && (
            <output className="block text-sm font-medium text-brand-800">{busy || notice}</output>
          )}
          {!locked && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-white p-4 ring-1 ring-ink-100">
              <div>
                <p className="text-sm font-medium">
                  {dirty ? "Unsaved changes" : "Response ready to review"}
                </p>
                <p className="mt-1 text-xs text-ink-500">
                  {testMode?"Test changes stay in this browser until you reload.":"Saving keeps a draft. Submitting locks your response."}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button variant="outline" disabled={disabled} onClick={() => void persist(false)}>
                  <Save className="size-4" />
                  Save response
                </Button>
                <Button
                  disabled={
                    disabled ||
                    !accepted || needsComment ||
                    !draft.name.trim() ||
                    (!signature && (!draft.signatureAssetId || signatureCleared))
                  }
                  onClick={() => void persist(true)}
                >
                  <Send className="size-4" />
                  Sign & submit
                </Button>
              </div>
            </div>
          )}
        </div>
      </section>
      </>}
    </div>
  );
}

// Use the same four rating tones as the app's inspection controls and PDF.
const ratingTones:Record<string,"positive"|"caution"|"negative"|"neutral">={
 excellent:"positive",good:"positive",clean:"positive",generally_clean:"positive",
 fair:"caution",poor:"negative",damaged:"negative",very_poor:"negative",na:"neutral",
};
function TenantRating({value,label}:{value:string;label:string}){
 return <span className={"tenant-rating tenant-rating--"+(ratingTones[value]??"neutral")}>{label}</span>;
}
const conditionGlossary=[
 ["excellent","No notable wear or visible defect recorded."],
 ["good","Minor signs of age or ordinary use."],
 ["fair","Noticeable wear or marks; condition is mixed."],
 ["poor","Substantial deterioration or defects observed."],
 ["damaged","Specific damage or fault has been recorded."],
 ["na","Rating does not apply to this entry."],
] as const;
const cleanlinessGlossary=[
 ["clean","No notable dirt or residue visible."],
 ["generally_clean","Mostly clean, with minor localised residue."],
 ["fair","Some cleaning apparent; visible dust or marks remain."],
 ["poor","Noticeable soiling; further cleaning needed."],
 ["very_poor","Heavy soiling; substantial cleaning needed."],
 ["na","Rating does not apply to this entry."],
] as const;
function RoomGlossary(){
 return <details className="mb-4 rounded-lg border border-ink-200 bg-white p-3 text-sm">
   <summary className="cursor-pointer font-semibold text-brand-800">Glossary of condition and cleanliness terms</summary>
   <div className="mt-3 grid gap-4 sm:grid-cols-2">
     <div><h3 className="mb-2 font-semibold">Condition</h3><dl className="space-y-2">
       {conditionGlossary.map(([value,meaning])=><div key={value}><dt><TenantRating value={value} label={CONDITION_LABELS[value]}/></dt><dd className="mt-1 text-xs leading-relaxed text-ink-700">{meaning}</dd></div>)}
     </dl></div>
     <div><h3 className="mb-2 font-semibold">Cleanliness</h3><dl className="space-y-2">
       {cleanlinessGlossary.map(([value,meaning])=><div key={value}><dt><TenantRating value={value} label={CLEANLINESS_LABELS[value]}/></dt><dd className="mt-1 text-xs leading-relaxed text-ink-700">{meaning}</dd></div>)}
     </dl></div>
   </div>
   <p className="mt-3 text-xs leading-relaxed text-ink-500">Not recorded means no assessment was supplied. N/A means not applicable. Photographs and ratings support the written record; they do not establish safety or operation.</p>
 </details>;
}

function ReviewGuidance({reportType}:{reportType:string}){
 const relevant=GUIDANCE_NOTES.filter(p=>["Fair wear and tear","End-of-tenancy preparation",reportType==="check_in"?"The check-in":reportType==="check_out"?"The check-out":"The mid-term"].includes(p.title));
 const groups=[
  {title:"Disclaimer & inspection scope",intro:DISCLAIMER_INTRO,points:DISCLAIMER_POINTS},
  {title:"Safety and compliance",intro:SAFETY_INTRO,points:SAFETY_NOTICES},
  {title:"Review and report-use terms",intro:TERMS_INTRO,points:TERMS},
  {title:"Guidance for tenants",intro:"Please read the guidance relevant to your inspection.",points:[...relevant,...(reportType==="check_in"||reportType==="check_out"?[...INVENTORY_TENANCY_GUIDANCE,...INVENTORY_CARE_GUIDANCE]:[])]},
 ];
 return <Card className="space-y-3 p-5"><h3 className="font-semibold">Important information before signing</h3>
   {groups.map(group=><details key={group.title} open className="rounded-lg border border-ink-200 p-3 text-sm">
    <summary className="cursor-pointer font-semibold text-brand-800">{group.title}</summary>
    <p className="mt-3 leading-relaxed">{group.intro}</p>
    <div className="space-y-3">{group.points.map(point=><div key={point.title} className="pt-3"><h4 className="font-semibold">{point.title}</h4><p className="mt-1 leading-relaxed">{point.body}</p></div>)}</div>
   </details>)}
 </Card>;
}

type TenantSection = { id: string; name: string };

function TenantSections({ sections }: { sections: TenantSection[] }) {
  const bar = useRef<HTMLElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState(sections[0]?.id);

  useEffect(() => {
    const nav = bar.current;
    const form = nav?.closest<HTMLElement>("[data-tenant-review-form]");
    if (!nav || !form) return;
    const targets = sections
      .map(({ id }) => document.getElementById(id))
      .filter((target): target is HTMLElement => target !== null && form.contains(target));
    let frame: number | undefined;
    const update = () => {
      frame = undefined;
      const cutoff = nav.getBoundingClientRect().bottom + 28;
      let current = targets[0]?.id;
      for (const target of targets) {
        if (target.getBoundingClientRect().top > cutoff) break;
        current = target.id;
      }
      const last = targets[targets.length-1];
      // Near the bottom, a short sign-off section might not reach the bar at all.
      if (last && window.scrollY > 0 && document.documentElement.scrollHeight - window.scrollY - window.innerHeight <= 2
        && last.getBoundingClientRect().top < window.innerHeight) current = last.id;
      setActiveId(current);
    };
    const schedule = () => {
      if (frame === undefined) frame = requestAnimationFrame(update);
    };
    const measure = () => {
      form.style.setProperty("--tenant-section-offset", `${Math.ceil(nav.getBoundingClientRect().height + 16)}px`);
      schedule();
    };
    const size = new ResizeObserver(measure);
    size.observe(form);
    size.observe(nav);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    measure();
    return () => {
      size.disconnect();
      form.style.removeProperty("--tenant-section-offset");
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [sections]);

  useEffect(() => {
    const row = rail.current;
    const active = row?.querySelector("[aria-current='location']");
    if (!row || !active) return;
    const chip = active.getBoundingClientRect();
    const view = row.getBoundingClientRect();
    if (chip.left < view.left || chip.right > view.right) {
      // Scroll just the room rail, never the report itself.
      row.scrollLeft += chip.left - view.left - (view.width - chip.width) / 2;
    }
  }, [activeId, sections]);

  return (
    <nav aria-label="Report sections" ref={bar} className="tenant-sections">
      <div className="tenant-sections-rail" ref={rail}>
        {sections.map(({ id, name }) => (
          <a key={id} href={`#${id}`} aria-current={activeId === id ? "location" : undefined}>
            {name}
          </a>
        ))}
      </div>
    </nav>
  );
}

function Images({ urls, label }: { urls: string[]; label: string }) {
  if (!urls.length) return null;
  return (
    <div className="my-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
      {urls.map((url, i) => (
        <a
          key={`${i}-${url}`}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-lg border border-ink-100 bg-white"
        >
          <img
            loading="lazy"
            src={url}
            alt={`${label} photograph ${i + 1}`}
            referrerPolicy="no-referrer"
            className="h-40 w-full rounded-lg object-contain"
          />
        </a>
      ))}
    </div>
  );
}

function TenantPhotoButton({label,disabled,onFiles}:{label:string;disabled:boolean;onFiles:(files:FileList)=>void}){
 const input=useRef<HTMLInputElement>(null);
 return <div className="space-y-1">
 <Button type="button" variant="outline" className="min-h-12 w-full justify-center sm:w-auto" disabled={disabled} onClick={()=>input.current?.click()}><Camera className="size-4"/>Upload photos — {label}</Button>
 <input ref={input} type="file" multiple accept="image/*,.heic,.heif,.heics,.heifs" aria-label={"Upload photos for "+label} disabled={disabled} className="sr-only" onChange={e=>{if(e.currentTarget.files?.length)onFiles(e.currentTarget.files);e.currentTarget.value="";}}/>
 <p className="text-xs text-ink-500">Photos will be attached to this section.</p>
 </div>;
}

