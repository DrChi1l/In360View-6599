# Guru local intelligence lab

This is an independent, experimental model adapter, not a production web endpoint. It uses Node.js 20+ and Ollama on the same machine; no external inference APIs, database credentials or API keys are needed. The website's rule-based Guru remains available if the local model is off.

1. Install Ollama from https://ollama.com/download.
2. Set OLLAMA_NO_CLOUD=1 for the Ollama process and restart it. Keep OLLAMA_HOST bound to loopback (127.0.0.1). Do not expose port 11434 publicly.
3. Download the model once: `ollama pull qwen3-vl:8b`. Check the model's licence and hardware requirements before commercial use.
4. In the repository root, run:
   - `node --test tools/guru-local/guru.test.mjs` (mocked local-model tests)
   - `echo "Minor scuffs on lower wall; no testing undertaken" | node tools/guru-local/guru.mjs rewrite`
   - `node tools/guru-local/guru.mjs vision /path/to/sample.jpg "Kitchen worktop"`

Use synthetic notes and non-confidential test photos at first. Output is an unverified draft, not a report, and must never be automatically applied. CLI output may remain in terminal scrollback; no persistent logging is implemented by this adapter. Check Ollama's own logging and host security before using sensitive information.

Evaluate on at least 30 varied, independently annotated photographs and text cases (including blur, reflections, ambiguous marks, measurements and negations). Track unsupported observations, missed defects and meaning changes, plus latency. The model is not trained on In360View data; instructions are not fine-tuning. Do not enable customer use until evaluation, authorisation, data isolation, and a secure deployment design have been reviewed. A live website needs an online machine to run the model even though inference needs no external AI provider.


## Local visual Studio

After installing Ollama and downloading the model, run `node tools/guru-local/studio.mjs` from the repository root, then open http://127.0.0.1:8765. Choose any of the five specialist tasks, use synthetic data, inspect the draft and verification prompts, and copy the draft package. The Studio binds to loopback only, checks Host and Origin, rejects oversized inputs, does not log evidence, and does not call In360View.

The report editor has an experimental draft importer available **only in Vite development mode**, not in a deployed preview or production. Use a locally configured, isolated test backend and an unsigned synthetic report, open a room/item and paste the package. Confirm every observation before appending. The importer preserves existing notes and never changes ratings or signed reports. This is a manual transfer, not automatic online inference. No sensitive information should be tested until privacy and infrastructure checks are completed.

## Quality evaluation
See [EVALUATION.md](./EVALUATION.md) for the 30 synthetic text cases, local evaluation runner, human correction process and photo-testing requirements. No customer data is necessary.

## Specialist knowledge and reviewed examples
The local adapter adds curated drafting rules for seven item categories (see knowledge.mjs). These are guidance, not evidence or model fine-tuning. In Studio, a reviewer can correct a draft, explicitly confirm that it is a non-identifiable synthetic example, and manually copy a structured record for future evaluation or dataset preparation. No images, automatic uploads, database writes or model training occur. Keep approved examples private and separate from held-out tests.

## Windows performance profile
In two separate PowerShell windows at the repository root, use `powershell -ExecutionPolicy Bypass -File tools/guru-local/start-ollama.ps1` (quit the existing Ollama tray app/server first), and `powershell -ExecutionPolicy Bypass -File tools/guru-local/start-studio.ps1`. The first script resolves the installed executable directly and explicitly disables cloud; the second defaults to 8192 context for an 8 GB GPU. Set GURU_CONTEXT=16384 before launching for full-size or paired images if needed. The Studio has Fast (1200 px), Balanced (1600 px), and Original photo modes; compare timings and factual accuracy on the same evidence. Original files are never changed. The browser resizes only the inference copy; CLI evaluation uses original photos. Do not assume a smaller copy preserves every defect. All drafts now show timing metrics, and reviewed example exports contain the chosen review outcome and resolution metadata. No real photos are committed to this repository.
