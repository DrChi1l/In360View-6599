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
