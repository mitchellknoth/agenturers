# Character art in The Ashen Marches

Choose **Inspect** on the roster. **Face**, **Outfit** and **Full** frame the leader. **Party** brings in the current selection of one to four adventurers. Drag or use the arrow keys to turn them, press **Home** for the front and **Escape** to return. In a standalone browser the camera button saves a PNG of the scene without the interface or local bot labels. The inspector uses the same rigs as travel and combat.

## Expressions and eye contact

[Thirteen pilots](../proof/expressive-portraits/roster.jpg) · [Matched close-ups](../proof/expressive-portraits/eyes.jpg) · [Profiles](../proof/expressive-portraits/profiles.jpg) · [Blink](../proof/expressive-portraits/blink.jpg) · [Movement](../proof/expressive-portraits/turn.mp4) · [Party](../proof/expressive-portraits/party.jpg) · [Phone](../proof/expressive-portraits/phone.jpg)

Start with a neutral front view and check both profiles before judging the group. Pathfinder has a broad opening and flecks across the bridge. Glasswing has a relaxed upper lid. Runekeeper and Marshal have different outer corners. The catchlights should stay inside the iris as the head turns. Compare Release 39 and the revised pilots with the same camera and light.

- Shape the cheek, jaw, bridge and lips in [portrait.mjs](../actors/portrait.mjs). The mouth follows the sculpted lip edges. Keep the brow, mouth and freckles registered to the original [paint](faces.webp).
- Set each pilot's opening, tilt, curve, ink and gaze in [eyes.mjs](../actors/eyes.mjs). The same expression weights that deform the mesh shape the moving lid. Keep the iris, reflected lights and sclera inside its coverage. Tune fine strokes in both **Face** and **Party**.
- Run `node --test grok/actors/{face-paint,expressions,reflections,lilac-drop}.test.mjs` in a shell with brace expansion. Run `python grok/eye-proof.py` with Playwright and Chromium for a separate WebGL check. Set `CHROMIUM_BIN` for a local Chrome executable. It compares four lid positions per pilot with and without the texture. A deliberate change of iris color must be invisible at full closure.
- Check [spoken lip shapes](../actors/mouth.mjs) in the same WebGL run. The test changes the skin pigment behind the lips to measure the outline across different complexions. Compare M, A, O, U and I on a smile, a worried face and an alert face. Use Lines for a moving check through the transitions.

### Editing Runekeeper's earring

Open [the Blender 4.5 source](source/runekeeper.blend) and edit the **Lilac drop** collection. Work in millimeters with the stud at the origin. The exporter bakes object transforms, active modifiers and material swatches. Keep the smallest edges above one tenth of a millimeter so they survive rounding.

From the repository root, run `blender --background --factory-startup --python-exit-code 1 --python grok/art/source/export-pendant.py` or `python grok/art/source/export-pendant.py` in an environment with Blender's `bpy` package. Review and commit [the generated facets](../actors/rune-drop.json) alongside the source. [The game](../actors/lilac-drop.mjs) reflects the second earring, reverses its winding and combines both drops with the existing head accessories. Only the compact geometry ships with the game.

In **Face**, turn through ±30°, ±60° and both profiles. The near lock can hide a drop. The stud should sit at the earlobe and the wire should never cross the cheek. Also check Guard with the upper sleeve raised.

## Hair in the travel camera

[Glasswing in Release 34](../proof/travel-hair/r34.jpg) · [Revised phone view](../proof/travel-hair/r35.jpg) · [Runekeeper at Cinderwatch](../proof/travel-hair/square.jpg) · [Seven moving cuts](../proof/travel-hair/motion.mp4)

The road camera usually sees the pilot from behind. Keep the eye moving from the edge of the crown to a recognizable clasp, then down the locks to the mantle. Glasswing wears a folded butterfly, Runekeeper a star and droplet, Goldveil a slanted comb. Look at the [gathers](../proof/travel-hair/gathers.jpg) and [shorter cuts](../proof/travel-hair/cuts.jpg) from behind. At [90 degrees](../proof/travel-hair/profile.jpg), check that Thorn and Oathkeeper's curls follow the jaw. The stills in town use local Worker saves. The comparison sheets and clip render the old and new game rigs under one studio light.

[Aiming describes](https://developer.aiming-inc.com/game/11216/) combining simulated secondary motion during player input with hand-directed movement for set pieces. Here the [artist sets the curves](../actors/company-hair.mjs) and [the springs](../actors/drape.mjs) respond to movement. The short lining samples the long silhouette at the **same height**. Matching by percentage of strand length pushes the lining through the visible locks. [The hair rig](../actors/hair-fall.mjs) attaches the roots to the head, blends the lower locks onto the mantle and keeps the tips free. Front braids, cuffs and a side pony need separate paths. The shader uses a cool shadow below the crown and tapers the finer brush marks as pixels become scarce.

Use the [deformed triangle and profile tests](../actors/hair-fall.test.mjs) when changing either side of the collar. Include the preceding walk when testing a sprint turn. Camera angle, prior spring velocity and the exposed area of the lining can each uncover a different defect.

## Fitting cloth that moves with the pilot

[Release 31](../proof/pilot-insignia/party-r31.jpg) · [Revised Party view](../proof/pilot-insignia/party.jpg) · [Phone](../proof/pilot-insignia/phone.jpg) · [Clasps](../proof/pilot-insignia/clasps.jpg) · [Embroidery](../proof/pilot-insignia/hems.jpg) · [Sprint close-up](../proof/pilot-insignia/knee.jpg) · [Moving rigs](../proof/pilot-insignia/bends.mp4)

Look for the winged diamond on Marshal’s belt and the compass on Pathfinder’s. Each fastening is built on its own curved sash. Look farther down for Glasswing’s butterfly and Goldveil’s leaves. As in [Square Enix’s CEDEC presentation on character materials](https://gamemakers.jp/article/2023_10_17_52272/), the small details use their own texture coordinates. A second set of coordinates on the existing panels follows each cut and keeps the print out of the next tile. Leave a margin on all four edges of each tile when adding a new motif.

Scrub the walk, sprint and Strike. The leg can lift before the torso leans. The [waist rig](../actors/waist-rig.mjs) measures each hip separately and bends the front and back of a coat about the belt. An advancing thigh lifts the front. The opposite leg draws the back outward. The existing pleats and trailing motion still work on the same fabric. This is a small articulated version of the body constraints discussed in [Ubisoft’s presentation on cloth](https://media.gdcvault.com/gdc2015/presentations/Vaisse_Alexis_Ubisoft%20Cloth%20Simulation.pdf). The game does no per-frame collision solving.

The Party and phone shots come from the packaged game in desktop Chrome. The phone uses a 390 × 844 viewport. The close-ups and clip pair the real rigs under fixed light. The [movement tests](../actors/waist-rig.test.mjs) check six poses that showed exposed legs through cloth on Release 31, plus shared geometry, independent poses, disposal and bounds. Check the hands in the Party pose as well. Widening both sides of the coat can move a seam through the fingers.

## Keeping eyes readable at party distance

[Before and after](../proof/eye-light/compare.jpg) · [Blink](../proof/eye-light/blink.jpg) · [Turning in the same light](../proof/eye-light/orbit.mp4) · [Party](../proof/eye-light/party.jpg) · [Phone](../proof/eye-light/phone.jpg)

The comparison pairs Release 22 with the revised eye paint on the same four WebGL models. The group and phone shots use the packaged game in Chrome. The [studio interview with Lasengle](https://cgworld.jp/special-feature/202611-lasengle.html) describes separate control over the light reflected in a character’s eye. This earlier treatment used the original painting to place each pair of highlights.

- For a new face cell, sample the paper colors in [face-paint.mjs](../actors/face-paint.mjs) and fit the lens separately in [eyes.mjs](../actors/eyes.mjs). Check the entire blink. At full closure the extra light must disappear.
- Set the lower lid before softening the cheek. A single height across all faces blurred the lower lashes of the taller eyes.
- Inspect a slow turn under the same light and then a full party. Keep the original texture filtering and vary the weight of the painted line with screen size. Check the nose in profile and the jaw against the neck.

## Checking profiles against the painting

[Front](../proof/face-profiles/front.jpg) · [Side light](../proof/face-profiles/side.jpg) · [Backlight](../proof/face-profiles/backlight.jpg) · [Profile](../proof/face-profiles/profile.jpg) · [Turn and blink](../proof/face-profiles/turn.mp4) · [Party](../proof/face-profiles/party.jpg) · [Phone](../proof/face-profiles/phone.jpg)

Compare the upper row from Release 27 to the lower row under the same light. The film rotates each pair through 174 degrees. It sets both eyelids to the same opening for each frame. Party and phone are captures of the packaged game.

The tip of the nose, the lip edges and the underside of the chin should read in silhouette. [Portrait](../actors/portrait.mjs) spaces the horizontal rings more closely below the nose, keeping the same triangle count. Match the center of the painted lip line to a shallow recess between two curved edges. For an open smile, check the larger gap and the lower position of the highlight. [The profile test](../actors/face-paint.test.mjs) samples depth at those paint coordinates on every head.

Check the side light during the turn. A single horizontal threshold casts a straight stripe across the chin. Use cheek width and the depth of the chin to turn the shadow underneath. Leave the directional break on the cheek. Then inspect the full party while moving the camera, since fine eye paint can disappear at this scale or sparkle as it moves.

## Lighting a finished outfit

[Front](../proof/woven-light/front.jpg) · [Side light](../proof/woven-light/side.jpg) · [Backlight](../proof/woven-light/back.jpg) · [Collars](../proof/woven-light/collar.jpg) · [Full length](../proof/woven-light/full.jpg) · [Turn](../proof/woven-light/turn.mp4) · [Party](../proof/woven-light/party.jpg) · [Phone](../proof/woven-light/phone.jpg)

The upper row shows the previous material on the same rigs. The lower row shows the revised material. In the film, the revised model is on the right. Look beneath Augur’s chin as the light grazes her neck, then check Pathfinder’s bare shoulder against her glove. The game captures use the packaged client.

The [Arc System Works talk on character rendering](https://www.ggxrd.com/Motomura_Junya_GuiltyGearXrd.pdf#page=20) illustrates how the direction of a surface normal changes the shape of a painted shadow. A wrapped sleeve needs two texture coordinates on its seam, yet the light should pass across it continuously. [Surface light](../actors/surface-light.mjs) only joins normals where every row closes and the fold stays gentle. Keep creases and open edges separate.

For an open collar, extend the neck from the fitted opening to the head. Two overlapping rings with different spacing can produce a row of tiny teeth in the shadow. [The surface tests](../actors/surface-light.test.mjs) check the neckline with rays, the seam with different patterns and the exposed fingers in both poses. When adding a glove, check the moving hand as well as the relaxed one. Assign exposed skin to the same vertices in both.

## Fitting the costumes

[Original and revised](../proof/fastenings/compareCostume.jpg) · [Full length](../proof/fastenings/compareFull.jpg) · [All thirteen](../proof/fastenings/pose.jpg) · [Party](../proof/fastenings/party.jpg) · [Turn](../proof/fastenings/party-turn.jpg) · [Phone](../proof/fastenings/party-390.jpg)

The studio comparisons use the same poses, lights and viewing angle. The upper row uses the jacket meshes before the fitting. The lower row and the game captures use `a981803`. All models are the game rigs, including the articulated wrists and clothing.

The coat swatches use a common diamond motif. A mask lets the principal clasp change with the pilot. [Fastenings](../actors/fastenings.mjs) projects trim onto the original jacket triangles once, before the renderer shares each model. Use the same neckline for the binding and fabric opening. At the shoulder, narrow the binding as it meets the collar. If a fitting leaves the garment, correct its pattern. A ray test checks the sampled height independently against every jacket.

The sleeves taper into the roll. Its lining, tab and button move with the forearm. The two hip pockets have different shapes, materials and closures. Check their folded sides in a turned view, the gloved fingertips at rest, and the bent elbow during a counter. The new geometry uses existing textures.

## Reading a hit

[Four reactions](../proof/guardian-reactions/lantern.jpg) · [Silhouettes](../proof/guardian-reactions/shape.jpg) · [Castellan comparison in motion](../proof/guardian-reactions/reply.mp4) · [Phone](../proof/guardian-reactions/mark.jpg)

Try the same opponent with three classes and then use Mark. The Warden turns the shoulders across the sweep. The Ranger folds the torso around the arrow. The Seer lifts the elbows. Mark brings the head down and holds the shoulders low. These poses take their cue from the technique already in flight. Each projectile delivers its own cue, including when several turns arrive in one spectator poll.

[PlatinumGames shows the effect of changing the reaction for each attack](https://www.platinumgames.com/official-blog/article/6647). In [the CEDEC session on balance](https://gamemakers.jp/article/2026_10_26_146064/), the point of contact leads and the lower body catches up. Here, [the reaction](../actors/acting.mjs) starts on the damage frame. The delayed leg bend uses the existing planted-foot solve. A floating spirit has its own lift and no planted feet. Watch the crowned figures gather their cloaks as they crouch.

In the movie, the original pose is on the left. Each side shows the same four turns on a fresh local Worker. In the two still studies, the upper row is the original. The effects are hidden to make the poses readable. [The regression tests](../actors/impact.test.mjs) check overlapping projectiles, the different responses, recovery, planted feet and clearance above the terrace. Reduced motion keeps the immediate damage readout.

## Following an exchange

[Before](../proof/turn-camera/before.jpg) · [Wraith contact](../proof/turn-camera/impact.jpg) · [Castellan reply](../proof/turn-camera/reply.jpg) · [Rook wings](../proof/turn-camera/wings.jpg) · [Queued turns](../proof/turn-camera/queued.jpg)

[Sandfall Interactive describes directing a skill](https://blog.playstation.com/?p=416535) by timing the camera, lens, actor and effects together. Our [camera track](../turn-track.mjs) takes timing from the same wind-up and travel intervals as each actor. A nearby answering blow carries the focus across the cut. An isolated turn settles on its own. Reduced motion keeps the opening view.

The active hand and face need room above the command bar. The lens may crop the boots during a cast. The [framing calculation](../encounter.mjs) opens extra space on the right for a turning wing or shield. Damage rises from the world position of the hit as the lens moves. The party and opponent keep their positions on the observatory.

The first four images use local snapshots in the packaged browser at `2c6ccaa` and `0542ef9`. The last shows four turns received together on a fresh loopback Worker at `0542ef9`. The HUD displays the latest accepted turn while the mint compass marks the actor on screen. To capture those frames, give [the turn check](../actors/verify-turns.py) an empty directory in `TURN_FRAMES` and set `WORLD_URL` to a fresh local world. Playback samples are 32 ms apart. The check still compares damage and contact order with the accepted events.

## The broken observatory

[Road encounter](../proof/observatory/wraith.jpg) · [Ivory Castellan](../proof/observatory/castellan.jpg) · [Rook on phone](../proof/observatory/rook.jpg) · [Charged turn](../proof/observatory/charged.jpg) · [Fallback sky](../proof/observatory/fallback.jpg)

Entering combat places the fighters on a level observatory at the captain’s elevation. This changes the presentation only. The server keeps the party on its route. Leaving the encounter restores the terrain under each foot.

- The [distant sky](observatory.webp) is an original AI-generated illustration. A [perspective projection](../sky-projection.mjs) anchors it to the opening view. Only direction affects the sky. The planted terrace and combatants move in perspective in front of it. The road sky remains available during loading or a decode failure.
- The [terrace](../observatory.mjs) reuses the road stone and the sigil engraving. The key light follows the direction of the sun break as the set turns. Grass, pillars and drifting petals occupy the far half of the terrace.
- The mint three-point compass follows the acting seat. The amber six-point compass identifies the target. Guard and the charged forecast retain their own indicators. Reduced motion freezes the compasses and plants.

The Wraith capture is from a local browser journey on `b142e3e`. The other captures exercise local snapshot fixtures on the same build, including a damaged copy of the sky for the fallback check. The phone view uses browser emulation.

## The valley portrait

[Framed party](../proof/valley/party.jpg) · [Phone](../proof/valley/party-390.jpg) · [Clean export](../proof/valley/portrait.png) · [Town](../proof/valley/exchange.jpg) · [Encounter](../proof/valley/battle.jpg)

The captures above use the local build at `b47ac17` with synthetic heroes. The characters and their costumes render in WebGL. [The distant valley](valley.webp) and [the small portraits](company.webp) are original AI-generated illustrations. The portrait sheet follows the order in [pilots.mjs](../pilots.mjs). Only the first 13 cells appear in the game.

- [Overlook](../overlook.mjs) crops the distant painting to cover the canvas. It softens that layer as the camera moves closer. A textured terrace receives the shadows, with the light’s projection tightened for the lineup. The fallback uses the road sky.
- [Meadow](../meadow.mjs) bends grass and flowers above their roots. A second draw call carries folded petals behind the party. Reduced motion holds a single arrangement.
- [Lenses](../lenses.mjs) sets distance, eye height and seat offsets. The captain stands forward near the center. The editor and the battle sequence keep the chosen turn order.
- [Inspection checks](../inspection-proof.py) exercise the one-to-four person framing, touch targets, keyboard rotation and PNG export before joining the local world. Run against a fresh local Worker with `STUDIO_PROOF` set to a capture directory.

[Compare the faces](../proof/pilot-expression/compare.jpg) · [Check the turn](../proof/pilot-expression/angle.jpg) · [Watch the blink](../proof/pilot-expression/blink.jpg) · [Check the lineup](../proof/pilot-expression/roster.jpg) · [Review a strike](../actors/proof/class-acting/strikes.mp4)

## Acting a line

[Watch Under the Bridge](../proof/under-the-bridge/talk.mp4) · [Speaker and listener](../proof/under-the-bridge/party.jpg) · [Portrait view](../proof/under-the-bridge/phone.jpg)

The fourth [face shape](../actors/expressions.mjs) rotates the chin around a jaw hinge. Its weight is independent of focus, flinch and relief. [Lips, teeth and tongue](../actors/mouth.mjs) use the face UVs, so they stay on the mesh as the head turns. Before each draw, set the performance on the shared material for that actor. A listener always has closed lips.

Write the caption in [dialogue.mjs](../dialogue.mjs). Add one sound group per word, separated by spaces. Choose visible mouth shapes by ear. Uppercase vowels mark stresses. Use `m` for a seal like M, B or P, `f` for a lip tuck, `s` for teeth, and `l` for a lifted tongue. The [timing pass](../actors/diction.mjs) holds punctuation and starts rounding before the chin opens. This is a silent, hand-timed performance. No text or audio leaves the browser.

Direct the eyes and body with zero-based word indices. Try playing the line with the caption covered. The audience should see the thought before the hand moves. In the puppy reveal the speaker looks down, recoils and smiles. The listener follows the glance, then nods. Check the same take on a narrow phone where only the speaker fits. Run `node --test grok/dialogue.test.mjs grok/actors/expressions.test.mjs` to check timing, recovery, shared materials and face geometry.

## Town stories

[On Three](../proof/town-stories/yard.jpg) · [The Long Way](../proof/town-stories/detour.jpg) · [The First Verse](../proof/town-stories/verse.jpg) · [All three scenes](../proof/town-stories/towns.mp4)

The [courts](courts.webp) are an original AI-generated environment painting, 1024 × 1536, packed as WebP. Each horizontal strip holds a distinct time of day. From top to bottom the paintings show the drill yard at dawn, the Survey Lodge at midday and the bell court at sunset. [Framing](../backdrop.mjs) leaves space around the sampling area so a blurred edge can’t pick up the next town. The valley behind Inspect still occupies its own full image.

The [town stage](../town-stage.mjs) pairs a warm or cool rim with soft light across the face. It borrows each character’s geometry and gives the copy independent joints, clothing and expression weights. The live camera stays on the field. Leaving a conversation retires the copies. The scene never equips a Bot or changes a formation.

When writing [town dialogue](../town-stories.mjs), decide what the listener knows. At Wayfarer’s Rest the answer comes from Goldveil looking away. At Dawnpost, hold the silence before “They’re home.” Check the first beat after a pause, the last word, the listener and the narrow portrait framing. Give one line a close-up and preserve the screen direction across the cut. For the [final reaction on a phone](../proof/town-stories/reaction.jpg), place the listener a step behind the speaker. Keep both faces clear of the caption.

## Trail talk

[Watch all three scenes](../proof/trail-stories/ford.mp4) · [First light](../proof/trail-stories/first.jpg) · [The reply](../proof/trail-stories/reply.jpg) · [Solo](../proof/trail-stories/solo.jpg) · [Phone framing](../proof/trail-stories/portrait.jpg)

The [ford](ford.webp) is an original AI-generated environment painting, 1104 × 621, packed as WebP. The [fireflies](../fireflies.mjs) move behind the actors in one depth-tested draw. A pair flashes across the water. The answering pulse, [reflection in the iris](../proof/trail-stories/glint.jpg) and listener’s change of gaze follow the same clock. Keep that reflection inside the eyelids and reset the shared material for the next face.

Cast [the written lines](../trail-stories.mjs) in formation order. In *The Far Bank*, play the first “We won” quietly, then give the [second delivery](../proof/trail-stories/won.jpg) a lift of the head. In *One Minute*, cut back to the [tired captain](../proof/trail-stories/captain.jpg) to catch the smile. Let the listener react without moving their lips.

Check the final pair in portrait with Marshal, Pathfinder and Herald speaking from the right. The [comparison](../proof/trail-stories/portrait.jpg) shows each original shot on the left and the revised shot on the right. The [sightline tests](../actors/bridge-clearance.test.mjs) trace rays from the camera to the listener’s near eye through the actual moving cast. Recheck them when changing hair, gestures or camera offsets.

## Expressions in combat

[Compare a Strike](../proof/face-motion/strike.jpg) · [Recovery](../proof/face-motion/rest.jpg) · [Closed lids](../proof/face-motion/lids.jpg) · [Level up](../proof/face-motion/level.jpg) · [Watch four performances](../proof/face-motion/reactions.mp4)

Combat uses three [facial shapes](../actors/expressions.mjs) per pilot. Focus draws the inner brow down and tightens the mouth before release. A hit overrides that effort, and the blink follows the flinch. Rest and level-up relax the jaw and lift the cheek. The camera in the comparison tracks the actor’s head to show the motion at close range. The [packaged party](../proof/face-motion/party.jpg) uses the ordinary roster lens.

Use the timing of the existing [combat clips](../actors/combat.mjs). Frame the action at preparation, contact and recovery, then check the face from the side. In the [CGWORLD breakdown of facial acting](https://cgworld.jp/feature/201906-utapri-sgk03-2.html), the animators refine individual features in stages. For this cast, check the lips against each painted mouth, the inner brow against the fringe, and the outer lash at half closure. Goldveil’s painted mouth has the largest opening, so inspect its smallest triangles during Guard.

Keep the positions and normals on the shared head geometry. Each actor instance owns its expression weights and blink phase. The [regression tests](../actors/expressions.test.mjs) exercise a second copy of the same pilot, overlapping combat reactions and all thirteen heads.

## Field attire

The [concept sheet](../proof/wayfarer/concept.webp) is an original illustration. The four figures from left to right are Ironwright, Marshal, Pathfinder and Runekeeper. The comparison sheets use the game’s models in a WebGL studio under the same light and camera, with equipment hidden. The top row uses the release 18 actor code. Each revision uses its own roster pose. The remaining screenshots come from local play with the built page at `61b14e7` and reduced motion enabled.

[Costumes](../proof/wayfarer/compareCostume.jpg) · [Full figures](../proof/wayfarer/compareFull.jpg) · [Three angles](../proof/wayfarer/full.jpg) · [All thirteen](../proof/wayfarer/pose.jpg)

[Roster](../proof/wayfarer/roster.jpg) · [Field at 1280 × 720](../proof/wayfarer/leader.jpg) · [Field at 390 × 844](../proof/wayfarer/phone-leader.jpg) · [Landscape battle](../proof/wayfarer/encounter-landscape.jpg)

The four WebP sheets in this directory contain the outfit prints. [Cloth](../actors/cloth.mjs) loads the sheets, samples the correct cell and joins pieces before applying bends. [Vestments](../actors/vestments.mjs) defines the patterns. [Livery](../actors/livery.mjs) adds the lining, coat tails, belt pouches and ties.

- **Marshal** has a raised ivory lapel. Its pin and lining follow the projection of the print onto the chest. Check the fold from the side and the two different coat lengths from the rear.
- **Ironwright** wears a cropped jacket and gathered trousers. The shoulder plate moves with the upper arm. The rolled cuff follows the forearm.
- **Pathfinder** has a folded shoulder on the sleeved side and a bare arm on the other. Check the shoulder opening against the band and the citron tie as the trailing leg lifts.
- **Runekeeper** wears two overlapping sash tails. Attach both to the skirt before baking its two spring and two knee bends. Check the long front locks against the moving fabric during a sprint.

## From brief to playable character

1. **Write a brief for the original pilot.** Pick a job, a characteristic posture and one shape that reads from the back. Pathfinder has a high side ponytail. Runekeeper has two long straight falls. Make a silhouette with the handheld props stowed. Check it at the size of a companion on the road. [Riot's clarity guide](https://www.leagueoflegends.com/en-us/news/dev/clarity-in-league/) explains the role of a distinct outline and animation.
2. **Block the shape in three dimensions.** Judge the front, a three-quarter turn and a profile at the same scale. In [portrait.mjs](../actors/portrait.mjs), the crown is a shared fitting surface for hair. The nose, jaw, lips and chin change the actual profile. Check the underside during a cast. Leave room between the jaw and raised collars. [Riot's character art lesson](https://www.riotgames.com/en/artedu/character-art) covers the handoff from concept to game art.
3. **Fit the paint to the model.** The first 13 cells in each four-by-four sheet follow [the pilot list](../pilots.mjs), left to right, then down. Use sRGB, with the first row at the top. Record skin midtones and lash heights per face. Check the lids open, partially closed and shut. Keep the fringe separate. Attach the jacket to the chest, sleeves to the arms and cuffs to the forearms. Reserve surface detail for seams, folds and small fittings. Give a shape actual geometry when it changes the outline.
4. **Light for the drawing.** [Kuro Games](https://www.unrealengine.com/developer-interviews/exploring-the-post-apocalyptic-charm-of-asg-open-worlds-in-wuthering-waves?lang=en) describes gradients, masks and deliberate face lighting. [miHoYo's GDC presentation](https://tajourney.games/wp-content/uploads/2023/02/2023021315023060.pdf#page=16) separates face lighting, character rendering and scene rendering. [Arc System Works](https://www.ggxrd.com/Motomura_Junya_GuiltyGearXrd.pdf#page=20) discusses control of normals and shade thresholds. Here, [face-paint.mjs](../actors/face-paint.mjs) computes a broad cheek shadow in head space and projects the front locks into a small mask per rig. Hair and cloth get separate highlight rules. In Inspect, only the panorama loses focus. These are WebGL adaptations of the principles.
5. **Test the pose in motion.** Watch the neck, elbow, hip and fingers through idle, walking, wind-up, impact and recovery. Check the supporting foot against a ground feature. Watch the ponytail change direction and the train settle. In reduced motion, check the chosen pose, open eyes and visible result of each turn.
6. **Judge the assembled scene.** Frame a full body, an outfit and a face. Then use the four-seat roster, close travel, wide travel, battle and replay. Record the viewport, build and motion mode. Check the narrowest landscape action row with a touch target at each edge. Use synthetic public aliases in shared captures.

## Staging the town square

[Leader at the lodge](../proof/streets/lodge-after.jpg) · [Gate from the south](../proof/streets/gate-after.jpg) · [Dawnpost on a phone](../proof/streets/dawnpost-after.jpg)

The first read is the party. The service prop and the stone ring mark the usable square. The houses frame the next street. Each door is scenery. Use the existing Party, training and map controls for town services.

The [facade sheet](facades.webp) is an original AI-generated texture atlas, 1536 × 1024, packaged as WebP. The upper row holds an arched window, shutters, a double door and plaster. The lower row holds roof slates, timber, masonry and pavers. [House geometry](../town-houses.mjs) gives each building its own overhangs, sills, awning or lanterns. The sheet provides the smaller surface marks. Keep the gutters at the edges when repainting a cell.

Each building clears the camera as one piece. When moving a house, check the unobstructed road, then orbit from behind it and look for any trim left floating over a pilot. The [terrain](../terrain-surface.mjs) levels the square by changing the original mesh heights. Boots, thresholds and plants use this same surface. The [floor material](../wilderness.mjs) colors the slate first, then blends in the local paving, road and grass. Its narrow brass ring runs at six world units, where town controls become available.

The paired captures compare the local packaged client on `4f8b4e5` with this change. Pathfinder is at the center of Wayfarer’s Rest facing the camera after a drag, at (0, 16) approaching Cinderwatch and at (40, 32) in Dawnpost. All three scenes use a fixed local snapshot with reduced motion.

## Local review

Use Node 24 with the locked dependencies. Run `npm start` in one terminal. In a second terminal, with Playwright and its Chromium installed, run

```sh
npm test
for check in grok/actors/verify*.mjs; do node "$check" || exit 1; done
STUDIO_PROOF="$(mktemp -d)" WORLD_URL=http://127.0.0.1:4173 python3 grok/inspection-proof.py
```

Use fresh local Worker storage for [the party journey](../party-proof.py) and [delayed spectator playback](../actors/verify-turns.py) so other players cannot change the sequence. Keep the generated world page under the [8 MiB build limit](../build.mjs). Check the **built HTML** size because the textures ship inline. Budget for texture memory separately. The geometry tests check closed faces, landmark placement, reuse and disposal. Review the rendered result to judge expression, visual hierarchy and clipping.
