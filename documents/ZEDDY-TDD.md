# ZEDDY — Technical Design Document & How-To Guide

**ZEDDY** is a chat-guided copilot that walks a user from an SAP Datasphere replication flow to a live, exposed OData URL — ready to be consumed by Microsoft Fabric. It runs entirely client-side (no backend calls of its own) and mirrors, step by step, a real Datasphere click-path that was verified end-to-end against a live tenant during development.

This document is two things at once:
1. A **technical design document** — what was built, why, and how the pieces fit together.
2. A **how-to guide** — the real Datasphere steps ZEDDY walks a user through, illustrated with actual screenshots captured while verifying this flow.

---

## 1. Purpose & Scope

Business users and integration engineers need a repeatable way to take a Datasphere object — either an existing view or one freshly built from a replication flow — and turn it into a URL that Microsoft Fabric (or any OData-aware tool) can consume. That path has a few non-obvious gotchas (below), and ZEDDY exists to make them impossible to miss.

**In scope:** guiding the view → expose → secure → consume → export flow, and generating the export artifacts (Python script, cURL, REST connection descriptor, Power Query snippet).
**Out of scope (for now):** ZEDDY does not call the Datasphere API on the user's behalf — it guides clicks in the user's own Datasphere session and never asks for a password.

## 2. Prerequisites

- Access to an SAP Datasphere space (this doc uses `MACTEST` throughout).
- A Datasphere admin role sufficient to create OAuth clients and assign scoped roles (specifically: **User** privilege with **CRUD**, not just read, on your own global role — see §5 pitfalls).
- Python 3 (stdlib only, no `pip install` needed) if you plan to use the export script.

## 3. Architecture

```
ZEDY1/
├── app/
│   ├── *.PNG                     # raw screenshots captured during live verification
│   └── zeddy/                    # the ZEDDY copilot app (static, no build step)
│       ├── index.html            # screen structure, sidebar wizard, chat drawer
│       ├── zeddy.css             # layout + orange/white palette
│       ├── zeddy-bot.css         # mascot, chat bubbles, guide-image styling
│       ├── zeddy.js              # state machine, chat engine, screen logic
│       └── assets/               # the same screenshots, renamed/ordered for in-app use
├── datasphere_export_odata.py    # standalone CLI: list/fetch registered OData views
├── test_odata.sh                 # quick bash smoke test (curl-only)
├── db/, srv/, package.json       # CAP project shell — reserved for a future backend service
└── documents/
    └── ZEDDY-TDD.md               # this document
```

**Why static/client-side:** the same reasoning as any pre-sales walkthrough build — it needs to run anywhere, demo without a backend, and never touch real credentials. ZEDDY never asks for a Datasphere password; the "Connect" step only captures the tenant URL and space name to build correct links.

**State machine (`zeddy.js`):** a single `S` object tracks the wizard's progress (selected view, exposed/released flags, OAuth client details, approved OData URL). Screens are plain `<div class="btp-screen">` blocks toggled by class; the sidebar nav rail unlocks each step only once its prerequisite is complete (`unlockNav` / `markDone` / `flagNav`).

**Chat engine:** `zeddySay()` / `zeddyChoices()` / `zeddyImage()` render into a slide-out drawer, and can attach a screenshot inline (`opts.image`) — this is the "guide with real images" mechanism requested for the walkthrough steps below.

## 4. The Real Datasphere Walkthrough (what ZEDDY guides you through)

This is the actual sequence of clicks, verified live. Each step below is one ZEDDY guides in-app with the same image.

### 4.1 Find or build a view

Open your space's **Data Builder** and locate the replication flow or table you want a view from.

![Data Builder canvas](../app/view.PNG)

Right-click the node (or drag it onto a new View object) and choose **New View**; give it a technical name.

![Creating a view](../app/create.PNG)

### 4.2 Expose for Consumption — and Release

In the view editor's right-hand panel, flip **Expose for Consumption** to **On**.

![Expose for Consumption toggle](../app/toggle.PNG)
![Expose toggle, detail view](../app/togg2.PNG)

> **Pitfall — easy to miss:** the consumption API only serves objects in **Released** state. An exposed-but-Draft view still returns `403 Forbidden` on the OData call. Set **Release State → Released** and redeploy — this is a one-way action; a released object's structure must stay stable until formally deprecated with a successor object.

![Confirming exposed + deployed](../app/expose%20for%20consumption.PNG)

### 4.3 Create an OAuth client — Purpose must be "Technical User"

Go to **System Configuration → App Integration → OAuth Clients → Add**.

![New OAuth Client dialog](../app/rediret.PNG)

> **Pitfall — the one that costs the most time:** the **Purpose** dropdown offers three options. Only one works for server-to-server data reads:
> - ❌ **Interactive Usage** (Authorization Code grant) — needs a live user login, not usable for `client_credentials`.
> - ❌ **API Access** — per SAP's own KBA (3533410), this is a two-legged grant built for the SCIM 2.0 API and SAC-related calls. **It cannot retrieve Datasphere objects at all**, no matter how its access scopes are configured — it will authenticate fine and then fail with `401 Unauthorized grant type` or, on the data call, an opaque `403`.
> - ✅ **Technical User** — the only purpose that supports `client_credentials` against the consumption API.

If you're choosing an **Access** scope on an API Access client (the wrong path above), this is what that scope picker looks like — shown here only so it's recognizable, not because it's the route to take:

![OAuth access scopes checklist](../app/whattoputhereOauth.PNG)

### 4.4 Assign the technical user to the space's scoped role — on the client itself

This is the step people miss even after picking "Technical User" correctly: creating the client is not enough. On the OAuth client's own edit screen, under **Roles**, assign the scoped role for your target space (e.g. `MACTEST`). This is what actually grants read access — the client's own "Data Access" scope alone is not sufficient.

![Technical user with space role assigned — the working configuration](../app/assigned%20role%20to%20z.PNG)

For reference, scoped roles live under **Security → Roles**, one auto-generated per space:

![Scoped roles list](../app/scoped%20roles.PNG)

Opening a scoped role's **Users** tab shows current members — note that an OAuth "API Access" client's technical identity will **not** appear here as an addable user; only "Technical User"-purpose clients do:

![Scoped role Users tab](../app/users.PNG)

The role's **Task** tab shows its underlying Create/Read/Update/Delete privilege matrix, for reference:

![Scoped role task matrix](../app/mactets.PNG)

> **Pitfall — a dead end worth naming:** `Security → Users → Create User` is a wizard for provisioning **human** accounts (it requires an email tied to an identity provider). It is *not* how a Technical User's space access gets granted, and creating one here does not connect to your OAuth client. Skip it for this flow.

![The Create User wizard — not the right tool for this](../app/userid.PNG)

### 4.5 Call the OData endpoint

With a valid token from the Technical User client:

```
GET {tenant}/api/v1/datasphere/consumption/relational/{SPACE}/{VIEW}/{VIEW}
Authorization: Bearer {access_token}
```

![A successful request](../app/odata%20request%20now%20appears.PNG)
![Sample output](../app/output.PNG)

## 5. Using the ZEDDY App

1. Open `app/zeddy/index.html` (or serve the folder: `python3 -m http.server` from `app/zeddy/`).
2. ZEDDY asks your name, then offers **"Guide me from a Replication Flow"** (walks §4.1 with a mock "create view" step) or **"Browse my existing views"** (a mock table with a few views in different released/exposed states, so you can see the flagging logic).
3. **Connect** — enter your tenant URL and space; no password is ever requested.
4. **Build → Expose** — two checkboxes mirror §4.2; Continue stays disabled until both are checked.
5. **Secure → OAuth** — mirrors §4.3–4.4, including the "Purpose must be Technical User" warning inline; click **Simulate: Create Client & Assign Role** to proceed.
6. **Consume** — shows the constructed OData URL with JSON / XML / cURL preview tabs (the JSON preview uses a real trimmed sample row captured from `V_SALESORDERITEM_FABRICS`). Approve to unlock export.
7. **Export** — download a working Python script, copy a cURL snippet, download a REST connection descriptor (`.json`), or copy a Power Query (Excel/Fabric pivot) snippet. The catalog grid lists every OData URL registered as ready for consumption.

## 6. Using the Export Script

```bash
export DS_TOKEN_URL="https://<tenant>.authentication.<region>.hana.ondemand.com/oauth/token"
export DS_CLIENT_ID="..."
export DS_CLIENT_SECRET="..."

python3 datasphere_export_odata.py list
python3 datasphere_export_odata.py fetch V_SALESORDERITEM_FABRICS --top 5
python3 datasphere_export_odata.py fetch V_SALESORDERITEM_FABRICS --out rows.json
```

To register more views, add entries to the `CATALOG` list at the top of the script — no other changes needed. Stdlib-only (`urllib`), no `pip install` required. This script was validated by actually running it against a live tenant during development.

## 7. Lessons Learned (troubleshooting quick-reference)

| Symptom | Cause | Fix |
|---|---|---|
| Token request: `400 invalid_request — missing necessary request parameters` | Hit the wrong token endpoint (e.g. a Mobile Services URL) | Use the tenant's XSUAA endpoint: `https://<tenant>.authentication.<region>.hana.ondemand.com/oauth/token` |
| Token request: `401 invalid_client — Unauthorized grant type` | OAuth client's Purpose is "Interactive Usage" | Recreate with Purpose = **Technical User** |
| Token succeeds, but data call: `403 Forbidden` (empty body) | Technical user has no space role, or the view isn't exposed | Assign the space's scoped role directly on the OAuth client; verify **Expose for Consumption → On** |
| Still `403` after exposing and assigning a role | View is exposed but still **Draft** | Set **Release State → Released** and redeploy |
| OAuth client won't appear in a scoped role's Users list | It was created with Purpose = "API Access" | Recreate with Purpose = **Technical User** — only that type is a linkable identity |

## 8. Next Steps

- Build an **MTA** (`mta.yaml`) around this app and `cf push` (or `cf deploy`) it to Cloud Foundry. No manifest exists yet — this is the next phase of work, not yet started.
- Extend `CATALOG` in `datasphere_export_odata.py` (and the ZEDDY export catalog) as more views are exposed.
