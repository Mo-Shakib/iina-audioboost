# Verification

Run `npm test`. With FFmpeg available it also checks all presets on mono, stereo and 5.1 streams, finite samples, maximum gain/EQ limiting, bypass sample equality, quiet-audio gain and dynamic-range reduction. Without FFmpeg, those three DSP tests are skipped visibly. Run `npm run test:mpv` with Python 3 and IINA installed for real native parsing, replacement, rejection and cleanup checks.

The optional native test runs IINA's bundled libmpv directly using synthetic temporary audio, with configuration disabled and null outputs. It does not install AudioBoost or exercise IINA's menus, WKWebView or audible playback. Python and FFmpeg are development tools only.

The sidebar can be inspected by opening `ui/sidebar.html` in a browser; outside IINA it shows a disconnected message and disables controls. Interactive browser testing requires a simulated IINA bridge. The runtime entry is separately tested with IINA's minimal CommonJS module semantics and no Node/browser globals.

## Development validation recorded 2026-11-29

- `npm test`: 27 tests passed, including all three FFmpeg DSP tests (none skipped).
- `npm run test:mpv`: IINA 1.5.0's bundled libmpv accepted every enhancement preset, preserved exact graph strings on native read-back, replaced each chain repeatedly without duplicates, rejected an unavailable filter and preserved an unrelated labeled filter through cleanup.
- Browser review with a simulated IINA message bridge: light and dark appearances at 320 px; 240 px layout without horizontal overflow; seven preset buttons, active indicators, labeled controls and expected preset/gain/master/reset messages.
- Packaging: root manifest and referenced runtime files present, checksum verified, repeated builds byte-identical, local files excluded. Development installer checked in a temporary directory for install, repeated install, unlink, repeated unlink and refusal to alter unrelated files or symlinks.
- Complete live IINA WKWebView/menu interaction and audible listening checks remain manual. No plugin was installed into the user's IINA settings during this validation.

Before a public release, perform this manual checklist in IINA:

- [ ] Install a fresh `.iinaplgz`; confirm first launch is Original/off and the sidebar opens through the Plugin menu.
- [ ] Listen to all seven presets on dialogue/music; check gain, clarity, compression and bass at both ends of their ranges.
- [ ] Check master bypass preserves adjustments and Reset removes only AudioBoost processing.
- [ ] Verify peak limiting on loud boosted audio; compare with limiting off at a comfortable playback level.
- [ ] Confirm menu checkmarks, preset buttons, sliders and shortcuts stay consistent, including while dragging and using keyboard arrows.
- [ ] Inspect light/dark appearance, narrow sidebar widths, scrolling, focus rings and VoiceOver names.
- [ ] Seek, pause, resume, change tracks, advance the playlist, play a video-only file and open a new audio file.
- [ ] Test decoded mono/stereo/surround and passthrough; confirm no forced channel/output changes.
- [ ] Add another mpv audio filter and confirm it survives changing presets, bypass, reset and window close.
- [ ] Open two player windows; adjust each independently. Restart and confirm the latest saved settings load.
- [ ] Simulate unsupported filters in a development copy; confirm an error, removal of the owned chain and successful Retry after correction.
- [ ] Close a window while moving a slider; confirm no stale timers/errors and saved changes.
- [ ] Turn AudioBoost off in every window, then disable/reload/uninstall it. Restart IINA when unloading while active.
- [ ] Disable shortcuts in preferences; open a new player and confirm the bindings are absent.
- [ ] Reload the sidebar webview; verify the ready/state handshake repopulates it.

Record IINA, macOS, architecture and output-device details with release verification. Unchecked items are release validation tasks, not claims of completed live testing.
