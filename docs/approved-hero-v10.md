# Founder-approved Bleeding Ink V10 hero — source receipt

Scope: canonical Worker asset entrypoint, `website/index.html`, generated from `website/template.html`. The repository root HTML is a historical prelaunch draft and is not the Worker deployment target.

| Artifact | SHA-256 |
| --- | --- |
| Approved silent V10 MP4, no re-encoding | `11f5cf3d980fa7c9f052a693a479b08148b729e91be1a36a0d74592143cac42c` |
| Original owner reference (source only, not published) | `842089817dd04e22e1a9bf91235e5b5d81ece11a88986840871bacd1aa9f9901` |
| Exact original hero crop, PNG poster | `f32f6d04d13cce99d84cf24b12d84db3bfe3745aaebf0f2737ba6b0a8351dfd3` |

The MP4 is 768 × 1096 H.264, 24 fps, 312 frames, 13 seconds, no audio. The poster is 1024 × 1462, the unscaled source crop (x=0, y=74) verified pixel-for-pixel against the owner reference: excludes the reference's non-functional header/navigation. Current page navigation is semantic DOM. The approved clip plays once, retains its last frame, supports pause/replay, and falls back to the exact poster for reduced-motion, missing JavaScript, or playback failure. No replacement artwork, competing smoke canvas, payment, appointment transaction, contact claim, crawler-policy change, or public deployment is authorized by this source receipt.

Verification: Python preview regression suite, canonical template rebuild comparison, local deployment-surface audit, Node DOM/media simulation fixture, original poster pixel equality, exact MP4 hash and full frame decode. Browser playback and live runtime are separate gates; local Chromium executable unavailable, so no actual-browser pass is claimed. Existing independent review, exact-head checks, business verification, and release gates remain required.
