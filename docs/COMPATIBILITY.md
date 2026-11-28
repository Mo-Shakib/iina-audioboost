# Compatibility and API verification

Implementation checked against the official references below on 2026-11-29. Target: IINA 1.4.0+ with JavaScript plugins enabled. The installed development host is IINA 1.5.0 on macOS arm64. Older IINA versions and every FFmpeg build are not certified by these checks.

| Area | Verified contract and implementation |
| --- | --- |
| Manifest and modules | [Development Guide](https://docs.iina.io/pages/dev-guide.html): main entry, sidebarTab, preferencesPage, preferenceDefaults and CommonJS `require`/`module.exports`. No Node modules or browser globals in plugin code. |
| Per-player lifetime | [Global Entry Point](https://docs.iina.io/pages/global-entry.html): main entry is per player. AudioBoost intentionally has no global entry and never applies filters to another player. |
| mpv | [MPV API](https://docs.iina.io/interfaces/IINA.API.MPV): `getNative(name)` and `command(name, string[])`. Commands return void, so read back `af` and verify the exact enabled graph. |
| Sidebar | [SidebarView API](https://docs.iina.io/interfaces/IINA.API.SidebarView): use `loadFile`, not the generic guide's `loadHTML` wording. Load after window-loaded, then register message listeners. Ready/state messages handle webview reloads. |
| Messaging and appearance | [Web Views](https://docs.iina.io/pages/webviews.html): `postMessage`/`onMessage`, JSON data, system color-scheme media queries. The HTML/CSS/JS and all assets are local. |
| Menus/shortcuts | [Menu API](https://docs.iina.io/interfaces/IINA.API.Menu): `item`, `addItem`, submenus, `selected`, `keyBinding` in mpv syntax and `forceUpdate`. No global keyboard interception. |
| Preferences | [Preferences API](https://docs.iina.io/interfaces/IINA.API.Preferences) and [preferences pages](https://docs.iina.io/pages/plugin-preferences.html): native `get`, `set`, `sync`; checkbox binding uses `data-pref-key` and `data-type="bool"`. |
| Events | [Event API](https://docs.iina.io/interfaces/IINA.API.Event): event.on returns an ID; off takes event name and ID. Use window-loaded, file-loaded, window-will-close, and mpv audio-reconfig, af.changed, end-file and shutdown. No fictional unload event. |
| Labels and graphs | [mpv audio filters](https://mpv.io/manual/stable/#audio-filters): `lavfi=[graph]`, labeled `af add` replacement and `af remove @label`. Owned label: `org_audioboost_iina_v1`; never clear/set the entire list. |
| DSP | [FFmpeg audio filters](https://ffmpeg.org/ffmpeg-filters.html): equalizer, bass, acompressor, volume and alimiter. Linked compression, finite numeric parameters, limiting after gain, automatic limiter makeup disabled. |
| Distribution | [Creating Plugins](https://docs.iina.io/pages/creating-plugins.html): flat ZIP `.iinaplgz`, `.iinaplugin-dev` development symlink and standard plugin directory. |

Two implementation details were also checked in official IINA source: [mpv command permission/error handling](https://github.com/iina/iina/blob/develop/iina/JavascriptAPIMpv.swift) with the [command allowlist](https://github.com/iina/iina/blob/develop/iina/AppData.swift), and [sidebar lifecycle/listener clearing](https://github.com/iina/iina/blob/develop/iina/JavascriptAPISidebarView.swift). This explains the required file-system permission and registering handlers after loadFile.

The [plugin instance teardown](https://github.com/iina/iina/blob/develop/iina/JavascriptPluginInstance.swift) clears IINA-managed resources but provides no JavaScript teardown callback for audio filters. Master bypass before plugin-manager unload, or restarting IINA afterwards, is a documented requirement. Window-close cleanup is implemented and tested; hot-unload cleanup cannot be guaranteed by the public API.

[PlayerCore lifecycle](https://github.com/iina/iina/blob/develop/iina/PlayerCore.swift) also shows that IINA reuses idle players after window close. Close therefore suspends processing and cancels timers, retaining lifecycle subscriptions so file-loaded can resume. Full disposal is reserved for shutdown or explicit controller disposal.

Automated verification covers unit behavior, IINA's minimal module wrapper, synthetic DSP and the installed IINA libmpv's native filter list. Browser inspection covers the sidebar with a simulated message bridge. These do **not** substitute for a listening test or certify a complete live IINA UI session on every supported macOS release. See [TESTING.md](TESTING.md).
