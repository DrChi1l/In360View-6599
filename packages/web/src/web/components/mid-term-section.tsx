import { useState } from "react";
import { midTermSections } from "../../api/lib/mid-term";
import { useSaveRoomBatch } from "../queries/inspection";
import { GuruPhotoSort } from "./guru-photo-sort";
import { PhotoGrid } from "./photo-grid";
import { Button } from "./ui/button";
import { Card, Field, Textarea } from "./ui/field";
import { ErrorNote } from "./empty-state";

type Item = { id: string; name: string; description: string | null; notes: string | null };
type Section = { id: string; name: string; items: Item[] };

export function MidTermSection({
  reportId,
  room,
  locked,
  onDirty,
}: {
  reportId: string;
  room: Section;
  locked: boolean;
  onDirty: (id: string, dirty: boolean) => void;
}) {
  const template = midTermSections.find((s) => s.name === room.name);
  const [edits, setEdits] = useState<Record<string, Partial<Item>>>({});
  const save = useSaveRoomBatch(reportId);
  if (!template) return null;
  function change(id: string, fields: Partial<Item>) {
    setEdits((previous) => ({ ...previous, [id]: { ...previous[id], ...fields } }));
    onDirty(room.id, true);
  }
  return (
    <Card className="space-y-3 p-4">
      {room.name === "Reception Rooms & Bedrooms" && (
        <h2 className="font-semibold">4. INTERIOR CONDITION</h2>
      )}
      <h3 className="font-semibold">{room.name}</h3>
      <fieldset disabled={locked || save.isPending} className="space-y-3">
        {room.items.map((original) => {
          const item = { ...original, ...edits[original.id] };
          const options = template.rows.find((row) => row.name === original.name)?.options ?? [];
          return (
            <fieldset key={original.id} className="border-t pt-2">
              {options.length > 0 && (
                <legend className="text-sm font-medium">{original.name}</legend>
              )}
              <div className="flex flex-wrap gap-3">
                {options.map((option) => (
                  <label key={option} className="flex min-h-10 items-center gap-1.5 text-sm">
                    <input
                      type="checkbox"
                      className="size-4 accent-brand-800"
                      checked={item.description === option}
                      onChange={() =>
                        change(original.id, {
                          description: item.description === option ? null : option,
                          notes: null,
                        })
                      }
                    />
                    {option}
                  </label>
                ))}
              </div>
              {(!options.length || item.description === "Observed") && (
                <Field label={options.length ? "Details" : "Repairs Needed"}>
                  <Textarea
                    maxLength={4000}
                    value={item.notes ?? ""}
                    onChange={(e) => change(original.id, { notes: e.target.value })}
                  />
                </Field>
              )}
            </fieldset>
          );
        })}
      </fieldset>
      {Object.keys(edits).length > 0 && (
        <Button
          disabled={save.isPending || locked}
          onClick={() =>
            save.mutate(
              {
                roomId: room.id,
                items: Object.entries(edits).map(([id, fields]) => ({ id, ...fields })),
              },
              {
                onSuccess: () => {
                  setEdits({});
                  onDirty(room.id, false);
                },
              },
            )
          }
        >
          {save.isPending ? "Saving…" : "Save section"}
        </Button>
      )}
      <ErrorNote error={save.error} />
      <GuruPhotoSort reportId={reportId} roomId={room.id} roomName={room.name} items={room.items} locked={locked}/>
      <PhotoGrid
        scope={{ reportId, roomId: room.id, itemId: null }}
        locked={locked}
        emptyLabel="Add section photos"
      />
    </Card>
  );
}
