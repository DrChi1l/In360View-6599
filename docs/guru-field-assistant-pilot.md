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
