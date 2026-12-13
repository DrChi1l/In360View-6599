# Guru field assistant: pilot
Goal: turn the clerk’s evidence into a reviewable draft in the same workspace, so the clerk spends time observing rather than re-entering information.

## First slice: room notes
New offline drafts only. Enter several lines with item names in one box, optionally using the phone keyboard’s dictation feature where available. Preview the exact notes on the matching items before applying. Never infer a rating, write to a missing or ambiguous match, replace existing notes, complete a room, generate a PDF, or send anything. Text is applied through existing local autosave; In360View does not access the microphone or record audio in this slice. Keyboard dictation connectivity and processing are governed by the device settings and must not be claimed to work offline on every phone.

## Next slices
- Bring prior inspection forward as a reference, leaving each current observation unverified until the clerk checks it. Draft changes and flag missing evidence, without judging damage, safety, compliance or responsibility.
- In the selected room, capture wide overviews explicitly and trial item suggestions for unassigned photos. Keep uncertain images for review and never silently attach safety-critical evidence. Do not add an Ollama server dependency to the offline core.
- After the clerk reviews edits, assemble the draft using original evidence, approved notes and existing signatures/export workflows. No auto-send.

## Release checks
- Run the same fictional room manually and with Guru on iPhone and Android. Measure elapsed time from opening the room to approving it, corrections, misassigned notes/photos, and anything important omitted. Aim to cut retyping materially before claiming time saved. Check a restart in airplane mode, then sync and compare the final notes against the approved ones. Do not use tenant material.
- Keep photo suggestions unreleased until a separate fresh-property set has 200+ clear photos and crosses the 85% threshold with wrong and skipped cases counted as misses. Sample hard negatives, especially similar-looking ceiling fixtures.

## UK competitive priority
Inventory Hive already publishes offline mobile workflows and paperless tenant feedback; InventoryBase lists established reporting, imports/comparisons, and optional transcription. Avoid a generic AI claim or a features checklist. The initial group is independent UK clerks who want to leave with less retyping, keep the evidence they captured, and share a report the receiving agent can trust.

First measurable sequence: prepare a dummy job → do the inspection fully offline → review missing inputs before leaving → reconnect and synchronise once → verify all images in a large PDF → test the intended tenant's comment/photo/signature flow → deliver the final output to the authorised account. Re-run on both phone platforms and record completion time, callbacks to fix omissions, and whether any evidence or corrections were lost. Track inspection-to-ready time against the existing workflow before making sales claims. Keep app changes in this draft until the phone flow is verified.

The advisory Before you leave panel now distinguishes rooms not marked complete, missing item ratings, missing room-linked evidence, and normal photos waiting to sync. It does not alter the finish gate, mutate photos or assessments, or certify anything. Do not assume every item needs a photo: a room overview or valid item photo is counted as evidence for that room.

## Train while using: keep the two engines distinct
The 13/16 score came from the Windows-local `guru-sort-v2` Ollama model on one property's images. It is not a score for the native iPhone/Android classifier. This draft makes native suggestions confirmation-only and adds an optional, verified correction batch using the existing on-device visual feature library. It stores no extra image copies and does not retrain Ollama or copy corrections to other accounts/devices.
Before trialling the exact Ollama model inside mobile, design a separate, owner-only consented job path to an authenticated Windows worker. The Windows worker initiates the connection; never expose Ollama's port to the internet. Start with fictional images, retain manual sorting offline and when unreachable, and test job access, deletion and expiry before real evidence. No external upload or customer-facing release is enabled by this draft.
