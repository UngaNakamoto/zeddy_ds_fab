/* ==================== ZEDDY — DATASPHERE TO FABRIC COPILOT ====================
   Runs entirely client-side against mock/demo data, same philosophy as any
   pre-sales walkthrough build: every screen and step mirrors a real SAP
   Datasphere click-path (App Integration -> OAuth Clients, Space Management ->
   Roles, Data Builder -> Expose for Consumption), verified end-to-end against a
   live tenant. The one real, working example baked in throughout
   (MACTEST / V_SALESORDERITEM_FABRICS) is an actual endpoint that was tested
   during that verification session — not a fabricated sample. */

// ==================== STATIC DATA ====================
const REAL_TENANT = 'https://eddyfi-ds-qa.ca10.hcs.cloud.sap';
const REAL_SPACE = 'MACTEST';
const REAL_VIEW = 'V_SALESORDERITEM_FABRICS';
const REAL_ODATA_URL = `${REAL_TENANT}/api/v1/datasphere/consumption/relational/${REAL_SPACE}/${REAL_VIEW}/${REAL_VIEW}`;

const VIEWS = [
  { id: 'v1', name: REAL_VIEW, released: true, exposed: true, desc: 'Already live — released, exposed, and reachable over OData right now.' },
  { id: 'v2', name: 'V_CUSTOMER_MASTER_QA', released: false, exposed: false, desc: 'Draft — built from a CUSTOMER_REPL replication flow, not yet exposed.' },
  { id: 'v3', name: 'V_INSPECTION_EQUIPMENT', released: false, exposed: true, desc: 'Exposed, but still Draft — will 403 on OData until Released.' },
  { id: 'v4', name: 'V_INVOICE_LINE_ITEMS', released: true, exposed: false, desc: 'Released, but Expose for Consumption is still Off.' }
];

// A real (trimmed) sample of what V_SALESORDERITEM_FABRICS returns, captured during
// live verification — used to make the JSON/XML preview honest rather than invented.
const SAMPLE_ROW = {
  SalesDocument: '0000001001', SalesDocumentItem: '000010', SalesDocumentType: 'ZOR',
  Material: 'BILLABLE_SERVICES', SalesDocumentItemText: 'Pre-Inspection phase',
  SoldToParty: '0001019001', Plant: '4411', NetAmount: 190000, TransactionCurrency: 'NOK',
  RequestedDeliveryDate: '20230915', OverallSDProcessStatus: 'C'
};

// ==================== STATE ====================
const S = {
  userName: null,
  pendingAnswerHandler: null,
  mode: null, // 'guided' | 'browse'
  tenant: REAL_TENANT,
  space: REAL_SPACE,
  connectionTested: false,
  connectionOk: false,
  views: VIEWS.slice(),
  selectedView: null,
  oauthClientName: 'ZEDDY_FABRIC_OAUTH',
  oauthTechUserId: 'ZEDDY001',
  oauthDone: false,
  odataUrl: null,
  odataApproved: false
};

// ==================== DOM SHORTHAND ====================
const $ = (id) => document.getElementById(id);
const qs = (sel, root) => (root || document).querySelector(sel);
const qsa = (sel, root) => Array.from((root || document).querySelectorAll(sel));

// ==================== TOAST ====================
function showToast(title, message, type) {
  const c = $('toast-container');
  if (!c) return;
  const el = document.createElement('div');
  el.className = 'toast' + (type ? ` toast-${type}` : '');
  const iconClass = type === 'danger' ? 'fa-triangle-exclamation' : type === 'success' ? 'fa-circle-check' : 'fa-wand-magic-sparkles';
  el.innerHTML = `<i class="fa-solid ${iconClass} toast-icon ${type || 'orange'}"></i><div class="toast-content"><span class="toast-title">${title}</span><span class="toast-message">${message}</span></div>`;
  c.appendChild(el);
  setTimeout(() => el.remove(), 5200);
}

// ==================== ZEDDY STATE (mascot expression) ====================
function setZeddyState(mode) {
  qsa('.zeddy-avatar').forEach(el => {
    el.classList.remove('idle', 'thinking', 'alert', 'success');
    el.classList.add(mode);
  });
  $('btn-open-zeddy').classList.toggle('has-alert', mode === 'alert');
  $('zeddy-dock').classList.toggle('alert', mode === 'alert');
}

// ==================== CHAT ENGINE ====================
function zeddySay(text, opts) {
  opts = opts || {};
  const body = $('zeddy-drawer-body');
  const wrap = document.createElement('div');
  wrap.className = 'zeddy-msg';
  wrap.innerHTML = `<div class="zeddy-avatar ${opts.alert ? 'alert' : 'idle'}"><div class="visor"></div><div class="chin"></div></div>
    <div class="zeddy-bubble ${opts.alert ? 'alert' : ''}"><span class="who-label">ZEDDY</span>${text}</div>`;
  body.appendChild(wrap);
  if (opts.image) zeddyImage(opts.image.src, opts.image.caption);
  body.scrollTop = body.scrollHeight;
  setZeddyState(opts.alert ? 'alert' : 'idle');
  updateDockLabel(opts.alert ? text : null);
  openDrawer(false);
}
function zeddyImage(src, caption) {
  const body = $('zeddy-drawer-body');
  const wrap = document.createElement('div');
  wrap.className = 'guide-shot-wrap';
  wrap.innerHTML = `<img src="${src}" alt="${caption || 'Guide screenshot'}" data-lightbox="1"><div class="guide-shot-cap"><i class="fa-solid fa-camera"></i> ${caption || ''}</div>`;
  body.appendChild(wrap);
  body.scrollTop = body.scrollHeight;
}
function zeddySayUser(text) {
  const body = $('zeddy-drawer-body');
  const wrap = document.createElement('div');
  wrap.className = 'zeddy-msg from-user';
  wrap.innerHTML = `<div class="zeddy-bubble"></div>`;
  wrap.querySelector('.zeddy-bubble').textContent = text;
  body.appendChild(wrap);
  body.scrollTop = body.scrollHeight;
}
function zeddyChoices(items) {
  const body = $('zeddy-drawer-body');
  const wrap = document.createElement('div');
  wrap.className = 'zeddy-choices';
  items.forEach(it => {
    const chip = document.createElement('div');
    chip.className = 'zeddy-chip' + (it.cls ? ` ${it.cls}` : '');
    chip.textContent = it.label;
    chip.addEventListener('click', () => { wrap.remove(); zeddySayUser(it.label); it.onClick && it.onClick(); });
    wrap.appendChild(chip);
  });
  body.appendChild(wrap);
  body.scrollTop = body.scrollHeight;
}
function updateDockLabel(alertText) {
  $('zeddy-dock-label-text').textContent = alertText ? 'I think you should review this' : 'Ask ZEDDY';
}
function openDrawer(toggle) {
  const d = $('zeddy-drawer');
  if (toggle === false) { d.classList.add('open'); return; }
  d.classList.toggle('open');
}
function closeDrawer() { $('zeddy-drawer').classList.remove('open'); }
function minimizeDrawer() {
  const d = $('zeddy-drawer');
  d.classList.remove('open', 'fullscreen');
  $('zeddy-drawer-fullscreen').innerHTML = '<i class="fa-solid fa-expand"></i>';
}
function toggleDrawerFullscreen() {
  const d = $('zeddy-drawer');
  const nowFullscreen = d.classList.toggle('fullscreen');
  if (!d.classList.contains('open')) d.classList.add('open');
  $('zeddy-drawer-fullscreen').innerHTML = nowFullscreen ? '<i class="fa-solid fa-compress"></i>' : '<i class="fa-solid fa-expand"></i>';
  d.style.width = ''; d.style.height = '';
}
const DRAWER_POSITIONS = ['right', 'center', 'left'];
function cycleDrawerPosition() {
  const d = $('zeddy-drawer');
  const cur = DRAWER_POSITIONS.find(p => d.classList.contains('pos-' + p)) || 'right';
  const next = DRAWER_POSITIONS[(DRAWER_POSITIONS.indexOf(cur) + 1) % DRAWER_POSITIONS.length];
  d.classList.remove('pos-' + cur);
  d.classList.add('pos-' + next);
  d.style.width = ''; d.style.height = '';
  $('zeddy-drawer-position').title = `Panel position: ${next} (click to change)`;
}
function setupDrawerResize() {
  const handle = $('zeddy-drawer-resize');
  const drawer = $('zeddy-drawer');
  let dragging = false, startX = 0, startY = 0, startW = 0, startH = 0;
  handle.addEventListener('mousedown', (e) => {
    if (drawer.classList.contains('fullscreen')) return;
    dragging = true;
    handle.classList.add('dragging');
    startX = e.clientX; startY = e.clientY;
    startW = drawer.offsetWidth; startH = drawer.offsetHeight;
    document.body.style.userSelect = 'none';
    e.preventDefault();
  });
  document.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    const pos = DRAWER_POSITIONS.find(p => drawer.classList.contains('pos-' + p)) || 'right';
    const dx = e.clientX - startX, dy = e.clientY - startY;
    const minW = 340, maxW = window.innerWidth * 0.92;
    if (pos === 'right') drawer.style.width = Math.min(Math.max(startW - dx, minW), maxW) + 'px';
    else if (pos === 'left') drawer.style.width = Math.min(Math.max(startW + dx, minW), maxW) + 'px';
    else if (pos === 'center') {
      drawer.style.width = Math.min(Math.max(startW + dx, 360), maxW) + 'px';
      drawer.style.height = Math.min(Math.max(startH + dy, 320), window.innerHeight * 0.92) + 'px';
    }
  });
  document.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    handle.classList.remove('dragging');
    document.body.style.userSelect = '';
  });
}

// ==================== NAV RAIL ====================
function unlockNav(id) { const el = $(id); if (el) { el.classList.remove('pending'); el.classList.add('reachable'); } }
function markDone(id) { const el = $(id); if (el) { el.classList.remove('pending', 'flagged'); el.classList.add('reachable', 'done'); } }
function flagNav(id) { const el = $(id); if (el) { el.classList.remove('pending'); el.classList.add('reachable', 'flagged'); } }
function unflagNav(id) { const el = $(id); if (el) el.classList.remove('flagged'); }
function flagReview(navId, screenId, reasonHtml) {
  flagNav(navId);
  zeddySay(`⚠️ I think you should review this — ${reasonHtml}`, { alert: true });
  zeddyChoices([{ label: 'Review', cls: 'review', onClick: () => openScreen(screenId) }, { label: 'Not now', cls: 'ghost', onClick: () => {} }]);
}

// ==================== SCREEN NAV ====================
const STEPPER_MAP = {
  connect: 'connect', browse: 'build', expose: 'build',
  oauth: 'secure', consume: 'consume', export: 'consume'
};
function openScreen(id) {
  qsa('.btp-screen').forEach(s => s.classList.remove('active'));
  const target = $(`screen-${id}`);
  if (target) target.classList.add('active');
  qsa('.sidebar-item').forEach(a => a.classList.remove('active'));
  const nav = $(`nav-${id}`);
  if (nav) nav.classList.add('active');
  updateStepper(STEPPER_MAP[id] || 'connect');
  closeDrawer();
}
function updateStepper(phase) {
  const order = ['connect', 'build', 'secure', 'consume'];
  const idx = order.indexOf(phase);
  order.forEach((p, i) => {
    const el = $(`step-node-${p}`);
    if (!el) return;
    el.className = 'step' + (i < idx ? ' completed' : i === idx ? ' active' : '');
  });
}

function setUserName(name) {
  S.userName = name;
  const badge = document.querySelector('.user-name');
  if (badge) badge.textContent = name;
  const landing = $('landing-greeting');
  if (landing) landing.textContent = `Hi ${name}! I'm ZEDDY.`;
}

// ==================== LANDING / START ====================
function startTask(mode) {
  S.mode = mode;
  $('project-selector-text').textContent = 'Datasphere → Fabric';
  $('project-badge-text').textContent = mode === 'guided' ? 'Guided build' : 'Browse views';
  document.title = 'ZEDDY — Datasphere to Fabric Copilot';
  unlockNav('nav-connect');
  openScreen('connect');

  if (!S.userName) {
    zeddySay("Before we start — what's your name?");
    S.pendingAnswerHandler = (text) => {
      setUserName(text.trim() || 'there');
      askConnect();
    };
    return;
  }
  askConnect();
}
function askConnect() {
  zeddySay(`Nice to meet you, ${S.userName}. First, let's make sure I've got the right tenant and space — I've defaulted to <code>${S.tenant}</code>, space <code>${S.space}</code>. Ready to test?`);
  zeddyChoices([{ label: 'Test Connection', cls: 'primary', onClick: () => testConnection(false) }]);
}

// ==================== CONNECT ====================
function testConnection(forceFail) {
  S.tenant = $('conn-tenant').value.trim() || REAL_TENANT;
  S.space = $('conn-space').value.trim() || REAL_SPACE;
  setZeddyState('thinking');
  zeddySay(`Checking <code>${S.tenant}</code>…`);
  const statusEl = $('conn-test-status');
  statusEl.style.display = 'flex';
  statusEl.className = 'conn-status';
  statusEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Testing…';
  $('btn-test-connection').disabled = true;

  setTimeout(() => {
    $('btn-test-connection').disabled = false;
    S.connectionTested = true;
    if (forceFail) {
      S.connectionOk = false;
      statusEl.className = 'conn-status fail';
      statusEl.innerHTML = '<span class="dot"></span> Tenant unreachable';
      flagReview('nav-connect', 'connect', `I couldn't reach that tenant URL. Double-check it against your browser's address bar while you're in Datasphere — it should look like <code>https://&lt;tenant&gt;.&lt;landscape&gt;.hcs.cloud.sap</code>.`);
    } else {
      S.connectionOk = true;
      statusEl.className = 'conn-status ok';
      statusEl.innerHTML = '<span class="dot"></span> Reachable';
      unflagNav('nav-connect');
      $('btn-save-connection').disabled = false;
      zeddySay(`✅ Good — <code>${S.space}</code> on <code>${S.tenant}</code>. Ready to continue?`);
      zeddyChoices([{ label: 'Save & Continue', cls: 'primary', onClick: saveConnection }]);
    }
  }, 1000);
}
function saveConnection() {
  markDone('nav-connect');
  unlockNav('nav-browse');
  openScreen('browse');
  renderViewTable();
  $('browse-conn-banner').querySelector('span').textContent = `Connected to ${S.tenant} · space ${S.space}`;
  if (S.mode === 'guided') {
    zeddySay(`Let's build one from scratch. In Datasphere, open your space's <b>Data Builder</b> and find the <b>Replication Flow</b> you want to expose a view from.`, { image: { src: 'assets/01-datasphere-view-canvas.png', caption: 'Data Builder — the flow/view canvas' } });
    zeddyChoices([{ label: 'Start the guided build', cls: 'primary', onClick: guidedReplicationFlow }, { label: "I'll pick an existing view instead", onClick: () => zeddySay(`No problem — pick one from the table on screen, or tell me its name.`) }]);
  } else {
    zeddySay(`Here are the views I found in <b>${S.space}</b>. Pick one to continue — or ask me to guide you through building a new one from a replication flow instead.`);
    zeddyChoices(S.views.map(v => ({ label: `Use ${v.name}`, onClick: () => selectView(v.id) })));
  }
}

// ==================== FIND OR BUILD A VIEW ====================
function pillHtml(ok, yesLabel, noLabel) {
  return ok ? `<span class="status-pill done">${yesLabel}</span>` : `<span class="status-pill pending">${noLabel}</span>`;
}
function renderViewTable() {
  $('view-tbody').innerHTML = S.views.map(v => `
    <tr>
      <td><b>${v.name}</b><br><span style="font-size:0.7rem;color:var(--z-text-muted-dark);">${v.desc}</span></td>
      <td>${pillHtml(v.released, 'Released', 'Draft')}</td>
      <td>${pillHtml(v.exposed, 'Exposed', 'Not exposed')}</td>
      <td><button class="btn-btp-table-action" data-id="${v.id}">Use this view</button></td>
    </tr>`).join('');
  qsa('[data-id]', $('view-tbody')).forEach(btn => btn.addEventListener('click', () => selectView(btn.dataset.id)));
}
function selectView(id) {
  const v = S.views.find(x => x.id === id);
  if (!v) return;
  S.selectedView = v;
  $('btn-continue-to-expose').disabled = false;
  if (v.released && v.exposed) {
    zeddySay(`<b>${v.name}</b> is already released and exposed — fully wired for OData already. We can breeze through the remaining steps, or jump straight to the URL.`);
    zeddyChoices([{ label: 'Continue', cls: 'primary', onClick: continueToExpose }]);
  } else {
    zeddySay(`Got it — <b>${v.name}</b>. It still needs ${!v.exposed ? '<b>Expose for Consumption</b>' : ''}${!v.exposed && !v.released ? ' and ' : ''}${!v.released ? '<b>Release State → Released</b>' : ''} before OData will work. Let's fix that next.`);
    zeddyChoices([{ label: 'Continue', cls: 'primary', onClick: continueToExpose }]);
  }
}
function guidedReplicationFlow() {
  zeddySay(`Open the flow, then right-click the node you want a view from and choose <b>New View</b> (or drag it onto a new View object in the canvas). Give it a technical name in <code>Z_</code>/<code>V_</code> style.`, { image: { src: 'assets/02-create-view.png', caption: 'Creating a view from the flow' } });
  zeddySay(`What did you name the new view?`);
  S.pendingAnswerHandler = (text) => {
    const name = (text.trim() || 'V_NEW_VIEW').toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    const v = { id: 'custom-' + Date.now(), name, released: false, exposed: false, desc: 'Just built from your replication flow with ZEDDY.' };
    S.views.unshift(v);
    S.selectedView = v;
    renderViewTable();
    $('btn-continue-to-expose').disabled = false;
    zeddySay(`Nice — <b>${name}</b> is on the list. It's a fresh draft, so it still needs to be exposed and released before OData will serve it. Ready?`);
    zeddyChoices([{ label: 'Continue', cls: 'primary', onClick: continueToExpose }]);
  };
}

// ==================== EXPOSE FOR CONSUMPTION ====================
function continueToExpose() {
  markDone('nav-browse');
  unlockNav('nav-expose');
  openScreen('expose');
  const v = S.selectedView;
  $('expose-view-name').textContent = v ? v.name : 'the view';
  $('expose-toggle-cb').checked = !!(v && v.exposed);
  $('release-toggle-cb').checked = !!(v && v.released);
  updateExposeContinueState();
  zeddySay(`Two things need to be true on <b>${v ? v.name : 'this view'}</b> before OData will serve it: <b>Expose for Consumption → On</b>, and <b>Release State → Released</b>. Both live in the view editor's right-hand panel.`, { image: { src: 'assets/03-expose-toggle.png', caption: 'Expose for Consumption toggle' } });
  zeddySay(`Releasing is a one-way commitment — SAP locks the structure once you do, so only release it once you're happy with the columns.`, { image: { src: 'assets/05-expose-for-consumption.png', caption: 'Confirming it deployed as exposed' } });
}
function updateExposeContinueState() {
  $('btn-continue-to-oauth').disabled = !($('expose-toggle-cb').checked && $('release-toggle-cb').checked);
}
function continueToOauth() {
  if (S.selectedView) { S.selectedView.exposed = true; S.selectedView.released = true; }
  markDone('nav-expose');
  unlockNav('nav-oauth');
  openScreen('oauth');
  $('oauth-space-role').innerHTML = `<option>${S.space}</option>`;
  zeddySay(`Now the access side. Go to <b>System Configuration → App Integration → OAuth Clients → Add</b>, and set <b>Purpose</b> to <b>Technical User</b> — not "API Access" (that one's for SCIM/SAC and will 403 on data reads), and not "Interactive Usage" (needs a live login).`, { image: { src: 'assets/06-new-oauth-client-dialog.png', caption: 'New OAuth Client — Purpose dropdown' } });
  zeddySay(`Then — this is the step people miss — assign a <b>scoped role</b> for your space directly on that OAuth client's own <b>Roles</b> field. That's what actually grants read access; the client's own scope alone isn't enough.`, { image: { src: 'assets/08-technical-user-role-assignment.png', caption: 'Technical user + space role, assigned together' } });
}
function scopedRolesHtml() {
  return `<div class="guide-shot-wrap" style="margin-left:0;max-width:520px;margin-top:10px;">
      <img src="assets/09-scoped-roles-list.png" alt="Scoped roles list" data-lightbox="1">
      <div class="guide-shot-cap"><i class="fa-solid fa-camera"></i> Security &rarr; Roles &mdash; one auto-generated role per space</div>
    </div>
    <div class="guide-shot-wrap" style="margin-left:0;max-width:520px;margin-top:10px;">
      <img src="assets/10-scoped-role-users-tab.png" alt="Scoped role Users tab" data-lightbox="1">
      <div class="guide-shot-cap"><i class="fa-solid fa-camera"></i> That role's Users tab lists who has space access</div>
    </div>`;
}
function toggleScopedRolesHost() {
  const host = $('scoped-roles-host');
  host.innerHTML = host.innerHTML.trim() ? '' : scopedRolesHtml();
}
function createOauthSimulate() {
  S.oauthClientName = $('oauth-client-name').value.trim() || S.oauthClientName;
  S.oauthTechUserId = $('oauth-tech-user-id').value.trim() || S.oauthTechUserId;
  const statusEl = $('oauth-test-status');
  statusEl.style.display = 'flex';
  statusEl.className = 'conn-status';
  statusEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Creating client & assigning role…';
  $('btn-create-oauth').disabled = true;
  setTimeout(() => {
    $('btn-create-oauth').disabled = false;
    S.oauthDone = true;
    statusEl.className = 'conn-status ok';
    statusEl.innerHTML = `<span class="dot"></span> ${S.oauthTechUserId} created — ${S.space} role assigned`;
    $('btn-continue-to-consume').disabled = false;
    zeddySay(`✅ <b>${S.oauthTechUserId}</b> is set up with <code>client_credentials</code> access to <b>${S.space}</b>. Ready to pull the OData URL?`);
    zeddyChoices([{ label: 'Continue', cls: 'primary', onClick: continueToConsume }]);
  }, 1100);
}

// ==================== GET THE ODATA URL ====================
function continueToConsume() {
  markDone('nav-oauth');
  unlockNav('nav-consume');
  openScreen('consume');
  const v = S.selectedView || { name: REAL_VIEW };
  S.odataUrl = `${S.tenant}/api/v1/datasphere/consumption/relational/${S.space}/${v.name}/${v.name}`;
  $('consume-url-text').textContent = S.odataUrl;
  renderConsumeSnippet('json');
  zeddySay(`Here's the URL — same request/response shape I verified against <code>${REAL_VIEW}</code> live. Preview it as JSON, XML metadata, or a ready-to-run cURL below, then approve when it looks right.`, { image: { src: 'assets/12-odata-request-result.png', caption: 'What a successful 200 looks like' } });
}
function buildJsonSnippet() {
  const v = S.selectedView || { name: REAL_VIEW };
  const envelope = {
    '@odata.context': `${S.tenant}/api/v1/datasphere/consumption/relational/${S.space}/${v.name}/$metadata#${v.name}`,
    value: [SAMPLE_ROW]
  };
  return JSON.stringify(envelope, null, 2) + '\n\n// (trimmed — the real response includes 80+ columns per row)';
}
function buildXmlSnippet() {
  const v = S.selectedView || { name: REAL_VIEW };
  const props = Object.keys(SAMPLE_ROW).map(k => {
    const t = typeof SAMPLE_ROW[k] === 'number' ? 'Edm.Decimal' : 'Edm.String';
    return `      <Property Name="${k}" Type="${t}"/>`;
  }).join('\n');
  return `<edmx:Edmx Version="4.0" xmlns:edmx="http://docs.oasis-open.org/odata/ns/edmx">
  <edmx:DataServices>
    <Schema Namespace="${S.space}" xmlns="http://docs.oasis-open.org/odata/ns/edm">
      <EntityType Name="${v.name}">
${props}
      </EntityType>
    </Schema>
  </edmx:DataServices>
</edmx:Edmx>`;
}
function buildCurlSnippet() {
  const v = S.selectedView || { name: REAL_VIEW };
  return `# 1) get a token (Technical User client_credentials grant)
curl -s -X POST "<TOKEN_URL from your OAuth client>" \\
  -H "Content-Type: application/x-www-form-urlencoded" \\
  -u "<CLIENT_ID>:<CLIENT_SECRET>" \\
  --data-urlencode "grant_type=client_credentials"

# 2) call the OData endpoint with the returned access_token
curl -s -H "Authorization: Bearer <ACCESS_TOKEN>" \\
  "${S.tenant}/api/v1/datasphere/consumption/relational/${S.space}/${v.name}/${v.name}"`;
}
function renderConsumeSnippet(tab) {
  const host = $('consume-snippet-host');
  if (tab === 'xml') host.textContent = buildXmlSnippet();
  else if (tab === 'curl') host.textContent = buildCurlSnippet();
  else host.textContent = buildJsonSnippet();
}
function approveOdata() {
  S.odataApproved = true;
  markDone('nav-consume');
  unlockNav('nav-export');
  openScreen('export');
  renderCatalog();
  zeddySay(`Approved. Your URL's in the catalog now — export it as a Python script, a raw cURL snippet, a connection descriptor, or a Power Query snippet for Excel/Fabric pivoting.`);
}

// ==================== EXPORT TO FABRIC ====================
function currentCatalog() {
  const items = [{ space: REAL_SPACE, name: REAL_VIEW, desc: 'Verified live during setup — ready to consume right now.', url: REAL_ODATA_URL }];
  if (S.odataApproved && S.selectedView && S.selectedView.name !== REAL_VIEW) {
    items.push({ space: S.space, name: S.selectedView.name, desc: 'Just configured with ZEDDY.', url: S.odataUrl });
  }
  return items;
}
function renderCatalog() {
  const items = currentCatalog();
  $('export-catalog-grid').innerHTML = items.map((it, i) => `
    <div class="catalog-card">
      <span class="cc-space">${it.space}</span>
      <span class="cc-name">${it.name}</span>
      <span class="cc-desc">${it.desc}</span>
      <div class="cc-actions">
        <button class="btn-btp-action-outline" data-copy="${i}"><i class="fa-solid fa-copy"></i> Copy URL</button>
        <button class="btn-btp-action-solid" data-open="${i}"><i class="fa-solid fa-arrow-up-right-from-square"></i> Open</button>
      </div>
    </div>`).join('');
  qsa('[data-copy]', $('export-catalog-grid')).forEach(btn => btn.addEventListener('click', () => copyText(items[btn.dataset.copy].url, 'OData URL copied.')));
  qsa('[data-open]', $('export-catalog-grid')).forEach(btn => btn.addEventListener('click', () => window.open(items[btn.dataset.open].url, '_blank', 'noopener')));
}
async function copyText(text, msg) {
  try { await navigator.clipboard.writeText(text); showToast('Copied', msg, 'success'); }
  catch (e) { showToast('Copy failed', 'Your browser blocked clipboard access — copy it manually.', 'danger'); }
}
function buildPythonScriptContent() {
  const items = currentCatalog();
  const catalogPy = items.map(it => `    {"space": ${JSON.stringify(it.space)}, "view": ${JSON.stringify(it.name)}},`).join('\n');
  return `#!/usr/bin/env python3
"""
ZEDDY export — pull Datasphere OData views for Microsoft Fabric.

Set these three env vars first (from the OAuth client's App Integration page —
Purpose: Technical User):

    export DS_TOKEN_URL="https://<tenant>.authentication.<region>.hana.ondemand.com/oauth/token"
    export DS_CLIENT_ID="..."
    export DS_CLIENT_SECRET="..."

Usage:
    python3 datasphere_export_odata.py list
    python3 datasphere_export_odata.py fetch ${items[0].view || items[0].name} [--top N] [--out file.json]
"""
import base64
import json
import os
import sys
import urllib.request
import urllib.parse

TENANT = ${JSON.stringify(S.tenant)}

CATALOG = [
${catalogPy}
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
`;
}
function buildPowerQuerySnippet() {
  const v = S.selectedView || { name: REAL_VIEW };
  return `// Excel/Fabric — Get Data > Blank Query > Advanced Editor
// (Fabric's native OData connector with an OAuth2 credential is usually simpler —
//  use this only if you need a manual Web.Contents call, e.g. in Excel.)
let
    Url = "${S.tenant}/api/v1/datasphere/consumption/relational/${S.space}/${v.name}/${v.name}",
    Source = Json.Document(
        Web.Contents(Url, [
            Headers = [Authorization = "Bearer " & AccessToken] // supply AccessToken from your own token step
        ])
    ),
    value = Source[value],
    ToTable = Table.FromList(value, Splitter.SplitByNothing(), null, null, ExtraValues.Error),
    Expanded = Table.ExpandRecordColumn(ToTable, "Column1", Record.FieldNames(value{0}))
in
    Expanded`;
}
async function saveBlob(blob, filename, description, acceptTypes) {
  if (window.showSaveFilePicker) {
    try {
      const handle = await window.showSaveFilePicker({ suggestedName: filename, types: [{ description, accept: acceptTypes }] });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return;
    } catch (e) { /* user cancelled, or API unsupported — fall through */ }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
async function downloadPythonScript() {
  const blob = new Blob([buildPythonScriptContent()], { type: 'text/x-python' });
  await saveBlob(blob, 'datasphere_export_odata.py', 'Python script', { 'text/x-python': ['.py'] });
  showToast('Downloaded', 'datasphere_export_odata.py saved.', 'success');
}
async function downloadConnJson() {
  const v = S.selectedView || { name: REAL_VIEW };
  const desc = {
    tenant: S.tenant, space: S.space, view: v.name, odataUrl: S.odataUrl || REAL_ODATA_URL,
    authType: 'oauth2_client_credentials', clientPurposeRequired: 'Technical User',
    tokenUrlHint: 'https://<tenant>.authentication.<region>.hana.ondemand.com/oauth/token'
  };
  const blob = new Blob([JSON.stringify(desc, null, 2)], { type: 'application/json' });
  await saveBlob(blob, 'datasphere-connection.json', 'JSON file', { 'application/json': ['.json'] });
  showToast('Downloaded', 'datasphere-connection.json saved.', 'success');
}

// ==================== IMAGE LIGHTBOX ====================
function openLightbox(src) {
  $('guide-lightbox-img').src = src;
  $('guide-lightbox').classList.remove('hidden');
}
function closeLightbox() { $('guide-lightbox').classList.add('hidden'); }

// ==================== GENERIC MODAL ====================
function openModal(title, bodyHtml, buttons) {
  $('zeddy-modal-title').textContent = title;
  $('zeddy-modal-body').innerHTML = bodyHtml;
  $('zeddy-modal-foot').innerHTML = '';
  (buttons || []).forEach(b => {
    const btn = document.createElement('button');
    btn.className = `btn-btp ${b.cls || 'btn-btp-cancel'}`;
    btn.textContent = b.label;
    btn.addEventListener('click', b.onClick);
    $('zeddy-modal-foot').appendChild(btn);
  });
  $('zeddy-modal-overlay').classList.remove('hidden');
}
function closeModal() { $('zeddy-modal-overlay').classList.add('hidden'); }

// ==================== COMPOSER (free-text intents) ====================
function handleComposerSend() {
  const input = $('zeddy-drawer-input');
  const text = input.value.trim();
  if (!text) return;
  zeddySayUser(text);
  input.value = '';

  if (S.pendingAnswerHandler) {
    const handler = S.pendingAnswerHandler;
    S.pendingAnswerHandler = null;
    handler(text);
    return;
  }

  const t = text.toLowerCase();
  if (t.includes('url') || t.includes('odata')) {
    if (S.odataUrl) { zeddySay(`Here it is: <code>${S.odataUrl}</code>`); }
    else { zeddySay("We haven't reached the OData URL yet — let's finish exposing and securing the view first."); openScreen($('nav-browse').classList.contains('pending') ? 'connect' : 'browse'); }
  } else if (t.includes('connect')) {
    openScreen('connect'); zeddySay('Here you go — Connect to Datasphere is open.');
  } else if (t.includes('view')) {
    if (!$('nav-browse').classList.contains('pending')) { openScreen('browse'); zeddySay('Here you go — Find or Build a View is open.'); }
    else zeddySay("Let's connect first, then I'll open the view picker.");
  } else if (t.includes('oauth') || t.includes('technical user') || t.includes('secure')) {
    if (!$('nav-oauth').classList.contains('pending')) openScreen('oauth');
    else zeddySay('The Technical User step unlocks once the view is exposed and released — let\'s get there first.');
  } else if (t.includes('export') || t.includes('fabric') || t.includes('python')) {
    if (!$('nav-export').classList.contains('pending')) openScreen('export');
    else zeddySay("Export unlocks once you've approved the OData URL — let's finish that first.");
  } else {
    zeddySay("I can help with connecting to Datasphere, finding or building a view, exposing it for consumption, setting up a Technical User + OAuth client, retrieving the OData URL, or exporting to Fabric — try one of those, or use the buttons above at each step.");
  }
}

// ==================== INIT ====================
document.addEventListener('DOMContentLoaded', () => {
  qsa('.menu-accordion-title').forEach(title => {
    title.addEventListener('click', () => {
      const items = title.nextElementSibling;
      const caret = title.querySelector('i');
      if (items) {
        items.classList.toggle('hidden');
        caret.className = items.classList.contains('hidden') ? 'fa-solid fa-chevron-right' : 'fa-solid fa-chevron-down';
      }
    });
  });

  qsa('.sidebar-item').forEach(a => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      if (a.classList.contains('pending')) { zeddySay("That step isn't unlocked yet — let's finish the current one first."); openDrawer(false); return; }
      openScreen(a.dataset.screen);
    });
  });

  $('btn-open-zeddy').addEventListener('click', () => openDrawer());
  $('zeddy-dock').addEventListener('click', () => openDrawer());
  $('zeddy-drawer-close').addEventListener('click', closeDrawer);
  $('zeddy-drawer-minimize').addEventListener('click', minimizeDrawer);
  $('zeddy-drawer-position').addEventListener('click', cycleDrawerPosition);
  setupDrawerResize();
  $('zeddy-drawer-send').addEventListener('click', handleComposerSend);
  $('zeddy-drawer-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') handleComposerSend(); });
  $('zeddy-drawer-fullscreen').addEventListener('click', toggleDrawerFullscreen);
  $('zeddy-dock').classList.remove('hidden');

  // landing
  $('btn-start-guided').addEventListener('click', () => startTask('guided'));
  $('btn-start-browse').addEventListener('click', () => startTask('browse'));
  $('btn-open-catalog-shortcut').addEventListener('click', () => {
    unlockNav('nav-export');
    openScreen('export');
    renderCatalog();
  });

  // connect
  $('btn-test-connection').addEventListener('click', () => testConnection(false));
  $('btn-simulate-fail').addEventListener('click', () => testConnection(true));
  $('btn-connect-cancel').addEventListener('click', () => openScreen('landing'));
  $('btn-save-connection').addEventListener('click', saveConnection);

  // browse
  $('btn-guide-replication').addEventListener('click', guidedReplicationFlow);
  $('btn-back-to-connect').addEventListener('click', () => openScreen('connect'));
  $('btn-continue-to-expose').addEventListener('click', continueToExpose);

  // expose
  $('expose-toggle-cb').addEventListener('change', updateExposeContinueState);
  $('release-toggle-cb').addEventListener('change', updateExposeContinueState);
  $('btn-back-to-browse').addEventListener('click', () => openScreen('browse'));
  $('btn-continue-to-oauth').addEventListener('click', continueToOauth);

  // oauth
  $('btn-view-scoped-roles').addEventListener('click', toggleScopedRolesHost);
  $('btn-create-oauth').addEventListener('click', createOauthSimulate);
  $('btn-back-to-expose').addEventListener('click', () => openScreen('expose'));
  $('btn-continue-to-consume').addEventListener('click', continueToConsume);

  // consume
  qsa('#consume-snippet-tabs button').forEach(b => b.addEventListener('click', () => {
    qsa('#consume-snippet-tabs button').forEach(x => x.classList.toggle('active', x === b));
    renderConsumeSnippet(b.dataset.tab);
  }));
  $('btn-copy-odata-url').addEventListener('click', () => copyText(S.odataUrl || REAL_ODATA_URL, 'OData URL copied.'));
  $('btn-back-to-oauth').addEventListener('click', () => openScreen('oauth'));
  $('btn-approve-odata').addEventListener('click', approveOdata);

  // export
  $('btn-download-py').addEventListener('click', downloadPythonScript);
  $('btn-copy-curl').addEventListener('click', () => copyText(buildCurlSnippet(), 'cURL snippet copied.'));
  $('btn-download-conn-json').addEventListener('click', downloadConnJson);
  $('btn-copy-pivot').addEventListener('click', () => copyText(buildPowerQuerySnippet(), 'Power Query snippet copied.'));

  // header
  $('btn-restart-header').addEventListener('click', () => location.reload());

  // modal
  $('zeddy-modal-close').addEventListener('click', closeModal);
  $('zeddy-modal-overlay').addEventListener('click', (e) => { if (e.target.id === 'zeddy-modal-overlay') closeModal(); });

  // lightbox (event delegation — covers dynamically inserted chat images too)
  document.addEventListener('click', (e) => {
    if (e.target.matches('[data-lightbox]')) openLightbox(e.target.src);
    else if (e.target.id === 'guide-lightbox') closeLightbox();
  });

  setTimeout(() => zeddySay("Hi! I'm ZEDDY, your BAIP expert. I'll take you from a Datasphere replication flow all the way to a live OData URL, ready for Microsoft Fabric. Want me to guide you through building a new view, or would you rather browse what's already there?"), 500);
  setTimeout(() => zeddyChoices([
    { label: 'Guide me from a Replication Flow', cls: 'primary', onClick: () => startTask('guided') },
    { label: 'Browse my existing views', cls: 'primary', onClick: () => startTask('browse') }
  ]), 550);
});
