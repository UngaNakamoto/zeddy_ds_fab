#!/usr/bin/env python3
"""
ZEDDY export — pull Datasphere OData views for Microsoft Fabric.

Set these three env vars first (from the OAuth client's App Integration page —
Purpose: Technical User, with a scoped role for the target space assigned on
the client itself):

    export DS_TOKEN_URL="https://<tenant>.authentication.<region>.hana.ondemand.com/oauth/token"
    export DS_CLIENT_ID="..."
    export DS_CLIENT_SECRET="..."

Usage:
    python3 datasphere_export_odata.py list
    python3 datasphere_export_odata.py fetch V_SALESORDERITEM_FABRICS [--top N] [--out file.json]

Verified end-to-end against a live tenant. To register more views, just add
entries to CATALOG below.
"""
import base64
import json
import os
import sys
import urllib.request
import urllib.parse

TENANT = "https://eddyfi-ds-qa.ca10.hcs.cloud.sap"

CATALOG = [
    {"space": "MACTEST", "view": "V_SALESORDERITEM_FABRICS"},
]


def get_token():
    token_url = os.environ["DS_TOKEN_URL"]
    client_id = os.environ["DS_CLIENT_ID"]
    client_secret = os.environ["DS_CLIENT_SECRET"]
    data = urllib.parse.urlencode({"grant_type": "client_credentials"}).encode()
    req = urllib.request.Request(token_url, data=data, method="POST")
    req.add_header("Content-Type", "application/x-www-form-urlencoded")
    basic = base64.b64encode(f"{client_id}:{client_secret}".encode()).decode()
    req.add_header("Authorization", f"Basic {basic}")
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read())["access_token"]


def odata_url(space, view):
    return f"{TENANT}/api/v1/datasphere/consumption/relational/{space}/{view}/{view}"


def fetch(space, view, top=None):
    token = get_token()
    url = odata_url(space, view)
    if top:
        url += f"?$top={top}"
    req = urllib.request.Request(url)
    req.add_header("Authorization", f"Bearer {token}")
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read())


def main():
    if len(sys.argv) < 2 or sys.argv[1] not in ("list", "fetch"):
        print(__doc__)
        return
    if sys.argv[1] == "list":
        print("Views ready for consumption:")
        for entry in CATALOG:
            print(f"  {entry['space']}/{entry['view']}  ->  {odata_url(entry['space'], entry['view'])}")
        return

    view_name = sys.argv[2] if len(sys.argv) > 2 else None
    entry = next((e for e in CATALOG if e["view"] == view_name), None)
    if not entry:
        print(f"! '{view_name}' isn't in CATALOG — run 'list' to see what's registered.")
        sys.exit(1)
    top = None
    if "--top" in sys.argv:
        top = sys.argv[sys.argv.index("--top") + 1]
    data = fetch(entry["space"], entry["view"], top=top)
    out_path = None
    if "--out" in sys.argv:
        out_path = sys.argv[sys.argv.index("--out") + 1]
    text = json.dumps(data, indent=2)
    if out_path:
        with open(out_path, "w") as f:
            f.write(text)
        print(f"Wrote {out_path}")
    else:
        print(text)


if __name__ == "__main__":
    main()
