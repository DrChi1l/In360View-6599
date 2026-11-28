import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { AlertCircle, ArrowRight, Check, CheckCircle2, Lock, StickyNote } from "lucide-react";
import { cn } from "@/lib/utils";
import { AppShell } from "../components/app-shell";
import { Button } from "../components/ui/button";
import { Card, Field, Textarea } from "../components/ui/field";
import { ErrorNote, Spinner } from "../components/empty-state";
import { PhotoGrid } from "../components/photo-grid";
import { useReport } from "../queries/reports";
import { useSaveRoomBatch } from "../queries/inspection";
import { shortAddress } from "../lib/format";
import {
  checklistOptions,
  checklistSection,
  isInspection,
  needsAction,
  sectionDone,
  type Answer,
} from "../../api/lib/checklist";
import RoomDetail from "./room-detail";
import type { ReportData } from "./inspection-detail";

/** One address for both: a section of a property inspection, or a room of any other report. */
export default function RoomRoute({ reportId, roomId }: { reportId: string; roomId: string }) {
  const query = useReport(reportId);
  const data = query.data;
  if (data && isInspection(data.report.type, data.report.reference) && data.rooms.some((r) => r.id === roomId)) {
    // A fresh editor for each section.
    return <InspectionSection key={roomId} data={data} roomId={roomId} />;
  }
  return <RoomDetail reportId={reportId} roomId={roomId} />;
}

type ItemEdit = { condition?: Answer | null; notes?: string };
type Edits = { items: Record<string, ItemEdit>; notes?: string; finished?: boolean };

const ANSWER_TONE: Record<string, string> = {
  good: "bg-ok text-white",
  fair: "bg-good text-white",
  poor: "bg-bad text-white",
  damaged: "bg-danger text-white",
};

/** One section: tick each line, add photos and notes. Edits save themselves. */
function InspectionSection({ data, roomId }: { data: ReportData; roomId: string }) {
  const [, navigate] = useLocation();
  const { report, property, rooms, photos } = data;
  const index = rooms.findIndex((r) => r.id === roomId);
  const room = rooms[index]!;
  const next = rooms[index + 1];
  const section = checklistSection(room.roomType);
  const locked = Boolean(report.lockedAt);
  const save = useSaveRoomBatch(report.id);

  // Only what was changed here is kept, and only that is saved, so an older copy of
  // the report can never overwrite answers given elsewhere (for example in the app).
  const [edits, setEdits] = useState<Edits>({ items: {} });
  const [opened, setOpened] = useState<Set<string>>(() => new Set());
  const [state, setState] = useState<"saved" | "pending" | "failed">("saved");
  const latest = useRef(edits);
  const dirty = useRef(false);
  const queue = useRef<Promise<boolean>>(Promise.resolve(true));

  const answerOf = (item: (typeof room.items)[number], from = edits) => {
    const edit = from.items[item.id];
    return edit && "condition" in edit ? edit.condition : item.condition;
  };

  /** Saves the latest edits, one request at a time. Resolves false when they are not saved. */
  function flush(): Promise<boolean> {
    queue.current = queue.current.then(async () => {
      if (!dirty.current) return true;
      dirty.current = false;
      const now = latest.current;
      const notes = now.notes ?? room.notes;
      try {
        await save.mutateAsync({
          roomId: room.id,
          room: {
            completed: sectionDone({
              completed: room.items.length === 0 && (room.completed || now.finished),
              notes,
              items: room.items.map((i) => ({ condition: answerOf(i, now) })),
            }),
            ...(now.notes === undefined ? {} : { notes: now.notes.trim() || null }),
          },
          items: Object.entries(now.items).map(([id, edit]) => ({ id, ...edit })),
        });
        if (!dirty.current) setState("saved");
        return true;
      } catch {
        dirty.current = true;
        setState("failed");
        return false;
      }
    });
    return queue.current;
  }
  const flushRef = useRef(flush);
  flushRef.current = flush;

  function change(update: (current: Edits) => Edits) {
    latest.current = update(latest.current);
    dirty.current = true;
    setEdits(latest.current);
    setState("pending");
  }
  const patchItem = (id: string, patch: ItemEdit) =>
    change((e) => ({ ...e, items: { ...e.items, [id]: { ...e.items[id], ...patch } } }));

  // Save a moment after the last change.
  useEffect(() => {
    if (!dirty.current) return;
    const timer = window.setTimeout(() => void flushRef.current(), 900);
    return () => window.clearTimeout(timer);
  }, [edits]);

  // Leaving the page saves what is left; closing the tab with unsaved edits asks first.
  useEffect(() => {
    window.scrollTo(0, 0);
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      void flushRef.current();
    };
  }, []);

  async function goOn() {
    // Finishing the notes section counts it as done: there may be no repairs to list.
    if (!locked && room.items.length === 0 && !room.completed) change((e) => ({ ...e, finished: true }));
    if (await flush()) navigate(next ? `/reports/${report.id}/rooms/${next.id}` : `/reports/${report.id}`);
  }

  const answered = room.items.filter((i) => answerOf(i)).length;

  return (
    <AppShell
      title={room.name}
      subtitle={[
        shortAddress(property),
        `Section ${index + 1} of ${rooms.length}`,
        room.items.length ? `${answered}/${room.items.length} answered` : null,
      ]
        .filter(Boolean)
        .join(" · ")}
      back={`/reports/${report.id}`}
      actions={
        locked ? (
          <Lock className="size-4 text-ok" aria-label="Locked" />
        ) : state === "failed" ? (
          <Button size="sm" variant="destructive" onClick={() => void flush()}>
            <AlertCircle className="size-4" />
            Not saved. Retry
          </Button>
        ) : state === "pending" ? (
          <Spinner className="text-ink-500" />
        ) : (
          <CheckCircle2 className="size-5 text-ok" aria-label="Saved" />
        )
      }
    >
      <div className="flex flex-col gap-3">
        <ErrorNote error={state === "failed" ? save.error : null} />

        {room.items.map((item) => {
          const answer = answerOf(item);
          const notes = edits.items[item.id]?.notes ?? item.notes ?? "";
          const open = opened.has(item.id) || Boolean(notes) || needsAction(answer);
          const hasPhotos = photos.some((p) => p.itemId === item.id);
          return (
            <Card key={item.id} className="flex flex-col gap-3 p-4">
              <fieldset disabled={locked}>
                <legend className="mb-2 text-[14px] font-semibold text-ink-900">{item.name}</legend>
                <div className="flex flex-wrap gap-2">
                  {checklistOptions(room.roomType, item.name, answer).map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={answer === option.value}
                      onClick={() => {
                        // Once open it stays open, so a changed tick does not hide what was typed.
                        if (needsAction(answer)) setOpened((s) => new Set(s).add(item.id));
                        patchItem(item.id, { condition: answer === option.value ? null : option.value });
                      }}
                      className={cn(
                        "inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold",
                        answer === option.value ? ANSWER_TONE[option.value] : "bg-ink-100 text-ink-700",
                      )}
                    >
                      {answer === option.value && <Check className="size-4" />}
                      {option.label}
                    </button>
                  ))}
                </div>
              </fieldset>

              {(!locked || hasPhotos) && (
                <PhotoGrid
                  scope={{ reportId: report.id, roomId: room.id, itemId: item.id }}
                  locked={locked}
                  emptyLabel=""
                />
              )}

              {open ? (
                <Textarea
                  value={notes}
                  disabled={locked}
                  maxLength={4000}
                  aria-label={`${section?.lineNotesLabel ?? "Notes"}: ${item.name}`}
                  placeholder={section?.lineNotesLabel ?? "Notes"}
                  onChange={(e) => {
                    setOpened((s) => new Set(s).add(item.id));
                    patchItem(item.id, { notes: e.target.value });
                  }}
                />
              ) : (
                !locked && (
                  <button
                    type="button"
                    onClick={() => setOpened((s) => new Set(s).add(item.id))}
                    className="inline-flex items-center gap-1.5 self-start text-[13px] font-medium text-brand-800"
                  >
                    <StickyNote className="size-4" />
                    Add note
                  </button>
                )
              )}
            </Card>
          );
        })}

        <Card className="flex flex-col gap-3 p-4">
          <Field label={section?.notesLabel ?? "Section notes"} htmlFor="section-notes">
            <Textarea
              id="section-notes"
              value={edits.notes ?? room.notes ?? ""}
              disabled={locked}
              maxLength={4000}
              rows={room.items.length ? 3 : 8}
              onChange={(e) => change((current) => ({ ...current, notes: e.target.value }))}
            />
          </Field>
          <PhotoGrid
            scope={{ reportId: report.id, roomId: room.id, itemId: null }}
            locked={locked}
            emptyLabel={room.items.length ? "No section photos." : "No photos yet."}
          />
        </Card>

        <Button size="lg" onClick={() => void goOn()} className="mb-2">
          {next ? <ArrowRight className="size-4" /> : <Check className="size-4" />}
          {next ? `Next: ${next.name}` : "Done"}
        </Button>
      </div>
    </AppShell>
  );
}
