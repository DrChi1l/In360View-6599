# Guru inventory photo recognition

## Current implementation
Apple Vision full-frame labels, UK property inventory taxonomy, conservative candidate ranking, centre-crop second pass for manual review, in-batch similarity to manually confirmed local photographs. No external model provider. No model weights trained yet.

## Evidence and labels
Inventory report examples informed terminology and intended-subject rules: wide room views vs close-up evidence, door hardware/frame/skirting, ceiling/light fitting, sockets/switches, kitchen units/worksurfaces, appliances, sanitary fittings. No customer report, photograph, address, signature, name, or other private data is included in the repository. Keep source documents and image sets private.

## Training dataset
Use original photos with permission for model development. Each row: anonymous property group, room category, canonical item, optional alternate category, framing (overview/detail/ambiguous), clerk-confirmed intended subject. Include ambiguous and unrecognisable examples as such. Use separate property groups for training, validation and test; never split near-duplicate photos of one property across these groups. Keep manual review and no automatic condition/damage claims.

## Evaluation
Track correct first-choice assignments, correct suggestions among top three, auto-suggestion precision, review rate, and processing time. Compare the same held-out photos to the existing version. Tune thresholds only on validation data. Publish no accuracy or time-saving claim until measured. Aim for high precision at useful coverage, not forced assignments.

## Next development
Collect consented labelled image samples and clerk corrections; train a property-specific classifier or image-text retrieval model, export to Core ML for iOS and an equivalent Android runtime. Introduce private versioned dataset storage and opt-in feedback; evaluate on previously unseen properties before release. 

## Seven-report study
Reviewed seven uploaded check-in/check-out PDFs (706 pages): five check-ins including one differently structured report, and two check-outs. Six numbered reports yielded 571 extracted schedule rows and 3,823 distinct numbered photo references counted within individual reports (not verified unique images; some references repeat, and not every reference is linked to a parsed item). Common schedule headings include light fittings, general overview, walls, floor, ceiling, sockets/switches, windows/sills, radiators, internal doors, frames/skirting and storage. Added specialist hardware, kitchen drawers, sanitary accessories, consumer units, pull cords, bed bases and other categories. Expanded verified-observation vocabulary and guidance on separate cleanliness/condition, tenant disputes, and actual functional checks. No raw report data or photographs are committed. These are report-informed rules and vocabulary, not retrained Vision weights.
