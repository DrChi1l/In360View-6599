import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, ImagePlus, Loader2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { client, orpc } from "../lib/api";
import { applyPhotoOrder, compareInspectionPhotoOrder, photoOrderGroups } from "../../shared/inspection-photo-order";
import { PhotoOrderEditor } from "./photo-order-editor";
import { enqueuePhoto, onPhotoUploaded, pendingFor, retryFailed, removeQueued, beginPhotoPreparation, endPhotoPreparation, type QueuedPhoto } from "../lib/photo-queue";
import { DUPLICATE_PHOTO } from "../../shared/photo-duplicate";
import { useRemovePhoto, useUpdateCaption } from "../queries/photos";
import { useReport } from "../queries/reports";
import { orderReportPhotos } from "../lib/photo-order";
import { Spinner } from "./empty-state";
import { PhotoLightbox, type LightboxPhoto } from "./photo-lightbox";
import { Button } from "./ui/button";

const refreshTimers=new WeakMap<ReturnType<typeof useQueryClient>,Map<string,ReturnType<typeof setTimeout>>>();
function refreshReportOnce(cache:ReturnType<typeof useQueryClient>,reportId:string){let timers=refreshTimers.get(cache);if(!timers){timers=new Map();refreshTimers.set(cache,timers);}if(timers.has(reportId))return;timers.set(reportId,setTimeout(()=>{timers!.delete(reportId);void cache.invalidateQueries({queryKey:orpc.photos.key()});void cache.invalidateQueries({queryKey:orpc.reports.get.key({input:{id:reportId}})});void cache.invalidateQueries({queryKey:orpc.documents.key()});},300));}

type Scope = {
  reportId: string;
  roomId?: string | null;
  itemId?: string | null;
  /** A grid can also belong to one meter reading, set of keys or alarm check. */
  meterId?: string | null;
  keyId?: string | null;
  alarmId?: string | null;
};

/** Local queue entries rendered as thumbnails until storage confirms them. */
function usePendingPhotos(scope: Scope) {
  const [pending, setPending] = useState<QueuedPhoto[]>([]);
  const reload = useCallback(() => {
    void pendingFor(scope.reportId, scope.roomId ?? null, scope.itemId ?? null, {
      meterId: scope.meterId,
      keyId: scope.keyId,
      alarmId: scope.alarmId,
    }).then(next=>setPending(old=>old.length===next.length&&old.every((r,i)=>r.id===next[i].id&&r.attempts===next[i].attempts&&r.lastError===next[i].lastError)?old:next));
  }, [scope.reportId, scope.roomId, scope.itemId, scope.meterId, scope.keyId, scope.alarmId]);

  useEffect(() => {
    reload();
    const off = onPhotoUploaded(id => {if(id===scope.reportId)reload();});
    const timer = window.setInterval(reload, 4000);
    return () => {
      off();
      window.clearInterval(timer);
    };
  }, [reload,scope.reportId]);

  return { pending, reload };
}

function QueuedThumb({ entry }: { entry: QueuedPhoto }) {
  const url = useMemo(() => URL.createObjectURL(entry.thumb), [entry.thumb]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return (
    <div className="relative aspect-square overflow-hidden rounded-[10px] bg-ink-100">
      <img src={url} alt="" className="size-full object-cover opacity-70" />
      <span className="absolute inset-x-1 bottom-1 flex items-center justify-center gap-1 rounded-full bg-brand-800/90 py-0.5 text-[10px] font-medium text-white">
        {entry.attempts >= 8 ? entry.lastError===DUPLICATE_PHOTO?"Duplicate":"Stuck" : <Loader2 className="size-3 animate-spin" />}
        {entry.attempts >= 8 ? null : "Saving"}
      </span>
    </div>
  );
}

export function PhotoGrid({
  scope,
  locked,
  className,
  columns = "grid-cols-3 md:grid-cols-6",
  emptyLabel = "No photos yet.",
  prepareScope,
}: {
  scope: Scope;
  locked?: boolean;
  className?: string;
  columns?: string;
  emptyLabel?: string;
  /** Persist a newly added evidence row only after files have actually been chosen. */
  prepareScope?:()=>Promise<unknown>;
}) {
  const queryClient = useQueryClient();
  const query = useReport(scope.reportId);
  const { pending, reload } = usePendingPhotos(scope);
  const [viewer, setViewer] = useState<{ id: string; ordered: boolean } | null>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileErrors, setFileErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(0);
  const [visible,setVisible]=useState(60);
  const [reordering,setReordering]=useState(false);

  useEffect(
    () =>
      onPhotoUploaded((reportId) => {
        if (reportId !== scope.reportId) return;
        refreshReportOnce(queryClient,reportId);
      }),
    [queryClient, scope.reportId],
  );

  /**
   * Opening a photo anywhere in an inspection slides through the whole
   * report — room by room, then item by item — rather than only the handful
   * in this one grid. The report query is already cached by the page, so the
   * ordered list costs nothing extra.
   */
  const report = query;
  const ordered = useMemo(
    () =>
      viewer?.ordered ? orderReportPhotos({
        frontPhoto: report.data?.frontPhoto ?? null,
        rooms: report.data?.rooms ?? [],
        photos: report.data?.photos ?? [],
      }) : [],
    [report.data,viewer?.ordered],
  );

  // Room-level grids must not swallow the photos attached to their items.
  const photos = useMemo(()=>(query.data?.photos??[]).filter(p=>{
    if(scope.meterId||scope.keyId||scope.alarmId)return (!scope.meterId||p.meterId===scope.meterId)&&(!scope.keyId||p.keyId===scope.keyId)&&(!scope.alarmId||p.alarmId===scope.alarmId);
    return !p.meterId&&!p.keyId&&!p.alarmId&&(p.roomId??null)===(scope.roomId??null)&&(p.itemId??null)===(scope.itemId??null);
  }).sort(compareInspectionPhotoOrder),[query.data?.photos,scope.roomId,scope.itemId,scope.meterId,scope.keyId,scope.alarmId]);

  const removePhoto = useRemovePhoto(scope.reportId);
  const updateCaption = useUpdateCaption(scope.reportId);

  /**
   * A photo uploaded seconds ago may not be in the cached report yet, so the
   * viewer falls back to this grid's own list for it.
   */
  const scopeList = useMemo<LightboxPhoto[]>(
    () => photos.map((p) => ({ id: p.id, caption: p.caption, thumbUrl: p.thumbUrl, fullUrl: p.fullUrl })),
    [photos],
  );
  const viewerPhotos = viewer?.ordered ? ordered : scopeList;

  const viewerIndex = viewer ? viewerPhotos.findIndex(p => p.id === viewer.id) : -1;

  function openPhoto(id: string) {
    const list=orderReportPhotos({frontPhoto:report.data?.frontPhoto??null,rooms:report.data?.rooms??[],photos:report.data?.photos??[]});
    setViewer({ id, ordered: list.some(p => p.id === id) });
  }

  // Compression is pooled across workers, so hand it every file at once rather
  // than waiting for each one — a burst of 20 photos lands in about the time
  // the old sequential loop took for four.
  async function handleFiles(files: FileList | null) {
    if (!files?.length) return;
    const list = Array.from(files);
    setFileErrors([]);
    beginPhotoPreparation(scope.reportId,list.length);
    setBusy((n) => n + list.length);
    try{if(prepareScope)await prepareScope();}
    catch(error){
      setFileErrors([error instanceof Error?error.message:"Unable to prepare the evidence row. Please choose the photos again."]);
      for(const _ of list)endPhotoPreparation(scope.reportId);
      setBusy(n=>Math.max(0,n-list.length));return;
    }
    await Promise.all(
      list.map(async (file) => {
        try {
          await enqueuePhoto(file, {
            reportId: scope.reportId,
            roomId: scope.roomId ?? null,
            itemId: scope.itemId ?? null,
            meterId: scope.meterId ?? null,
            keyId: scope.keyId ?? null,
            alarmId: scope.alarmId ?? null,
          });
        } catch (error) {
          const reason = error instanceof Error ? error.message : "Unable to prepare this image.";
          setFileErrors(previous => [...previous, `${file.name}: ${reason}`]);
        } finally {
          endPhotoPreparation(scope.reportId);
          setBusy((n) => Math.max(0, n - 1));
          reload();
        }
      }),
    );
    reload();
  }

  const groups=photoOrderGroups(photos);
  const mayReorder=!locked&&!query.error&&query.data?.report.status==="draft"&&!query.data?.report.lockedAt&&!query.data?.signatures.length&&!query.data?.tenantReviewStatus&&!busy&&!pending.length&&groups.length===1&&groups[0]!.photos.length===photos.length;
  async function saveOrder(before:string[],orderedIds:string[]){
    try{
      await client.inspection.reorderDraftPhotographs({reportId:scope.reportId,before,ordered:orderedIds});
      const queryKey=orpc.reports.get.key({input:{id:scope.reportId}});
      await queryClient.cancelQueries({queryKey});
      queryClient.setQueryData<NonNullable<typeof query.data>>(queryKey,old=>old&&({...old,photos:applyPhotoOrder(old.photos,orderedIds),pdfUrl:null}));
      setReordering(false);
      refreshReportOnce(queryClient,scope.reportId);
    }catch(error){void query.refetch();throw error;}
  }
  if(reordering)return <div className={cn("min-w-0",className)}><PhotoOrderEditor photos={photos} onSave={saveOrder} onCancel={()=>setReordering(false)} disabled={!mayReorder}/></div>;

  return (
    <div className={cn("min-w-0", className)}>
      {!locked && (
        <div className="mb-2.5 flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            onClick={() => cameraRef.current?.click()}
            className="h-10 rounded-[10px] px-4"
          >
            <Camera className="size-4" />
            Take photo
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => fileRef.current?.click()}
            className="h-10 rounded-[10px] border-ink-200 px-4"
          >
            <ImagePlus className="size-4" />
            Upload
          </Button>
          {mayReorder&&<Button type="button" size="sm" variant="outline" className="h-10 rounded-[10px] border-ink-200 px-4" onClick={()=>setReordering(true)}>Reorder photos</Button>}
          {busy > 0 && (
            <span className="inline-flex items-center gap-1.5 text-[12px] text-ink-500">
              <Spinner /> compressing {busy}
            </span>
          )}
          <input
            ref={cameraRef}
            type="file"
            accept="image/*,.heic,.heif,.heics,.heifs"
            capture="environment"
            multiple
            hidden
            aria-label="Take a photograph"
            onChange={(e) => {
              void handleFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <input
            ref={fileRef}
            type="file"
            accept="image/*,.heic,.heif,.heics,.heifs"
            multiple
            hidden
            aria-label="Choose photographs to upload"
            onChange={(e) => {
              void handleFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
      )}

      {fileErrors.length > 0 && <p role="alert" className="mb-2 text-sm text-danger">{fileErrors.join(" · ")}</p>}
      {pending.some(entry => entry.lastError) && <p role="status" className="mb-2 text-sm text-danger">
        Photo upload: {pending.find(entry => entry.lastError)?.lastError}. Your queued photos remain saved on this device.
      </p>}
      {pending.some(entry=>entry.lastError&&entry.lastError!==DUPLICATE_PHOTO)&&!locked&&<Button type="button" variant="outline" size="sm" onClick={()=>void retryFailed(scope.reportId).then(reload)}>Retry photo uploads</Button>}
      {query.error&&<p role="alert" className="text-sm text-danger">Unable to load photos. <button type="button" className="underline" onClick={()=>void query.refetch()}>Retry</button></p>}
      {photos.length === 0 && pending.length === 0 ? (
        <p className="text-[13px] text-ink-500">{emptyLabel}</p>
      ) : (
        <div className={cn("grid gap-2", columns)}>
          {pending.map((entry) => (
            <div key={entry.id}><QueuedThumb entry={entry} />{entry.lastError===DUPLICATE_PHOTO&&!locked&&<Button type="button" size="sm" variant="outline" className="mt-1 w-full text-xs" onClick={()=>void removeQueued(entry.id).then(reload)}>Remove duplicate</Button>}</div>
          ))}
          {photos.slice(0,visible).map((photo) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => openPhoto(photo.id)}
              className="group relative aspect-square overflow-hidden rounded-[10px] bg-ink-100"
            >
              <img
                src={photo.thumbUrl}
                alt={photo.caption ?? "Inspection photo"}
                loading="lazy"
                decoding="async"
                className="size-full object-cover transition-transform duration-150 group-hover:scale-[1.03]"
              />
              {photo.caption && (
                <span className="absolute inset-x-0 bottom-0 truncate bg-ink-900/60 px-1.5 py-1 text-left text-[10px] text-white">
                  {photo.caption}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {photos.length>visible&&<Button type="button" size="sm" variant="outline" onClick={()=>setVisible(n=>n+60)} className="mt-2">Show more photos ({photos.length-visible})</Button>}
      {viewer && viewerIndex >= 0 && (
        <PhotoLightbox
          photos={viewerPhotos}
          index={viewerIndex}
          onIndexChange={(index) => {
            const next = viewerPhotos[index];
            if (next) setViewer((v) => (v ? { ...v, id: next.id } : v));
          }}
          onClose={() => setViewer(null)}
          onDelete={
            locked
              ? undefined
              : (photo) => {
                  removePhoto.mutate(
                    { id: photo.id },
                    { onSuccess: () => setViewer(v => v?.id === photo.id ? null : v) },
                  );
                }
          }
          deleting={removePhoto.isPending}
          onCaptionSave={
            locked
              ? undefined
              : (photo, caption) => updateCaption.mutate({ id: photo.id, caption })
          }
          savingCaption={updateCaption.isPending}
        />
      )}
    </div>
  );
}
