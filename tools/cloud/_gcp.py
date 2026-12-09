"""Shared bits for the Google Cloud usage and quota scripts.

Nothing about the project lives in this repo. Set:
  ZB_GCP_PROJECT          the project id
  ZB_GCP_PROJECT_NUMBER   the project number (setquota.py only)
Authentication is your own gcloud login (gcloud auth login); the token is read at run time
and never stored or printed.
"""
import json
import os
import subprocess
import sys
import urllib.request


def project():
    p = os.environ.get("ZB_GCP_PROJECT")
    if not p:
        sys.exit("Set ZB_GCP_PROJECT to the Google Cloud project id.")
    return p


def project_number():
    n = os.environ.get("ZB_GCP_PROJECT_NUMBER")
    if not n:
        sys.exit("Set ZB_GCP_PROJECT_NUMBER to the Google Cloud project number.")
    return n


def token():
    try:
        return subprocess.check_output(["gcloud", "auth", "print-access-token"]).decode().strip()
    except (OSError, subprocess.CalledProcessError):
        sys.exit("No access token: install gcloud and run gcloud auth login.")


def call(url, tok, data=None, method=None):
    headers = {"Authorization": "Bearer " + tok, "User-Agent": "zouba-tools/1.0", "X-Goog-User-Project": project()}
    body = None
    if data is not None:
        headers["Content-Type"] = "application/json"
        body = json.dumps(data).encode()
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    return json.load(urllib.request.urlopen(req))


def err_text(e):
    return getattr(e, "read", lambda: b"")()[:300]
