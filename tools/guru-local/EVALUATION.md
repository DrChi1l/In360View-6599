# Guru accuracy and speed evaluation

Use only synthetic cases or photographs you are authorised to use. No real tenant records are needed.

Run a three-case smoke check first:
`node tools/guru-local/evaluate.mjs guru-smoke.json --smoke`

Run all thirty text cases:
`node tools/guru-local/evaluate.mjs guru-evaluation.json`

The output is a local JSON file. It includes timing, model drafts and individual review instructions. It never overwrites a file. Accuracy is intentionally null until a reviewer assesses the outputs.

For each case, mark reviewOutcome as pass, correction_required, or critical_failure. Store a corrected draft and reviewer notes only for synthetic examples. A critical failure includes altered measurements, reversed negation, fabricated damage, invented safety or functionality claims, or liability attribution. Never train directly on unreviewed output.

For photo evaluation, assemble at least 30 varied, independently annotated non-confidential photos: clear marks, ambiguous marks, reflections, blur, intact surfaces, stains, lighting variation and images with no visible defect. Use Studio, record the true observations before running the model, then review unsupported claims and missed visible findings. Do not grade cleanliness or infer functionality from an image.

Pilot release gates (proposed, not measured): zero critical failures on the selected evaluation set; at least 90% of drafts needing no factual correction; measure p50 and p95 latency on the target hardware; verify permissions, failure behaviour and human approval. A small test set does not prove safety or accuracy in real-world use. Repeat with a held-out set before expanding customer access.

For future fine-tuning keep approved examples separate from evaluation data, record source permissions, and exclude personal or identifiable property information. The current tool does not train the model.
