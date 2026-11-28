# AudioBoost for IINA

An open-source, offline audio enhancement plugin for IINA. Make dialogue easier to hear, bring quiet recordings up, and tame the jump from whispers to explosions. No downloads, accounts, external executables, or runtime dependencies. MIT licensed.

AudioBoost processes decoded audio in memory using the mpv and FFmpeg libraries already bundled with IINA. It never edits or exports your media files.

## Install

Use **IINA 1.4.0 or later with plugin support enabled**. Development verification uses IINA 1.5.0; see [compatibility and validation](docs/COMPATIBILITY.md) for the exact coverage and limitations. Audio must be decoded to PCM; bitstream passthrough cannot be enhanced.

1. Download [AudioBoost-1.0.0.iinaplgz](https://github.com/Mo-Shakib/iina-audioboost/releases/download/v1.0.0/AudioBoost-1.0.0.iinaplgz) from [GitHub Releases](https://github.com/Mo-Shakib/iina-audioboost/releases), or build it with the command below.
2. Open the file with IINA and accept the plugin installation. If plugins are unavailable, enable IINA's plugin system in Settings and restart IINA.
3. Open a media file, then choose **Plugin → AudioBoost → Show AudioBoost**.
4. Choose a preset. Original is selected and enhancement is off on first installation.

IINA may group the commands under the plugin's name. If your copy of IINA does not offer the Plugins settings or menu, install an official IINA build with plugin support from [iina.io](https://iina.io).

**Permission:** IINA requires `file-system` permission for `mpv.command("af", ...)`, because arbitrary filter graphs can access files. AudioBoost only builds a fixed list of numeric audio filters. It does not call file APIs, execute programs, make network requests, or change source media. There is no network permission or remote UI content.

## Use

The master switch bypasses AudioBoost while keeping your adjustments. Selecting an enhancement preset turns it on and restores peak limiting. **Original** removes AudioBoost's chain. **Reset to original audio** also resets the controls and turns the master switch off. Other plugins' filters and IINA's volume remain in place.

| Preset | Gain | Clarity | Compression | Bass | Character |
| --- | ---: | ---: | ---: | ---: | --- |
| Original | 0 dB | 0% | 0% | 0 dB | True bypass |
| Dialogue | +3 dB | 65% | 35% | −2 dB | Voices forward |
| Night Mode | +4 dB | 45% | 85% | −4 dB | Reduced loud/quiet contrast |
| Cinema | +1 dB | 20% | 15% | +3 dB | Warmth with gentle compression |
| Bass Boost | 0 dB | 0% | 15% | +6 dB | Low-frequency weight |
| Podcast | +3 dB | 75% | 60% | −3 dB | Focused speech |
| Volume Boost | +9 dB | 10% | 40% | 0 dB | Lift quiet recordings |

Editing a slider creates a saved Custom setting. Gain ranges from −12 to +18 dB, clarity and compression from 0 to 100%, and bass from −12 to +12 dB. Adjustments made while the master switch is off are saved; turn it on to hear them.

Clarity is broad presence EQ with a gentle low-mid cut, not dialogue separation or AI noise removal. Compression is linked across channels and uses makeup gain. The chain preserves the input channel layout; it does not isolate the center channel or force a stereo downmix.

Peak limiting is on by default with a −1 dBFS **sample peak** ceiling inside AudioBoost's chain. This reduces clipping caused by its gain and EQ. It is not a true-peak loudness normalizer: IINA volume above 100%, other filters later in the chain, and downstream processing may still clip. Limiting adds approximately 5 ms of lookahead; timestamp compensation is enabled. Filter changes can cause a brief audio interruption while mpv rebuilds its graph.

| Shortcut | Action |
| --- | --- |
| Option–Shift–A | Show sidebar |
| Option–Shift–E | Toggle master switch |
| Option–Shift–P | Cycle presets |
| Option–Shift–R | Reset to original |

Shortcuts apply to the focused player window. If they conflict with existing bindings, disable them in AudioBoost's plugin preferences and open a new player window.

Changes are saved through IINA preferences, with disk writes coalesced for 300 ms during adjustment. Each player window has independent sound and filter ownership. New windows use the last saved state. Open windows do not copy each other's changes, and closing an unchanged window does not overwrite newer preferences.

## Cleanup and troubleshooting

- **Before disabling, reloading or uninstalling the plugin through IINA Settings, switch AudioBoost off in every open player window, or restart IINA afterwards.** The documented API has no JavaScript plugin-unload callback. IINA removes its UI/listeners on unload but may leave mpv audio filters in a running player. AudioBoost cannot promise an unload callback that IINA does not provide.
- Window close removes the owned chain, flushes pending preferences and cancels timers. IINA can reuse that idle player core: lifecycle listeners remain so the next file restores enhancement. Final disposal detaches listeners; player shutdown destroys the mpv instance. End of playback removes the chain; the next file reapplies the player's settings.
- **Waiting for decoded audio:** play an audio track and use PCM output rather than encoded passthrough. Video-only files remain playable. AudioBoost does not change passthrough or output device preferences.
- **Enhancement unavailable:** inspect **Window → Log Viewer** for the AudioBoost player log and mpv filter errors. Update IINA if its bundled libavfilter lacks a required filter. Choose another preset or Retry. A rejected chain is removed rather than replaced with an unprotected gain boost. Automatic retries of the same rejected graph are suppressed until the next file or an explicit change/retry.
- Existing audio filters are preserved in their original order. AudioBoost appends its own labeled chain, or replaces it in place. If another tool disables, removes or edits the active AudioBoost chain, the sidebar reports it and offers Retry.
- After a crash or unusual unload, reset AudioBoost or restart the player. If it has already been uninstalled, restart IINA to clear any remaining in-memory processing.

## Develop and package

The repository root is an installable plugin; no bundle step or `npm install` is needed. Only development/testing and packaging use Node.js 18+. Packaging also uses the system `zip` and `unzip` commands included in macOS.

```sh
npm test
npm run install:dev
```

The development installer creates `~/Library/Application Support/com.colliderli.iina/plugins/AudioBoost.iinaplugin-dev` pointing at this folder. It refuses to replace unrelated files or links and is safe to run repeatedly. Restart IINA to load changes. Avoid installing a release copy alongside the development copy with the same identifier.

```sh
npm run uninstall:dev
npm run package
```

Packaging creates `dist/AudioBoost-1.0.0.iinaplgz` and its SHA-256 checksum. The ZIP contains `Info.json` at its root and only the runtime code, UI, documentation and license. Tests, scripts, local configuration and development files are excluded. The archive uses the layout of IINA's official `iina-plugin pack` command. Tests and development helpers remain available in the source repository.

Optional deeper verification (not required to run the plugin):

```sh
# Python 3 + the libmpv bundled in /Applications/IINA.app
npm run test:mpv

# If IINA is elsewhere, point to its bundled library
AUDIOBOOST_LIBMPV=/path/to/IINA.app/Contents/Frameworks/libmpv.2.dylib npm run test:mpv
```

`npm test` uses Node's built-in test runner. DSP tests additionally run when `ffmpeg` is on PATH; they are explicitly marked skipped otherwise. No dependencies are installed or fetched. The optional libmpv test generates temporary synthetic audio and uses null A/V outputs, without installing the plugin or changing your player settings.

Source layout: `main.js` is the entry; `src/settings.js` owns presets/validation; `src/filters.js` builds bounded graphs; `src/engine.js` owns labeled mpv filters; `src/controller.js` integrates IINA; `ui/` holds the native-style sidebar and preferences. See [compatibility notes](docs/COMPATIBILITY.md) and the [manual smoke checklist](docs/TESTING.md).

## Contribute and release

Bug reports should include IINA/macOS versions, audio output mode, preset, relevant filter errors and reproduction steps. Use synthetic or public media when possible. Run the tests and manual smoke checklist for changes to playback behavior.

Bump `version` in both `Info.json` and `package.json` before packaging a release. Publish the `.iinaplgz` and checksum as release assets. The source repository is [Mo-Shakib/iina-audioboost](https://github.com/Mo-Shakib/iina-audioboost). To enable IINA's repository installation/update support, add `"ghRepo": "Mo-Shakib/iina-audioboost"` and an incrementing integer `ghVersion` to `Info.json`. The plugin has not been submitted to the [IINA Plugin Directory](https://iina.io/plugins/).

Licensed under the [MIT license](LICENSE).
