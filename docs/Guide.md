# Wondertrail 4.2 family and developer guide

## First visit

Choose **Play without a profile**, then choose an age group. You can try any game, including the arcade, without entering a name. The guest session ends on exit or reload. To save instead, enter an age from 3 to 120, use a nickname and choose an animal. The starting layout, recommended games and difficulty adapt to the age group.

- **Home → My learning path** opens the current stage. Each group has its own 30 slots, drawn from the shared games. Quitting, replaying and free practice leave the next locked stage unchanged. Reaching stages 10, 20 and 30 earns Trail starter, Pathfinder and the Summit medal.
- **Games → All games** lists all 78 activities. Search by name or subject, or tap the heart to save a favourite. Free practice opens the next difficulty when you meet its goal. The new arcade is optional so existing completion badges survive upgrades.
- **Learn** has 1,412 entries, including 12 early reading notes and 1,400 quiz prompts. Use the subject filter or save a lesson for later. Incorrect or assisted answers to eligible questions enter the review queue.
- **Learn → Languages** lets you choose the language you study separately from the reference language. Each of 30 starter packs contains 80 concepts. Some menus are translated. Most stories and quizzes are in English.
- **Progress → Skill report** lists weaker first-attempt scores first. Activities without numeric scores show completion. See the most recent six saved pictures under Progress.
- **Profile → Family & data** shows the local save status and lets you save or restore a backup. On shared devices use **Switch player → Add player**. Changing an age group keeps each guided trail position while changing recommendations and settings.

## Arcade rules

Open **Kids’ arcade** from a child’s home screen or **Games** for any age. Each game has three difficulties and optional hints. Finishing after a mistake or a hint still completes the challenge. Only the first unaided correct try counts towards the score. A best is stored separately for each game, level, player and age band.

| Game | Easy | Medium | Hard |
|---|---|---|---|
| Number Rally | Count stars | Add two numbers | Alternate multiplication and addition |
| Balloon Pop | Small to large | Count backwards | Skip-count |
| Bee Trail | Follow two arrows | Navigate a larger grid | Plan a longer path |
| Star Speller | Copy a short word | Use the first letter | Spell from a picture and distractors |
| Animal Homes | Two habitats | Three habitats | Four habitats |
| Fruit Café | Scoops of 1 and 2 | Scoops of 2 and 3 | Scoops of 3 and 5 |

A rally lasts six gates. A correct first-try answer adds one point to your lead. A hint or mistake gives that gate to the blue car. Finish with a positive lead to win. Use the correct lane by tapping it or by pressing the left, up or right arrow key. There is no time limit.

## Storage and backups

The household snapshot lives under `wondertrail.family.v1`. The `wondertrail-learning-v1` IndexedDB database uses schema version 2. Its results, achievements and arcade stores update in a single transaction. The arcade store uses slot, age band, game and difficulty as its key. Names, art and audio stay out of the index. A failed database operation falls back to results from the current profile. If local storage itself fails, follow the on-screen warning and export before leaving.

Use the same browser and file location to continue playing. Browser, native app and installed web storage are separate. Export every profile you want to keep before moving the game. Restore adds a player to an empty slot. Keep backups private. See [the privacy notice](../PRIVACY.md).

## Build from source

This distribution uses editable JavaScript, CSS and SVG artwork. The standalone HTML embeds both font families and all game logic. No runtime packages are downloaded. Use Node.js 22 and run from the repository root.

~~~sh
npm run build
npm install --ignore-scripts
npx playwright install chromium
npm test
npm run gallery
~~~

`npm run build` generates the standalone file, the web directory and the iOS resource. For local web hosting, serve only the contents of the generated web directory from a dedicated HTTPS origin, including worker.js, icons and manifest. The service worker caches the bundled resources. Use the original HTML file to play without setting up a host.

The tests use a temporary browser profile. Set WT_CHROME to an installed Chrome executable to use it for tests and gallery capture. The arcade tests verify all six games at three levels with two type scales and three viewport widths. They also cover a touch race, score validation, level locks, profile deletion, guest play, v1 database migration and a full offline browser restart. The web test stops its local server before reopening the game.

## Android preview

Install JDK 21, Android SDK Platform 36, Build Tools 36.0.0, Bash, OpenSSL and zip. Set ANDROID_HOME. Run `npm run android`. The build packages the same HTML in a local WebView, creates a disposable test key, signs and verifies the APK and checks its permissions. The resulting file is build/Wondertrail-Android.apk.

The preview ID is `org.wondertrail.learn.arcade`. It installs separately from the earlier local test app. Signing keys are not distributed. A fresh build is signed differently, so export profiles before replacing the preview. A store release needs a stable publisher-owned key. For an offline emulator check, run tests/android.py only on a new disposable test device with the preview installed, an English interface and airplane mode enabled.

## iOS source

On a Mac with Xcode and XcodeGen, open a terminal in mobile/ios and run `xcodegen generate`, then open Wondertrail.xcodeproj. Use the Wondertrail scheme. Select a unique application identifier and your team for a device build. This source targets iOS 16 and later. There is no signed IPA. Check microphone denial, storage, backups, accessibility, system gestures and local voices on real devices before distribution.
