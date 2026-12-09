"""Set a hard daily cap on a Google API, so requests above it are refused instead of billed.

  ZB_GCP_PROJECT=<id> ZB_GCP_PROJECT_NUMBER=<number> \\
    python3 tools/cloud/setquota.py <service> <metric> <requests per day> [--yes]

  e.g. setquota.py static-maps-backend.googleapis.com billable_default 300

Find the metric names with quota.py. This CHANGES the project: it prints what it will do and
asks first unless --yes is given. The owner decides the caps (see README.md).
"""
import sys
import urllib.parse

from _gcp import call, err_text, project, project_number, token

args = [a for a in sys.argv[1:] if a != "--yes"]
if len(args) != 3 or not args[2].isdigit():
    sys.exit(__doc__)
svc, metric, val = args[0], args[1], int(args[2])
project()
N = project_number()
print(f"Cap {svc} {metric} at {val} per day.")
if "--yes" not in sys.argv and input("Type yes to apply: ").strip() != "yes":
    sys.exit("Nothing changed.")
tok = token()
lim = f"projects/{N}/services/{svc}/consumerQuotaMetrics/{urllib.parse.quote(svc + '/' + metric, safe='')}/limits/%2Fd%2Fproject"
url = f"https://serviceusage.googleapis.com/v1beta1/{lim}/consumerOverrides?force=true"
try:
    d = call(url, tok, data={"overrideValue": str(val)}, method="POST")
    print("OK", svc, metric, val, d.get("name", "").split("/")[-1])
except Exception as e:  # noqa: BLE001
    print("ERR", svc, metric, err_text(e))
    sys.exit(1)
