# Guru: offline phone vision pilot

This is an internal-only native build option. With `IN360VIEW_GURU_PHONE_VISION_PILOT=true` at Expo configuration and bundling, open a **new offline report → select a room → Guru photo suggestions**. Regular website and phone builds leave the pilot hidden, with no model downloads. This is not an update to Ask Guru chat on the website.

1. Enable the encrypted Offline workspace and use a fictional property, a new offline report and practice photos. Add appropriate room items.
2. Download the two pinned Qwen3-VL 2B Instruct files via Wi-Fi; approx 1.55 GB. The phone verifies the exact size and SHA-256 before installing each asset. Cancel or remove just the model without touching drafts or evidence. The system can reclaim cached models if storage is low.
3. Turn on Airplane Mode and turn Wi-Fi off. Select a room and one photo stored locally. A whole-frame copy is resized for inference; the original asset goes through the existing encrypted photo pipeline only if you explicitly confirm the suggestion. Nothing is synced by Guru. The usual manual controls remain available and are needed for uncertain suggestions. No model training or transfer of photos is involved.
4. Try tap vs basin, floor vs nearby fixtures, an oven, a wide room overview, a close-up of a safety device, an unclear shot, and cancelling midway. Confirm locally; reopen the draft and check the queue. Sync only by explicitly using the existing report sync when online. Check deny/retry when an item has reached its limit and confirm app backgrounding locks drafts as normal.
5. Run the same fresh held-out benchmark on supported iPhone and Android models. Capture first-choice accuracy on at least 200 clear photos spanning multiple properties (errors and abstentions count as misses), ambiguous review rate, latency, crashes and device/OS. Pass 85% before wider release; no automatic filing or safety recommendations. Offline reports must work unchanged if the model cannot load.

Native CI runs the locked version of `llama.rn`'s checksum-verifying artifact installer before prebuild. No native post-install is trusted globally: Bun's ordinary website build install does not fetch the artifacts. Mobile JS/Metro tests and simulated routing tests do not prove actual inference or memory performance on a phone. Qwen3-VL 2B is a mobile candidate, not the Windows `guru-sort-v2` model, and cannot inherit its scores.

- Model: [Qwen3-VL 2B Instruct GGUF, pinned revision](https://huggingface.co/Qwen/Qwen3-VL-2B-Instruct-GGUF/tree/52d6c8ffea26cc873ac5ad116f8631268d7eb503)
- Engine: [llama.rn](https://github.com/mybigday/llama.rn) (MIT); the Qwen model card lists Apache-2.0.
