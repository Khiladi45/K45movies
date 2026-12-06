# Local Videos

Run the website on the computer that contains the movies. The Local Videos page accepts an absolute folder path, such as `D:\Movies`. Click Open folder, then choose a file. Subfolders are included. Refresh rescans the folder, and Search filters filenames and folder names.

## Start

From the website checkout's `web` directory, install dependencies once with `npm ci`, then run `npm run dev -- --port 3200`. Open `http://127.0.0.1:3200/local`. Restart an existing development server after updating so the new local-startup configuration takes effect.

For production mode on this computer, run `npm run build`, then `npm start -- --port 3200`. The frontend, provider backend and local-file backend share this process.

FFmpeg and FFprobe platform binaries are installed with the dependencies. Another computer needs its own `npm ci` and its own folder selection. `K45_FFMPEG_PATH` and `K45_FFPROBE_PATH` can override the installed tools with full executable paths.

The chosen folder and its signing key are saved in the ignored `web/.local-videos.json`. Files remain in the chosen folder. Local Videos adds no movie upload or file copying step. On Windows, copy a folder path from File Explorer's address bar. The folder control is a path field rather than a native operating-system dialog.

## Playback and tracks

- Compatible H.264/AAC MP4 and VP8/VP9/AV1 WebM use direct, bounded byte-range reads.
- MKV, HEVC, incompatible audio, alternate audio selection and lower-resolution playback use H.264/AAC stereo compatibility streaming through hls.js. This path transcodes video at the requested resolution. Original in the resolution list refers to resolution, not lossless video passthrough.
- Audio tracks appear as a list with their language, title where available, and codec. Switching retains the playback position and paused/playing state.
- Text subtitles embedded in the movie are extracted to WebVTT. SRT, ASS/SSA, WebVTT and MP4 text tracks are supported. ASS styling is reduced to text.
- Matching sidecar subtitles, such as `Movie.en.srt`, appear automatically. The Captions panel also accepts an individual external SRT/VTT file from the browser file picker.
- PGS, VobSub and other image subtitles are listed with an explicit unsupported reason. OCR and subtitle burn-in are not implemented.
- Seeking, volume, speed, framing, zoom, fullscreen and Continue Watching reuse BrowserPlayer. Picture-in-picture stays disabled.

## Resource and access limits

The npm development and production commands force a `127.0.0.1` bind and enable the local-file API in that process. Raw Next.js starts leave the API disabled unless someone deliberately sets `K45_LOCAL_VIDEOS=1`. Enable that flag only with a loopback bind. Host and Origin checks defend against cross-site browser access but do not independently prove the remote peer is local.

Files have signed root-scoped identifiers. Real-path checks reject escapes outside the selected folder. Directory scans skip symlinks and hidden entries. Local FFmpeg processes accept file and pipe protocols. Existing provider network SSRF protections remain in place.

Library scans stop at 3,000 movies or 10,000 directory entries and eight subfolders deep. Larger libraries can be split across smaller chosen folders. The page reports truncation. Only the opened file is inspected for tracks.

Compatibility playback generates independent six-second VOD segments at the requested time. It does not convert the entire movie before a distant seek. Conversion is limited to two processes, a queue of twelve operations, sixty seconds per segment and 32 MB of output per segment. Completed segment and subtitle buffers share a 128 MB LRU cache. Client cancellation stops in-flight tools and removes queued requests. Text subtitle extraction is limited to 4 MB and thirty seconds.

High-bitrate 4K, HEVC decoding, HDR and slow disks may require more processing time. Choose 1080p or 720p if conversion cannot keep pace. HDR tone mapping is not implemented. These limits do not establish lag-free playback for every file or computer.

## Verification

The automated checks use generated media rather than the user's movie collection. The [browser results](local-videos/playback.json) include desktop and phone widths, direct MP4, 1080p multitrack MKV, E-AC-3 audio switching, embedded and external subtitles, resolution changes, seeking, resume, retry, and HEVC compatibility. Reported frame counts cover short samples, not full-length films. The phone-width run reuses segment caches warmed by the desktop run.

The desktop run in Chrome 158 measured the following on this PC. Seeking includes waiting until the video leaves its seeking state and has a decodable frame.

| Operation | Observed time |
| --- | --- |
| Start 1080p MP4 | 0.86 s |
| Seek the MP4 to 18 seconds | 0.31 s |
| Start 1080p MKV compatibility playback | 2.11 s |
| Switch from English AAC to Tamil E-AC-3 and resume | 2.05 s |
| Seek compatibility playback at 720p | 2.78 s |

Short sampling intervals recorded 117 rendered MP4 frames, 111 rendered 1080p MKV frames and 113 rendered 720p MKV frames, each with zero dropped frames. Both widths reported zero axe violations. This is synthetic fixture evidence, not a performance guarantee for full movies.

The [server smoke](../scripts/provider-smoke/local-video-server.mts) exercises actual FFmpeg/FFprobe calls, byte ranges and HEAD, uppercase MKV sidecars, subtitle extraction, seeked segment timestamps, bad identifiers, cross-site requests, default-disabled access and cancellation of a running conversion. The existing provider playback E2E was rerun after the integration.

Repeat the browser check against a local production server, using a separate Playwright dependencies folder.

```powershell
$env:K45_SMOKE_SITE_URL = 'http://127.0.0.1:3200'
node scripts/provider-smoke/local-videos.mjs docs/local-videos/playback.json PLAYWRIGHT_ROOT CHROME_EXE
```

The script temporarily selects a generated fixture folder. Use a test server with `K45_LOCAL_CONFIG_FILE` pointing to a temporary configuration file to isolate it from your saved folder.

Dependency installation retained every existing lockfile package version. npm audit still flags inherited cross-spawn/minimatch development-tool dependencies and related ESLint packages. This feature does not resolve those pre-existing advisories.
