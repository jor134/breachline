# You Can't Hide: PC VR (Steam) wrapper

Steam setup, uploading builds and the release checklist: see docs/STEAM.md.

## Result of stage 1 (2 Dec 2026)

Stock Electron 45 has no OpenXR ("No XR hardware found"). Desktop Edge enters VR fine (Quest 3 over Virtual Desktop, VDXR
runtime). So the app is now a launcher: it opens the game in an Edge app window with its own profile and stays running until that
window closes. `YouCantHide.exe --check` still opens the stage 1 check page.

## Stage 1: VR feasibility check

The Steam version is the same game in Electron. The open question is whether Electron can drive a PC VR headset: its Chromium is
normally built without the OpenXR backend that desktop Chrome uses for WebXR.

1. GitHub > Actions > **Desktop VR check** > Run workflow (it also runs on every push to `desktop/`).
2. Download the **YouCantHide-PC-VR-check** artifact, unzip it, run `YouCantHide.exe`.
3. Start SteamVR or Quest Link first. The check page lists what it can see; **TEST VR SESSION** tries a real session
   (5 seconds of green in the headset). **OPEN THE GAME** loads youcanthidegame.com inside the app.
4. For comparison, open https://youcanthidegame.com/play.html in desktop Chrome or Edge with the headset connected.

## If stock Electron fails (expected)

Electron has to be built from source with VR on (`enable_vr = true` and `checkout_openxr = true` in the build arguments), as in
https://github.com/WesUnwin/electron-openxr-example. That build needs a Windows PC with Visual Studio 2022, about 100 GB of disk and
several hours, and it has to be redone when Electron needs a security update. GitHub's free runners don't have the disk or time.

## Later stages (once VR works)

- Bundle the game files in the app instead of loading the website (offline start, Steam build review).
- Steam: steamworks.js in the app for the auth ticket and ownership; the Worker checks the ticket with Steam's Web API (a
  publisher Web API key, kept as a Worker secret) and the full game is a Steam DLC, same as the Quest add-on.
- Cross-play with Quest: same rooms and servers; Steam accounts are added beside the Meta purchase accounts.
- Controllers: test Index and Vive wands (trackpads instead of thumbsticks).
