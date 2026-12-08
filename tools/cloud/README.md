# Google Cloud: usage, quotas and the spending rules

Three small scripts and the rules for anything that costs money. **Nothing about the project is in
this repo**: no project id, key, token, billing account or account name. You supply them:

```sh
export ZB_GCP_PROJECT=<project id>
export ZB_GCP_PROJECT_NUMBER=<project number>   # setquota.py only
gcloud auth login                               # your own account
```

| Script | What it does | Changes anything? | Time |
| --- | --- | --- | --- |
| `usage.py` | Requests per Google API and method: this month, and the last 24 h | no | 5 s |
| `quota.py <service...>` | The daily limits and any cap set on them | no | 5 s per service |
| `setquota.py <service> <metric> <per day>` | Sets a hard daily cap. Asks before applying | **yes** | 5 s |

Python 3, standard library only. Keys belong in `.env` (git-ignored) or the deploy's secret store,
never in a script, a log or a commit.

## Rules for paid calls

1. **Test servers use no Google tiles, no Gemini and no speech.** `tools/gates/serve.sh` starts them
   that way (`GOOGLE_MAPS_API_KEY= GEMINI_API_KEY=invalid ZB_NO_TTS=1`). Use it for every gate,
   functional test, props, interiors and people sheet, and every measurement.
2. **Only these use real 3D tiles**, reusing one page for many shots: realism hero sheets, renderer
   comparisons, and final before / after sheets for the owner. Every game load is one tiles
   "root load", and the live site draws on the same daily allowance.
3. **Hard daily caps are set on the project** (`quota.py` shows them; the owner sets them with
   `setquota.py`). Google refuses requests above a cap rather than billing them. Keep the caps:
   they are the backstop, not the plan.
4. **Log every paid session** in a ledger kept outside the repo, one line each, in the format of
   `ledger.example.csv` (`model` is the API or model used, e.g. `tiles3d`).
5. **Flag anything expensive to the owner before running it**, and check `usage.py` at the end of a
   day of heavy work.
6. A Places key, where one is needed for shop checks, is used locally only and never deployed.

## Shared machine rules

- Three browser runs at once; measurements alone (`tools/gates/README.md`).
- Don't assume a port is free. `serve.sh` picks one and records it; `run.sh` checks the server is
  serving your build before testing it.
