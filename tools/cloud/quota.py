"""Show the daily limits (default and any cap set by us) for one or more Google services.

  ZB_GCP_PROJECT=<project id> python3 tools/cloud/quota.py tile.googleapis.com places.googleapis.com

Read-only (Service Usage). Costs nothing.
"""
import sys

from _gcp import call, err_text, project, token

P = project()
tok = token()
if len(sys.argv) < 2:
    sys.exit("usage: quota.py <service> [service...]   e.g. tile.googleapis.com")
for s in sys.argv[1:]:
    print("==", s)
    try:
        d = call(f"https://serviceusage.googleapis.com/v1beta1/projects/{P}/services/{s}/consumerQuotaMetrics?view=BASIC", tok)
    except Exception as e:  # noqa: BLE001
        print("ERR", err_text(e))
        continue
    for m in d.get("metrics", []):
        for l in m.get("consumerQuotaLimits", []):
            for b in l.get("quotaBuckets", []):
                if b.get("dimensions"):
                    continue
                print(f'  {m["metric"].split("/")[-1]:40} {l["unit"]:14} eff={b.get("effectiveLimit")} ovr={b.get("consumerOverride", {}).get("overrideValue")}  {l["name"].split("/services/")[-1]}')
