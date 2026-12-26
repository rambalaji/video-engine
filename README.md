# video-engine

Turns a folder with a storyboard into a 1080x1920 video.

No licence is granted. The code is public so that workflows can use it; all rights are reserved.

## Use it in a workflow

Pin the action to a full commit SHA.

```yaml
permissions:
  contents: read
jobs:
  video:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@fbc6f3992d24b796d5a048ff273f7fcc4a7b6c09 # v5
        with:
          persist-credentials: false
      - uses: <owner>/video-engine@<commit sha>
        with:
          dir: path/to/folder
```

The result is an artifact named `video`, holding `video.mp4` and `meta.json`, kept 90 days.

Everything in the folder's text and art is drawn into the video, and on a public repository the artifact is public too.

## The folder

Symlinks are refused.

`meta.json` holds exactly three text fields: `id` (lower-case letters, digits, hyphens), `title` and `description`.

`storyboard.json`:

| Field | Value |
|---|---|
| `version` | `1` |
| `theme.wordmark` | Text shown as the maker's name |
| `theme.voice` | `name`, one of `af_heart`, `am_michael`, `bf_emma`; `pitch`, a number |
| `theme.tokens` | `canvas`, `textPrimary`, `textSecondary`, `accentGreen`, `accentBlue`, `accentYellow`, `ambientGreen`, `ambientBlue` (hex or `rgb()`/`rgba()`); `radiusFull` (px or %) |
| `scenes[]` | `type` (`card` or `group`), `role`, `headline`, `body`, `narration`. All are required; `body` and `narration` may be empty |
| `chip` | Optional label; required when there is a group scene |
| `mascot` | Optional name of a folder of mascot art inside this folder |

A group scene cannot have the role `proof`. Text holding `{{` or `}}` is refused, and so is text that does not fit its box. `samples/` has two working folders.

## Run it here

Node 20 or later.

```bash
npm ci
node speak/fetch-model.mjs
node cli.mjs samples/group out
npm test
RENDER_TESTS=1 npm test
```

The model download is about 90 MB, and the first render also downloads a headless browser. Exit code 2 means the render was refused and the message says why.
