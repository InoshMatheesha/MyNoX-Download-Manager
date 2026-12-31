# Changelog

Each release's notes on GitHub come from its section here (`## [X.Y.Z]`, see
`.github/workflows/release.yml`).

## [Unreleased]

## [1.0.12] - 2027-01-01

### Fixed

- **Downloads slowed down by MyNoX's own reconnecting.** A connection much slower than the best
  one is reconnected, but the best was what one connection reached with the line to itself. Next
  to that, eight sharing the same line all looked too slow, and MyNoX cut and reopened good
  connections every 2 seconds for the whole download ("much slower than the other connections;
  reconnecting", dozens of times in a download's log). While the connections together keep the
  line busy, each is now measured against its share of it, a short burst no longer counts as a
  speed, and one that is no faster after reconnecting is left alone for longer each time. A
  connection that is really stuck is still replaced. On the test server's shared line (64 MB):
  13 needless reconnects before, none now, and 14.5 s instead of 18.8 s.

- **The command line's `video-get` and `gallery-get` with a relative folder** (`-o videos`) saved
  into the temporary folder instead (since 1.0.8).

### Changed

- **YouTube videos come down over several connections**, as many as Options → Connection says, so
  one slow connection no longer sets the whole video's speed. (On a line one connection already
  fills, the speed is the same.) If YouTube refuses that, the download goes on over one, as before.

## [1.0.11] - 2026-12-28

### Fixed

- **A YouTube video took minutes to look up, then failed ("yt-dlp took too long and was
  stopped").** Some networks give a computer IPv6 that doesn't reach a site. A browser moves to IPv4
  at once; yt-dlp waited 20 s at every connection, so a look-up of 8 s took over three minutes, past
  the 90 s it gets. MyNoX now tries the site both ways first and keeps yt-dlp on IPv4 where only
  that answers (not through a proxy or a chosen network adapter).
- **The browser's Download video button offered qualities the video doesn't have** (4K on a 1440p
  video). The panel shows the video's own: on YouTube at once, as its player lists them, elsewhere
  as soon as MyNoX has looked the page up. 8K, 240p and 144p are there too when the video has them.
- **1080p on an upright video (a Short) saved a smaller one.** Its 1080x1920 counted as 1920 lines.
  Qualities are now named as sites name them, for wide films (1920x804) too.
- **A format picked in the panel could open a second window to choose again.** When the look-up
  fails, the download says why, with **Resume** to try again; the Download video window opens only
  for a list, or a page without that format.
- A format picked in the panel while MyNoX was hidden or minimized starts as soon as its look-up
  ends, and cancelling it during the look-up keeps it from starting.

### Changed

- **The download window opens at the click.** It shows "Looking the page up..." and goes on to the
  download by itself. The look-up already starts as the panel opens, so a format picked a few
  seconds later downloads at once. The extension is 0.1.5: after updating, click **Reload** on the
  browser's extensions page (or restart the browser).
- **Updating, redesigned.** One window of one size from the check to the restart (it grew and moved
  before): MyNoX's icon in a ring while it looks, the new version beside its notes, then the update
  on a line of four steps, **Download**, **Verify**, **Install** and **Restart MyNoX**, with the
  size, the speed and the time left. It moves on every frame instead of ten times a second, and
  stands still when Windows' animations are off. The new version opens with what is new in it.
- **Something is on screen for the whole update (Windows).** MyNoX used to vanish as soon as the
  setup started, and came back seconds later. It now stays until the setup is ready; then a small
  window of the setup's shows how far it is, until the new version's window is open. A setup that
  can't run (the administrator's permission refused) is told in the update window, with **Retry**,
  instead of leaving MyNoX closed.

### Release tools

- **Releases from a PC (`tools/installer/release.ps1`) are checked against the app's own release
  key.** 1.0.10 was first published with `SHA256SUMS.txt` signed by another key, so **Update now**
  refused it and offered the release's page on GitHub instead; it was republished by the Release
  workflow with the right signature. The script now stops before publishing when the signature
  isn't the one MyNoX checks, and runs the build with `powershell.exe` by its full path.

## [1.0.10] - 2026-12-18

### Fixed

- **A format picked on the browser's Download video button seemed to do nothing.** MyNoX looked
  the video up first (5–20 seconds on YouTube) and only then listed it, so the click looked lost.
  The download is now listed the moment the format is clicked, as "Looking the page up...", and
  starts by itself as soon as the look-up answers, under the video's own name. A page that can't
  be downloaded that way still opens the Download video window, and its row goes away. The button
  itself pulses from the click until MyNoX answers. The extension is 0.1.4: after updating, click
  **Reload** on the browser's extensions page (or restart the browser).

## [1.0.9] - 2026-12-01

### Added

- **Formats right on the browser's Download video button.** A click opens a frosted-glass panel
  over the video: **Best quality**, 2160p, 1440p, 1080p, 720p, 480p or 360p as MP4, or MP3 (320
  or 128 kbps), Opus or the original sound. Pick one and MyNoX looks the video up and downloads it
  at once, named after the video, into the Video (or Music) folder, without its window; **More
  options…** opens the Download video window as before. A list, a page without a video, or no
  yt-dlp opens the window instead. The extension comes with MyNoX 1.0.9: after updating, click
  **Reload** on the browser's extensions page (or restart the browser) so it takes the new one.

### Fixed

- **A plain video file (a `.mp4` link or player) offered nothing to download** in the Download
  video window: yt-dlp lists no formats for such a file, only the file itself. It is offered as
  its one format again (with MP3, Opus and FLAC from its sound when ffmpeg is there).
- **The button over a video stayed on in fullscreen.** Going fullscreen from the keyboard (F on
  YouTube) leaves the player focused, and a keyboard-focused player kept the button for good. In
  fullscreen it now fades once the pointer and the keys rest, as the player's own controls do;
  in a normal view a keyboard-focused player keeps it, as before (#480).

## [1.0.8] - 2026-12-01

### Fixed

- **"yt-dlp failed: [Errno 13] Permission denied: 'C:\WINDOWS\system32\tmp….tmp'".** A helper
  (yt-dlp, gallery-dl, ffmpeg) started in MyNoX's own working folder, which is
  `C:\Windows\System32` when Windows starts MyNoX (at sign-in, or for the browser), and yt-dlp
  couldn't write its scratch files there. Every helper now starts in the temporary folder.

### Changed

- **A video starts downloading seconds sooner.** Download Now downloads from the page as
  "Download video from a page" just looked it up, instead of having yt-dlp look it up again
  (about 5 s on YouTube); a download started later, or tried again, still looks it up afresh.
  The command line's `video-get` does the same.
- **The download window remembers Show/Hide details**: the next window opens with its details
  as the last one was left.

### Removed

- Two screenshots nothing showed (`mynox-choice-light.webp`, `progress-choice-light.webp`),
  which failed the Help pictures check.

## [1.0.7] - 2026-12-01 (not published: its release build stopped on a flaky test)

### Changed

- **Signed programs and installers.** `tools/installer/build.ps1` signs every program, the setup,
  its uninstaller and the portable .exe with `.private/codesign.pfx` when it exists;
  `tools/installer/codesign-cert.ps1` makes that certificate. The certificate is self-signed, so
  Windows SmartScreen can still warn about a new download.
- Cleanup: the README's second screenshot moved to `docs/images/progress-classic.webp`, the logos
  from `Logos/` to `art/`, and the unused `assets/` and `tools/release/` folders are gone, as is
  the unused `mynox-mcp` workspace dependency.

### Fixed

- `build.ps1` passed a sign command holding quoted paths to Inno Setup broken in two; it now writes
  them as Inno Setup's `$q`, so signing works from Windows PowerShell and in `release.yml`.

## [1.0.6] - 2026-11-21

### Changed

- **MyNoX Island is the default** for a new install (an existing one keeps its theme).
- **MyNoX Island in blue and graphite.** The amber signal colour is now blue, so the backdrop's
  glow, the speed, the rings and the primary buttons are blue; the dark side is graphite
  (#1B1E24, its cards #23272F) instead of near-black.
- **Soft shadows.** The Dynamic Island, the panels, the switch's thumb, the knobs, the labels
  and the primary buttons cast real blurred shadows; the hard dark slab under each is gone. The
  primary buttons glow in their own colour and are lit from above.
- **A new dock.** Add URL is a glowing orb; the other commands sit in shallow pods, one for each
  group, in place of the hairline dividers; a blue dot under a button tells that its state is on
  (the main queue running, Always dark); a glyph rises a little under the pointer; the moon is a
  true crescent. The dock no longer touches the window's bottom edge.
- **The chip strip** fades the chips that go out of sight instead of laying a band of colour
  over the backdrop.

### Updating

- From 1.0.5, Help → Check for updates installs this version. From 1.0.4 or earlier, install
  1.0.5 or this version by hand once (releases before 1.0.5 trust a key that signs nothing).

## [1.0.5] - 2026-11-21

### New

- **MyNoX Island, a second theme of MyNoX's own** (View → Theme, grouped with MyNoX Choice).
  Technical glass: an instrument panel under frosted glass, light and dark, in graphite with
  one amber signal colour. Its own layout:
  - **The Dynamic Island**, a dark capsule at the top. While downloads run it shows the first
    one's progress ring, name and speed, and a count of the others; the pointer on it opens it
    further (how many run, their speed together, the time left, a bar). A download that just
    finished shows there for a few seconds. A click opens that download's window (or the
    finished file); idle, it opens Add URL.
  - **A header set in type**: the view's name large, the scope and count above it, and the
    download speed in large monospaced figures over a minute and a half of it as a sparkline.
  - **A filter bar**: All Downloads, Unfinished and Finished as a sliding switch, then the
    categories and queues as chips (a queue's dot shows whether it runs; right-click a chip for
    its menu; the strip scrolls sideways when they don't all fit), and Find.
  - **A floating dock of round buttons** for the toolbar's commands, Add URL the large amber
    one, Add Torrent and the queues with their drop-downs, Always dark at its end; each names
    itself in a small dark label above it. What shows and the Speed Limiter's switch sit at its
    sides.
- **A new download window in MyNoX Island**: the state in a small island, a progress ring with
  the share done, the file's name and speed set large, four readings without boxes, and two
  rows of chips that act at once: a **speed limit** (Off, 256 KB/sec, 1 MB/sec, 4 MB/sec) and
  **When done** (show the complete dialog, exit MyNoX, or turn the computer off). **Details**
  opens the connections as an amber rail with their table (a torrent's own tabs), the full
  Speed Limiter and Options on completion.
- MyNoX Island carries its own type: Space Grotesk for headings and labels and JetBrains Mono
  for every number (both under the SIL Open Font License, see ATTRIBUTION.md).

### Changed

- **A new release signing key.** The previous one's private half was never available to sign a
  release with, so no release before this one ever installed through Help → Check for updates;
  this version's own `MyNoX-1.0.5-*.exe` still needs installing by hand, but from the next
  release on, Check for updates works normally.

## [1.0.4] - 2026-11-17

### Fixed

- **No more game overlay in MyNoX's windows.** RivaTuner Statistics Server (MSI Afterburner's
  on-screen display) painted its CPU/GPU/FPS readout over the title bar of the download window
  and the others. MyNoX now tells RivaTuner to leave it alone (the exe exports
  `RTSSHooksCompatibility`); anyone who wants the overlay back can set `ForceHooking=1` in the
  `[Hooking]` section of RivaTuner's profile for mynox.exe.
- **Round buttons without the underline.** The bottom edge of Pause, Cancel, Hide details and
  every other button was a straight line that ran past MyNoX Choice's rounded corners. It now
  follows the button's own curve, solid along the bottom and fading as it climbs the corners.

## [1.0.3] - 2026-11-16

### Changed

- **MyNoX Choice's dark mode** has depth instead of pure black: the sidebar (#0F1115), the canvas
  (#13161B) and the cards and list (#191D24) are three steps apart, with crisp 1px borders
  (#262B35) round the buttons, the search box and the list.
- **MyNoX Choice's title bar** shows only the logo and "MyNoX", centred (the window keeps its
  full title in the taskbar).
- **Help → Home Page** opens the website, https://mynox-download-manager.vercel.app, which now
  has a floating island navigation bar, the total downloads and 3D motion.

## [1.0.2] - 2026-11-16

### New

- **MyNoX Choice is the default** for a new install (an existing one keeps its theme), now in
  graphite and white: a black-and-grey dark mode and a real light mode, the sidebar included,
  with blue only as the accent.
- **A new download window** in MyNoX Choice: a segmented tab switch, the file with its type and
  share done, tiles for downloaded, speed and time left, the state with resume capability and
  the server, a slim progress rail, and Pause as the primary button.
- **View → Tray icon** works: Minimize to the notification area, Keep running when closing the
  window, and Hide to the notification area now.
- **The website** (`web-ui/`): MyNoX's download page, with the latest release's files.

### Changed

- **Help** no longer has Tell a friend or Support MyNoX, and About no longer links to Sponsors.

## [1.0.1] - 2026-11-16

### New

- **MyNoX Choice**, a theme of MyNoX's own with its own layout (**View → Theme → MyNoX Choice**):
  a midnight sidebar with the downloads library and a big **Add URL** button, a header with the
  view's name and a search box, an action bar, the list on a card with a progress bar under each
  download's status, a live download speed card and a **Speed Limiter** switch. Fold the sidebar
  to icons with its button. Every menu, shortcut and command is still there, in light and dark.
- **Add the browser extension in one click:** **Add it now** in the browser extension's window
  (**Tasks → Browser extension...**, or **Add to browser** in MyNoX Choice's sidebar) opens the
  browser's extensions page, copies the extension's folder and shows the three clicks left to do
  there, then says when the extension is connected.
- **Portable .exe:** the portable copy is now one `MyNoX-<version>-portable.exe` that unpacks
  MyNoX into any folder or USB stick, and **Update now** updates such a copy with it.

### Changed

- A release has the setup (x64), the portable .exe and the signed `SHA256SUMS.txt`; the zips are
  gone, and the extension comes inside MyNoX (setup and portable).
- The README thanks the original project MyNoX is built on.

## [0.5.4] - 2026-11-15

The first release of **MyNoX Download Manager** for Windows 10 and 11.

### Highlights

- **Fast downloads:** each file is split over several connections (8 by default, up to 32), and a
  download that stops (the internet, the power, the server) picks up where it was.
- **Browser integration:** the extension for Chrome, Edge, Brave, Opera, Vivaldi and Firefox hands
  every download link to MyNoX and puts a **Download video** button on video pages. It comes with
  MyNoX and with every release, ready to add (see the README).
- **Videos and playlists** from YouTube and many other sites, **torrents and magnet links**, the
  **link grabber**, **queues and the scheduler**, the **speed limiter**, **portable mode** and a
  **remote control** from your phone.
- **86 languages** and several themes, light and dark.
- **Help → Check for updates** finds a new release on GitHub and installs it after checking its
  signed `SHA256SUMS.txt`.
- The new MyNoX logo across the app, the installer and the browser extension.
