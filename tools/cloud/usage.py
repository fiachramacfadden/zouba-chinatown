"""Requests made to each Google API by the project: this month so far, and the last 24 hours.

  ZB_GCP_PROJECT=<project id> python3 tools/cloud/usage.py

Read-only (Cloud Monitoring). Costs nothing.
"""
import datetime as dt
import urllib.parse

from _gcp import call, err_text, project, token

P = project()
tok = token()
now = dt.datetime.now(dt.timezone.utc).replace(microsecond=0, tzinfo=None)


def q(start, label):
    params = {
        "filter": 'metric.type="serviceruntime.googleapis.com/api/request_count"',
        "interval.startTime": start.isoformat() + "Z",
        "interval.endTime": now.isoformat() + "Z",
        "aggregation.alignmentPeriod": f"{int((now - start).total_seconds())}s",
        "aggregation.perSeriesAligner": "ALIGN_SUM",
        "aggregation.crossSeriesReducer": "REDUCE_SUM",
        "aggregation.groupByFields": ["resource.label.service", "resource.label.method"],
    }
    url = f"https://monitoring.googleapis.com/v3/projects/{P}/timeSeries?" + urllib.parse.urlencode(params, doseq=True)
    try:
        d = call(url, tok)
    except Exception as e:  # noqa: BLE001
        print(label, "ERR", err_text(e))
        return
    print("==", label)
    rows = []
    for s in d.get("timeSeries", []):
        l = s["resource"]["labels"]
        n = sum(int(p["value"].get("int64Value", 0)) for p in s["points"])
        rows.append((n, l.get("service"), l.get("method")))
    for n, sv, m in sorted(rows, reverse=True)[:25]:
        print(f"{n:>8} {sv} {m}")


q(now.replace(day=1, hour=0, minute=0, second=0), "this month so far")
q(now - dt.timedelta(days=1), "last 24h")
