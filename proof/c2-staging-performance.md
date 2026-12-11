# C2 staging performance · 2026-12-11

## Release and profile

Measured the dedicated [staging Worker](https://agenturers-c1-staging.mitchellknoth.workers.dev/) at commit `0e33eef`, Cloudflare version `1cad0669-d192-4828-84ee-30555c0b8a0b` at 100% traffic. All 17 served assets matched the build byte for byte. The Match and Passport namespace IDs and v1 migration were preserved. The desktop keyboard journey passed on this deployment in both default and reduced-motion modes.

The probe used Chromium on an Apple M2 Max running macOS 26.6.2. Each case used a fresh browser context, a 390 × 844 CSS-pixel viewport, 2× device scale, touch emulation, service workers blocked, and the HTTP cache disabled. DevTools applied 4× CPU slowdown, 100 ms emulated network latency, 1.6 Mbit/s down and 750 kbit/s up over the actual staging connection. Edge caches, guest placement and regional network conditions were uncontrolled. Chromium 151.0.7922.34 ran all samples.

## Measurements

Eight ready-starter matches produced 160 accepted inputs. All four measured gates passed.

| Gate | Observed on staging | Budget |
| --- | ---: | ---: |
| First-playable route, largest encoded body total | 16,640 B (16.25 KiB) | ≤350 KiB |
| Starter assets, largest decoded static total across both routes | 37,513 B (36.63 KiB) | ≤1 MiB |
| Navigation to first accepted legal move, slowest ready guest | 2.723 s | ≤3 s |
| Pointer down to local feedback, p95 | 24.0 ms | ≤100 ms |

| Timing | Median | p95 |
| --- | ---: | ---: |
| Navigation to first playable controls | 1519.3 ms | 1737.0 ms |
| Navigation to first legal input | 1545.4 ms | 1766.6 ms |
| Navigation to first accepted command | 1741.0 ms | 2723.3 ms |
| Pointer down to local feedback | 22.0 ms | 24.0 ms |
| Command request to acknowledgment | 141.2 ms | 228.2 ms |
| Pointer down to acknowledgment | 151.3 ms | 237.6 ms |
| Sample import to preview | 58.6 ms | 84.9 ms |
| Plain paste to preview | 25.1 ms | 27.6 ms |
| Selected Skill file to preview | 18.1 ms | 27.8 ms |

The ready starter board used at most 15,793 encoded body bytes. The private import-to-practice route used at most 16,640. The largest total including Chromium's transfer overhead was 21,140 bytes. Neither route fetched separate media or font files. The additional fresh guest reached the first legal input in 1.839 s and received its acknowledgment at 2.170 s.

## How to read the measurements

- **Playable bytes.** Resource Timing sums the actual encoded response bodies of the document, modules, styles and same-origin API responses available before the first starter input. The import route is sampled after Paper Finch's first private practice move. Transfer size additionally includes Chromium's per-response header allowance. The asset comparison uses the larger decoded static size, including HTML, script and CSS. The entire shipped static bundle was 50,773 bytes across 17 files.
- **Ready starter.** An existing guest cookie was provisioned before navigation. Each cold navigation then fetched the board and Passport, activated Start quest, created a new match and tapped a legal card. Times start at navigation start. The probe also recorded a separate first visit starting without a cookie, including guest issuance. Deliberation and source acquisition were outside this timing.
- **Local feedback.** Each ready guest submitted the same 20 legal touch actions through victory. From the browser's pointer-down timestamp, the probe verified the control was disabled and the pending status visible, then timestamped the second animation-frame callback as an upper bound on the first paint opportunity. Every sample preceded its corresponding server response. This measures application feedback in Chromium. Physical display scanout was unobserved.
- **Acknowledgment.** Command request start to response end measures the browser-observed acknowledgment round trip. Input to acknowledgment also includes input handling before the request. Subsequent snapshot reads and reward settlement are outside these durations.
- **Import.** With the review page loaded, timers ran from sample or paste selection, or the file input's change event, until a validated card and enabled approval were ready for paint. Each run used Paper Finch, a 21-byte plain paste and a small single-file Skill. File acquisition, picker interaction and human review are separate study observations.
- **Sampling.** All eight ready runs from the full-precision acceptance batch are included. An earlier batch used rounded samples and also passed. Threshold comparisons use the raw timings. Medians use the middle values and p95 uses nearest rank. For the startup gate the report uses the slowest ready run. The separate first visit is descriptive. Physical iOS Safari, physical Android Chrome and first-time-user observations remain open.

## Reproduce

With Python Playwright and Chromium installed, from the repository root run:

```sh
python proof/browser-performance.py https://agenturers-c1-staging.mitchellknoth.workers.dev /tmp/c2-result.json
```

Use `CHROMIUM_BIN` for an existing Chromium executable. The probe creates disposable guest matches on the supplied origin and writes timings and byte counts. [Raw measurements](c2-staging-performance.json) · [Delivery spec](https://github.com/mitchellknoth/agenturers/issues/11)
