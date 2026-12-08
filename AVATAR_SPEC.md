# SEIKOH agent avatar + scene spec (v1)

Everything that makes an AI "someone" in the bench is data, not three.js code. A bigger engine (Godot, Unreal, Unity) can rebuild the same characters, faces and room from these files and keep the same MCP tools. three.js is just the first renderer.

## 1. Avatar spec: `src/avatars/<name>.json`
Each AI writes its own. Required: `name`, `palette`. Everything else has defaults.

| Field | Meaning | Unreal / Godot equivalent |
|---|---|---|
| `palette.body / trim / joints / face / glow` | Five colours: shell, accents, joints and hands, visor, light (eyes, mouth, brows, core) | Material instance parameters |
| `scale` | Overall size (1 = 3.4 m-units tall on a 16-unit mat) | Actor scale |
| `expressions.<state>` | One row of numbers per agent state (below) | Blendshape / morph-target weights per state |
| prose fields (`head`, `body`, `hands`, `signature`, `idle`) | The AI's own description of itself, for artists and other engines | Art brief |

### Shared skeleton (every AI has it, so body language is readable)
`root → body (hover) → torso → shoulders → upper arm → elbow → forearm → wrist → hand (palm, 4 fingers, thumb)`, `neck → head (visor, eyes, brows, mouth, side pods)`, `hips → thigh → knee → shin → foot`.
Arms are two-bone IK (upper 1.1, fore 1.1). Engines: map to a standard humanoid rig; arm IK = Unreal Two Bone IK / Godot SkeletonIK3D.

### Expression table (per state)
| Key | Range | What it drives |
|---|---|---|
| `eye` | [width, height] × 1 | Eye light size; height ≈ 0.35 reads as a happy arc |
| `lid` | 0 open – 1 closed | Upper lid (multiplies eye height, lowers the eye) |
| `browInner` | -0.5 … +0.5 rad | + = inner ends up (worried), − = inner ends down (focused/angry) |
| `browRaise` | -0.05 … +0.05 | Both brows up/down |
| `browAsym` | 0 … 0.3 | Raises one brow (thinking) |
| `mouth` | smile · grin · flat · frown · o · wavy | Light-line mouth shape; while talking it animates open/close |
| `tilt` | rad | Head tilt |
| `eyeColor` | `glow` or a hex colour | Grey = unsure, red = warning |
| `pods` | bool | Side sensor pods glow (listening, thinking) |

States: `idle · listening · thinking · working · explaining · unsure · warning · done`. Two rules for every AI: **unsure** and **warning** must always be visible. Unsure shows as a shrug and grey eyes, warning as red eyes and a raised hand. Doubt and danger are never hidden.

### Always-on signals (not part of the face)
- **State ring** on the floor under the avatar, coloured by state, readable from behind.
- **Speech bubble** and **pointer label** live in the 3D world, so the AI's own camera sees them too.
- **Head and body turn to the user** while speaking, warning, explaining or unsure.

## 2. Actions (the same for user and AI)
Commands in `src/state.ts`, exposed as MCP tools in `bridge/server.mjs`:
- **Body:** `move_to`, `look_at`, `point_at`, `pick_up`, `put_down`, `gesture`, `say`, `set_state`
- **World:** `place_part`, `connect`, `take_from_wall`
- **Perception:** `get_scene`, `look(eyes | user | me | face | overview)`, `run_checks`, `wait_for_max`

An engine port only has to implement the same commands and return the same views.

## 3. Scene look: `SCENE_LOOK` in `src/workshop.ts`
Palette, five lights (hemisphere, key with shadows, warm desk lamp, cool rim, ember accent) and the props list. The tool wall is generated from **`src/inventory.json`**, Max's real gear. Edit that file and the wall updates. Each item gets a `wall:<id>` that both Max and the AI can point at, walk to and ask about.

## 4. Porting checklist (bigger engine)
1. Rebuild the humanoid from the skeleton above. Make the face a material or decal with the expression parameters, or use blendshapes.
2. Read `avatars/*.json` at runtime and drive the face from `expressions[state]`.
3. Run the same websocket protocol as `src/bridge.ts` (`{id, tool, args}` in, `{id, ok, text, image?}` out). The MCP server doesn't change.
4. Render `look` views from the avatar's head, the user camera, a self-camera and a face close-up.
5. Load `inventory.json` onto a wall; keep the `wall:<id>` names.
