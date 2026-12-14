# Light from the five rooms

The game ships five small environment maps under `src/world/environment/`. Vite fingerprints the WebP files referenced by `src/world/reflections.ts`. Ordinary builds and game startup use the checked-in captures.

| Probe | Capture point | Source |
| --- | --- | --- |
| foundry | Above the hot billet | `foundry()` with the workpiece on the anvil |
| crystal | The lip of the first shaft | `cavern()` at the gallery entrance |
| stall | Echo’s counter | `cavern()` in the shop pose |
| brass | The platform over the river | `brassDeeps()` |
| hush | The ledge at the last bell | `stillBell()` in its dark state |

## Regenerate after changing a set

Run `npm run reflections` with dependencies installed. This runs `node --import tsx scripts/environment/index.ts`. The command builds just the capture module in memory and compares its SHA-256, texture inputs, encoder options and stored file hashes. A cache hit exits before Chrome opens. A changed recipe recaptures the five rooms. A missing or changed WebP with the same recipe recaptures just that room. `npm run reflections -- --check` reports stale data without opening a browser. `npm run reflections -- --force` rerenders everything.

Capture needs local Chrome with WebGL 2 and readable floating-point targets. The browser receives only the in-memory module and textures over loopback. It uses a fixed seed and fixed pose times, without save data, audio, provider calls or account access. Review and keep `probes.json` with its five WebPs. A forced repeat matched all five files byte for byte on the test machine. Different GPU drivers can round pixels differently.

## What gets baked

`scripts/environment/capture.ts` uses the game’s meshes, light colours and fog. A second, offset bay of the same scenery closes the normally open camera side. Small emissive filaments stand in for the point lights. The heroes are omitted and the scenery is frozen at the chosen frame.

Three r187 renders six 256 × 256 faces at the probe and filters the radiance for six GGX roughness levels. Each level is reduced 4 × 4 in linear light. The packer accounts for the different X conventions of render targets and image cubemaps. It stores radiance from 0 to 4 in the sRGB transfer curve, with brighter peaks clipped. A near-lossless WebP contains 64, 32, 16, 8, 4 and 2 pixel faces on successive rows.

At load time the decoder unpacks the images once. Three receives a native prefiltered cube with explicit RGBA8 mip levels. Metals and glass sample gloss according to roughness. The last level provides directional diffuse colour to standard, Lambert and Phong materials. Room changes select a texture and intensity, so there is no recurring cube pass or runtime convolution. An unavailable image or a decode taking over 1.2 seconds leaves that room under the existing direct lights.

Each room shares one distant reflection field. It cannot follow the player’s exact position or reflect moving actors, new cuts, strikes or the opening of the last bell. Local moving illumination comes from game lights.

## Verification

`node --import tsx --test tests/environment.test.ts` covers packed faces, mips, checksums, directional diffuse colour, changing rooms and partial or total load failure.

The initial set occupied 102,114 bytes on disk and 655,200 bytes of GPU texel data across all five maps, excluding driver overhead. Eight matched frames at 1366 × 768 comparing this format against a 128-pixel WebP trial differed by at most 3 of 255 per RGB channel at the 99th percentile. Maximum frame RMS error was 0.90 of 255. The two encodings used different WebP settings.

In the isolated camera check on Intel UHD with Chrome ANGLE, the same eight views at high 1366 × 768 and low 390 × 844 each added zero draw calls. Cycling the five maps on a fixed view kept 39 shader programs. Corrupting the stall image, then all five images, left direct lighting visible without a WebGL error. Nine separate fetch, decode and unpack trials on loopback took 20.8 to 25.0 ms. The portrait trial used the desktop GPU. These figures cover the lighting change on the test scene before later camera and material work.

## Final pass

The sun follows a 5.6-unit half-width around the working area. `sun.ts` quantises its centre to one part in 1,024 of the camera span along each light axis. The PCF map refreshes more often for a strike or a step. Turning off soft shadows leaves the painted contact pools and skips the depth update and lookup. A single shader layout covers both choices. Only the near actors, tools, stall and anvil cast. The other shapes rely on baked light and the local contact pass.

`film.ts` samples the depth buffer in the second bloom pass. Four opposing pairs approximate contact in creases while cancelling sloped planes. The result shares a quarter-resolution target with bloom. The lens resolves edges using a local tangent, protects isolated marks and pulls the background out of focus behind the stall, crucible and tool. A single-sample colour target replaces the expensive multisample resolve. Light detail keeps a single blur pair, grade and dither. The inexpensive preset also uses a lower internal resolution. Fine edges can still alias in motion, notably the chain links. There is no history buffer.

`npm run reflections` regenerated the maps after the cloth, metal and wet stone changes. `node --import tsx --test tests/light.test.ts` checks registration over 216 metres, shadow selection and rebuilding on context restoration. For a real GPU check use `npm run verify:interruptions` and inspect the two camera tiers in the release evidence.
