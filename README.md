# Cue Ready

A web page that gets performance music show-ready for QLab. Students and staff drop in their audio, and Cue Ready:

1. **Checks quality**: flags low-bitrate downloads, muffled/phone-quality audio, clipping, a silent channel, out-of-phase stereo, low sample rates and silent files.
2. **Trims silence** from the start and end. The waveform has draggable start/end handles; moving the end in adds a fade-out (3 s by default, editable).
3. **Normalises loudness** to **−18 LUFS integrated** with a **−1 dBTP true-peak ceiling** (ITU-R BS.1770-4 / EBU R128 measurement, look-ahead true-peak limiter only when needed).
4. **Converts** to **WAV, 48 kHz, 24-bit, stereo** (AIFF / 44.1 kHz / 16-bit available in Technician settings).
5. **Renames** to `Event-Group-Track Title.wav`.

Batch mode: add many files and use **Download all (.zip)**. The ZIP includes `Cue Ready report.csv` with before/after loudness, peaks and any quality notes.

Everything runs in the browser. Audio is never uploaded by the page, and there's no server to run or pay for.

## Changing the setup

Edit [`js/config.js`](js/config.js):

- `uploadUrl`: optional. Off (empty) on the public site. Set it to an upload page, such as a OneDrive **Request files** link, to add a **Send to …** button that downloads the finished file and then opens the upload page. Useful for an internal version for one school or production.
- `recipientName`: the name on that button (e.g. "Mr Turner").
- `defaults`: loudness target, peak ceiling, format, bit depth, sample rate, silence threshold and default fade lengths.

Users can override the defaults under **Technician settings** (saved in their browser only).

### Making a OneDrive "Request files" link (for an internal version)

In OneDrive (web), create a folder, select it, choose **Request files**, and copy the link. People with the link can upload into the folder but can't see what's in it.

## Fonts

Headings use **Big Shoulders Display**; everything else uses **Atkinson Hyperlegible**, designed by the Braille Institute for readability. Both are self-hosted from `fonts/` under the SIL Open Font License, so the page makes no requests to third-party font services.

## Hosting (GitHub Pages)

The workflow in `.github/workflows/pages.yml` runs the tests and publishes the site whenever `main` changes. In the repository's **Settings → Pages**, set **Source** to **GitHub Actions**.

## Development

No build step. Serve the folder and open it:

```bash
npm start   # python3 -m http.server 8080 → http://localhost:8080
```

Run the tests (Node 20+; ffmpeg on PATH enables the cross-checks against ffmpeg's EBU R128 meter):

```bash
npm test
```

Layout:

- `js/audio/`: loudness (BS.1770), true peak (4× oversampling), limiter, silence detection, quality analysis, processing chain
- `js/encode/`: WAV/AIFF writers and a ZIP writer
- `js/probe.js`: reads file headers to report the original format
- `js/worker.js`: runs analysis and processing off the main thread
- `js/app.js`: the interface
