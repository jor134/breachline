# You Can't Hide on Steam (PC VR)

Decisions (4 Dec 2026): a **paid game at $14.99 USD** plus a **free demo** (Steam's separate Demo app: the training facility and
the mansion, the same as the Quest demo). VR only. Supported headsets: Quest over Link / Air Link, Valve Index, HTC Vive / Vive Pro.
The game files load from youcanthidegame.com, so every push reaches PC players too, and PC and Quest players share rooms.

## How it works

- `desktop/` is a small Windows launcher (Electron). It starts the Steam API (steamworks.js), gets a Web API ticket, and sends
  it to the Worker at `/api/steam`. Then it opens the game in an Edge app window: stock Electron has no OpenXR, but Edge drives
  PC VR headsets through the system OpenXR runtime.
- The Worker checks the ticket with Steam (`ISteamUserAuth/AuthenticateUserTicket`) and asks whether that Steam user owns the
  full game (`ISteamUser/CheckAppOwnership`). Both calls use the publisher Web API key, stored as the Worker secret
  `STEAM_WEB_API_KEY`. The Worker answers with a signed code that lasts 5 minutes.
- The launcher opens `play.html?steam=<code>`. The page trades the code at `/api/me` for its account ticket, plus the full-game
  pass if the player owns the game, then removes the code from the address bar. The account is a hash of the Steam id, so friends
  follow the Steam account to any PC.
- The same exe is shipped twice: once in the paid app and once in the demo app. `desktop/edition.json` (written by the build)
  says which one it is. Demo players who buy the game install the paid app from Steam.
- Purchases happen only in Steam. The game's purchase panel on PC just says to buy it on Steam.
- If Steam or the Worker can't be reached, the page uses its last answer, as the Quest version does.
- HTC Vive wands (touchpad, no thumbstick or A/B buttons): resting your thumb on the left pad walks and on the right pad
  snap-turns. Clicking the pad gives B at the top, A at the bottom and the stick click in the middle. Index and Quest controllers
  use their normal buttons.

## What you do in Steamworks (only you can do these)

1. **Account:** sign up at partner.steamgames.com as an individual, complete the identity check, the tax interview (W-8BEN,
   Canadian individual) and your bank details, and pay the $100 Steam Direct fee. Release is possible at the earliest 30 days
   after paying.
2. **App IDs:** you get the paid app's ID. Then create its **Demo** in Steamworks (App Admin > the app > "Create Demo"), which
   gets its own App ID. Send both numbers. I put them in `public/js/store/config.js` (`STORE.steam`) and `desktop/steam.json`.
   They aren't secret.
3. **Web API key:** Users & Permissions > Manage Groups > your group > Create WebAPI Key. Add it to the Cloudflare Worker
   `you-cant-hide` as a secret named `STEAM_WEB_API_KEY` (Settings > Variables and Secrets > Add > Secret). Never paste it into
   a chat or into code.
4. **Pricing:** $14.99 USD on the paid app. Steam suggests prices in other currencies, and you can accept or edit them.
5. **Installation settings, for each app (paid and demo):**
   - Launch option: executable `YouCantHide.exe`, operating system Windows, 64-bit.
   - Depot: one Windows depot. Upload the contents of the GitHub artifact (below) as its root.
6. **VR settings** (Store page > Basic info / VR support): **VR Only**; headsets Valve Index, HTC Vive, Oculus Rift / Quest
   (via Link); play area **Standing** and **Room-scale**; input **Tracked motion controllers**.
7. **Store page:** description (adapt the Quest listing), at least 5 screenshots (1920×1080), a trailer (strongly recommended),
   and these graphical assets. Check the exact sizes on the Graphical Assets page in Steamworks, as Valve updates them:
   - Header capsule 920×430
   - Small capsule 462×174
   - Main capsule 1232×706
   - Vertical capsule 748×896
   - Library capsule 600×900
   - Library hero 3840×1240
   - Library logo (transparent PNG)
   - Page background 1438×810 (optional)
8. **Content survey and age:** answer the mature content survey the same way as on Quest: violence without blood or gore, no
   strong language.
9. **Review and timing:** submit the store page for review at least 7 business days before you want it public. Then click
   **Post as Coming Soon**. It must stay public for at least 2 weeks before release. Then submit the build for review and release.

## Uploading a build

1. GitHub > Actions > **PC VR build** (it also runs on every push to `desktop/`). It makes two artifacts:
   **YouCantHide-Steam-full** and **YouCantHide-Steam-demo**.
2. Download both and unzip them.
3. Upload each one to its own app's depot with **SteamPipe**. The easiest way is the SteamPipe GUI tool from the Steamworks SDK
   (`tools/SteamPipeGUI`): sign in, choose the app and depot, point it at the unzipped folder, upload. Then, in Steamworks >
   the app > SteamPipe > Builds, set the build live on the `default` branch (or on a beta branch first, for testing).
4. New launcher builds are only needed when `desktop/` changes. Ordinary game updates arrive through the website.

## Testing before release

- With your own Steam account owning the app (developers own their apps), install it from your Steam library, start SteamVR (or
  Quest Link), and launch. The page should show FULL GAME.
- Demo: install the demo app. The page should show DEMO, and full-game missions should open the "buy it on Steam" panel.
- Index and Vive controllers: walk, turn, grab, reload (A), bolt release (B), fire mode (stick or pad centre), shout and orders
  (B hold), tool wheel (A hold).

## Known limits and risks

- **Edge is required.** It comes with Windows 10 and 11. If it's missing, the launcher says how to repair it.
- **The Steam overlay doesn't show in the game window** (it's Edge, not the launcher), and there are no Steam achievements yet.
- **Online-only start:** with no internet the game can't load, since the files come from the website. Say "Internet connection
  required" on the store page.
- **Cross-buy:** a Quest purchase doesn't unlock the Steam version, or the other way round.

## Who may open the game (src/gate.js)

The game pages (/play, /editor) and the rooms (/ws/...) only answer platforms listed in `PLATFORMS` in `src/gate.js`; everyone
else gets `quest-only.html`. Steam is already listed: the launcher opens `play.html?steam=<code>` and a valid code gives that
browser an entry cookie for 7 days (renewed on every launch), so nothing more is needed when the Steam version ships. Another
platform is one more entry in `PLATFORMS`. On a phone or desktop, turn on dev mode at https://youcanthidegame.com/dev with the
creator code (30 days; /dev/off turns it off).
