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
| `theme.voice` | `name`, one of `af_heart`, `am_michael`, `bf_emma`; `pitch`, a number of semitones (`0` leaves the voice as it is) |
| `theme.tokens` | `canvas`, `textPrimary`, `textSecondary`, `accentGreen`, `accentBlue`, `accentYellow`, `ambientGreen`, `ambientBlue` (hex or `rgb()`/`rgba()`); `radiusFull` (px or %) |
| `scenes[]` | `type` (`card`, `group`, `explain` or `brand`), `role` (`hook`, `ache`, `reveal`, `proof` or `close`), `headline`, `body`, `narration`. All are required; `body` and `narration` may be empty |
| `scenes[].diagram` | Optional, group scenes only: `pile`, `sort`, `groups` or `tags`. Draws the moving rows for that step, without the mascot |
| `example` | Required when a scene has `diagram`: `groups` (three of `label`, `count`, `name`, `amount`), `tags` (one to three, one per group in order) and `badge`, all text |
| `scenes[].illustration` | Required on explain scenes: `pile`, `capture`, `scan` or `list`. An explain scene draws one headline over that illustration, with no body line and no caption bar, so its `body` must be empty |
| `document` | Required when there is an explain scene: `receipt` (`title`, and optionally both `totalLabel` and `totalValue`; without them the total line is drawn as bars), `fields` (three of `label`, `value`) and `list` (`title`, two to four `rows` of `name`, `tag`), all text. Every word the illustrations draw comes from here |
| `cards` | Optional: `logo`, a PNG next to `storyboard.json`, drawn in the corner, and `endLine`, the text under it on a last silent card. `start: true` adds a silent 2.9 s start card: the logo scales in with the name under it, then moves into the corner. `wordmark`, a PNG, draws the name as art instead of text |
| `chip` | Optional label; required when there is a group scene |
| `mascot` | Optional name of a folder of mascot art inside this folder |

A group scene cannot have the role `proof`. A `brand` scene is a silent 1.2 s beat that shows the name; its `headline`, `body` and `narration` must be empty, and it needs `cards`. An explain scene needs `document` and `chip`. Text holding `{{` or `}}` is refused, and so is text that does not fit its box. `samples/` has four working folders; `samples/rows` uses the diagram and the cards, and `samples/explain` uses explain scenes, the start card and a brand beat.

Limits, each refused with a message:

- The video is at most 90 seconds.
- A word in a narration is at most 42 characters.
- A narration over 509 tokens of the voice model (counted after the text is turned into sounds) is refused; split it into two scenes.

## Mascot art

The mascot folder holds `mascot.json` and PNG files:

```json
{
  "layers": { "<layer>": "<file>.png" },
  "motion": { "bob_pixels": 10, "bob_seconds": 2, "tilt_degrees": 3, "squash": 0.03 },
  "blink": { "every_seconds": 3, "seconds": 0.15 }
}
```

Every layer is required: `body`, `eyelids`, `mouth-1`, `mouth-2`, `mouth-3`. Each file name is plain, with no folders in it. All numbers are zero or more; `bob_seconds` and `every_seconds` are above zero.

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
