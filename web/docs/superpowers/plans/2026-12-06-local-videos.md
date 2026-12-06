# Local Videos Implementation Plan

The user selected folder-based local playback and asked to implement it. Execute inline in the existing website worktree.

Goal: browse a chosen folder and play its movies in BrowserPlayer with audio and subtitle selection, resume, seeking, and existing framing controls.

Architecture: persist one approved root locally. A loopback-only API lists supported movies and resolves signed, root-scoped file identifiers. FFprobe discovers tracks on opening a file. Compatible MP4/WebM plays through bounded byte-range reads. A VOD HLS compatibility path generates independent, cached H.264/AAC segments at the requested time, allowing distant seeks without converting the whole movie first. Text subtitles become WebVTT. Image subtitles are listed with an explicit unsupported reason. No full movie upload or whole-file memory buffer.

Tech stack: existing Next.js, React, BrowserPlayer and hls.js, with platform FFmpeg/FFprobe binaries and environment overrides.

Decisions: a folder-path field provides a portable root selector. Local startup enables the file API and enforces a loopback bind. Same-origin browser checks supplement that bind. Symlinks and traversal outside the configured root are rejected. Conversion has bounded parallelism, timeouts, cancellation and a byte-limited cache. Playback cannot promise zero dropped frames for every codec and computer.

- [x] Add failing tests for loopback/same-origin checks, byte ranges, root containment, track parsing and VOD segment planning.
- [x] Implement guarded root configuration, listing, file inspection, direct ranges, subtitle extraction and bounded compatibility segments.
- [x] Add Local Videos navigation, folder input, library search and playback launch. Reuse BrowserPlayer for source and audio selection with position retained.
- [x] Add subtitle track lists and external SRT/VTT selection to the player.
- [x] Run tests, typecheck, lint, production build and browser fixtures for MP4, multitrack MKV, subtitles, seeking, switching and cancellation. Report startup, seek and dropped frames on measured fixtures.
- [x] Document setup, format limits and measured evidence. Commit and push website changes.

Verification and decisions recorded in `docs/LOCAL_VIDEOS.md` and `docs/local-videos/playback.json`. Independent review found and verified fixes for local-only startup enforcement, uppercase sidecar matching and retry autoplay. Browser measurements identified stale seek-position capture during audio switching, fixed by reading the current media position before changing sources.
