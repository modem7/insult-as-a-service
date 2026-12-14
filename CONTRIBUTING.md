# Contributing

## Adding an insult

Never edit `data/insults.json` by hand. Write a batch file, a JSON array, and merge it:

```json
[
  {"text": "The linter has a question. It is: why?", "types": ["lint"], "spicy": false}
]
```

```bash
npx tsx scripts/add.ts batch.json
npm run stats
```

`scripts/add.ts` validates the whole pool first and writes nothing if anything is wrong.

### Fields

- `text`: 1 to 200 characters, no control characters or newlines, and unique ignoring case (all enforced). By convention, and not enforced: straight apostrophes, no trailing spaces, no templating such as `${USER}`.
- `types`: one or more of `general`, `build`, `test`, `lint`, `deploy`, `timeout`.
- `spicy`: `true` if it swears. Mild entries (`false`) must not contain profanity; the validator enforces it.

### Content rules

- Punch at the code, build, process or situation. Never at protected characteristics, health, family or bereavement, and no real named people or companies.
- Original wording. Do not copy lines from other insult generators.
- Vary the form: one-liners, mock status messages, fake error codes, backhanded encouragement, dry corporate-speak. No more than a third in any one form.
- Tie the entry to its failure type, so it is not interchangeable with another type.
- Read it aloud. If it is merely rude and not funny, drop it.

## Checks

```bash
npm run stats      # every type must read "ok"; the minimums live in data/targets.json and the data test fails below them
npm test
npm run lint
npm run typecheck
```

Do not run a formatter over the Markdown or `data/insults.json`; Biome is configured to leave them alone.
