// Records the n8n review video in one uncut take. Env: BASE, LOGIN (json), CHROME, FFMPEG, MODEL, OUT, HEADED=1, FROM (first scene), OLLAMA_CRED (credential id)
const { chromium } = require(process.env.PW || 'playwright-core');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const E = process.env, B = E.BASE || 'http://127.0.0.1:5678', OUT = E.OUT || 'out', MODEL = E.MODEL || 'qwen3:8b';
const login = JSON.parse(fs.readFileSync(E.LOGIN || 'login.json', 'utf8'));
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const T = 'n8n-nodes-magic-heidi.magicHeidi', W = 1440, H = 900;
const today = new Date().toISOString().slice(0, 10);
const rl = (v) => ({ __rl: true, mode: 'id', value: v });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ headless: !E.HEADED, ...(E.CHROME ? { executablePath: E.CHROME } : { channel: 'chrome' }), args: ['--no-proxy-server', `--window-size=${W},${H + 90}`, ...(E.CHROME ? ['--no-sandbox'] : [])] });
  const ctx = await b.newContext({ viewport: { width: W, height: H } });
  await ctx.addInitScript(() => {
    const add = () => {
      if (document.getElementById('demo-cap')) return;
      const c = document.createElement('div'); c.id = 'demo-cap';
      c.style.cssText = 'position:fixed;left:44px;bottom:44px;z-index:2147483646;background:#16181dee;color:#fff;font:500 19px/1.35 system-ui,sans-serif;padding:11px 20px;border-radius:10px;max-width:400px;text-align:left;pointer-events:none;display:none';
      const m = document.createElement('div'); m.id = 'demo-cur';
      m.style.cssText = 'position:fixed;left:-40px;top:-40px;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:#ff4d6d88;border:2px solid #ff4d6d;z-index:2147483647;pointer-events:none;transition:left .25s,top .25s';
      document.body.append(c, m);
      const t = sessionStorage.getItem('demo-cap'); if (t) { c.textContent = t; c.style.display = 'block'; }
      addEventListener('mousemove', (e) => { m.style.left = e.clientX + 'px'; m.style.top = e.clientY + 'px'; }, true);
    };
    if (document.body) add(); else addEventListener('DOMContentLoaded', add);
  });
  const p = await ctx.newPage();
  let r = await p.request.post(B + '/rest/login', { data: { emailOrLdapLoginId: login.email, password: login.password } });
  if (!r.ok()) throw Error('login ' + r.status());
  const t0 = Date.now(), at = () => ((Date.now() - t0) / 1000).toFixed(1);
  const log = (m) => console.log(at() + 's ' + m);
  const id = (x) => p.locator(`[data-test-id="${x}"]:visible`);
  const cap = async (t, top) => { log('CAPTION ' + t); await p.evaluate(([t, top]) => { sessionStorage.setItem('demo-cap', t); const c = document.getElementById('demo-cap'); c.textContent = t; c.style.display = t ? 'block' : 'none'; c.style.bottom = top ? 'auto' : '44px'; c.style.top = top ? '100px' : 'auto'; }, [t, top]); };
  const click = async (l, o = {}) => { l = l.first(); await l.waitFor({ state: 'visible', timeout: 15000 }); await l.hover({ timeout: 10000 }).catch(() => {}); await sleep(350); await l.click({ timeout: 10000, ...o }); await sleep(500); };
  const type = async (t) => { await p.keyboard.type(t, { delay: 35 }); await sleep(250); };
  const node = (n) => p.locator(`[data-test-id="canvas-node"][data-node-name="${n}"]`);
  const open = async (n) => { await node(n).first().hover(); await sleep(300); await node(n).first().dblclick(); await id('ndv').first().waitFor({ timeout: 10000 }); await sleep(1300); };
  const show = (k) => p.evaluate((k) => { // scrolls the output panel to a field
    const e = [...document.querySelectorAll('[data-test-id="output-panel"] *')].find((x) => !x.children.length && x.textContent.trim() === k);
    if (e) e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
    return !!e;
  }, k).then((ok) => log((ok ? 'shows ' : 'NOT FOUND ') + k));
  const close = async () => { await click(id('ndv-close-button')); await sleep(400); };
  const paste = (wf) => p.evaluate((t) => { const d = new DataTransfer(); d.setData('text/plain', t); d.setData('text', t); document.activeElement?.blur?.(); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, JSON.stringify(wf));
  const bid = () => p.evaluate(() => localStorage.getItem('n8n-browserId'));
  const lastRun = async (since, ms) => { // waits for the newest execution to end, throws on failure
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const x = await p.request.get(B + '/rest/executions?limit=1', { headers: { 'browser-id': await bid() } });
      const e = (await x.json()).data?.results?.[0];
      if (e && new Date(e.createdAt ?? e.startedAt).getTime() >= since - 1500 && !['running', 'new', 'waiting'].includes(e.status)) { log('execution ' + e.status); if (e.status !== 'success') throw Error('execution ' + e.id + ' ' + e.status); return e; }
      await sleep(400);
    }
    throw Error('execution timeout');
  };
  const fresh = async () => { await p.goto(B + '/workflow/new'); await id('canvas-add-button').first().waitFor({ timeout: 20000 }); await sleep(900); };

  // before the take: switch off n8n's one-time hint about pasted workflows
  await fresh(); await paste({ nodes: [{ id: 'x', name: 'x', type: 'n8n-nodes-base.noOp', typeVersion: 1, position: [0, 0], parameters: {} }], connections: {} }); await sleep(1500);
  const hint = p.getByRole('dialog').filter({ hasText: 'Pasting this from an AI tool' });
  if (await hint.count()) { await hint.getByText("Don't show again").click(); await hint.getByRole('button', { name: 'Skip' }).click(); await sleep(800); log('hint off'); }

  // the first install waits for n8n's own list of verified nodes: load it before the take
  await p.request.get(B + '/rest/community-node-types', { headers: { 'browser-id': await bid() }, timeout: 180000 }).then((x) => log('node list ' + x.status()), (e) => log('node list ' + String(e).slice(0, 100)));

  // recorder: Chrome's own screencast, one uninterrupted take
  await p.goto(B + '/settings/community-nodes'); await sleep(3500);
  const cdp = await ctx.newCDPSession(p); const frames = [];
  cdp.on('Page.screencastFrame', (f) => { const n = `f${String(frames.length).padStart(6, '0')}.jpg`; fs.writeFileSync(path.join(OUT, n), Buffer.from(f.data, 'base64')); frames.push([n, f.metadata.timestamp]); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: W * 2, maxHeight: H * 2, everyNthFrame: 1 });
  let err;
  try {
    const from = +(E.FROM || 1);
    if (from <= 3) {
    // 1 install from npm
    await cap('Magic Heidi for n8n: Swiss QR invoices, quotes, payments and expenses'); await sleep(3000);
    await cap('1. Install the package from npm');
    await click(p.getByRole('button', { name: /install/i }));
    const d = p.getByRole('dialog', { name: 'Install community nodes' });
    await click(d.locator('[data-test-id="package-name-input"]')); await type('n8n-nodes-magic-heidi');
    await click(d.locator('[data-test-id="user-agreement-checkbox"]')); await click(d.locator('[data-test-id="install-community-package-button"]'));
    await d.waitFor({ state: 'hidden', timeout: 200000 });
    await cap('Version 0.1.0 is installed, with an action node and a trigger node'); await sleep(3500);

    // 2 workflow and node
    await fresh(); await cap('2. Create a workflow and add the Magic Heidi node');
    await click(id('canvas-add-button')); await type('manual'); await sleep(900); await p.keyboard.press('Enter'); await sleep(1500);
    if (await id('ndv').count()) await close();
    await click(id('node-creator-plus-button')); await type('Magic Heidi'); await sleep(1000);
    await click(p.locator('[data-test-id="node-creator-item-name"]:visible', { hasText: /^Magic Heidi$/ })); await sleep(2500);
    await click(p.getByText('Create an invoice or quote')); await id('node-credentials-slot').first().waitFor({ timeout: 10000 }); await sleep(800);

    // 3 credential: the key was entered before the take, so it is never typed on screen
    await cap('3. The credential holds the API key from the Magic Heidi app (entered before this recording)'); await sleep(1500);
    await click(id('credential-edit-button')); await sleep(2500);
    await p.getByText(/connection (tested )?successful/i).first().waitFor({ timeout: 30000 });
    await click(p.locator('[data-test-id="credentials-config-container-test-success"]').getByRole('button', { name: 'Retry' })); await sleep(1500); await p.getByText(/connection (tested )?successful/i).first().waitFor({ timeout: 30000 });
    await cap('The credential test succeeds'); await sleep(3500);
    await click(id('dialog-close-button').or(p.getByRole('dialog').getByRole('button', { name: /close/i }))); await sleep(1000);
    }
    const cr = (await (await p.request.get(B + '/rest/credentials', { headers: { 'browser-id': await bid() } })).json()).data.find((c) => c.type === 'magicHeidiApi');
    const cred = { magicHeidiApi: { id: cr.id, name: cr.name } };

    // 4 actions
    if (from <= 4) {
    await cap('4. Create an invoice, with the client given by name');
    await click(id('parameter-input-clientMode')); await click(p.locator('[role=option]:visible, .el-select-dropdown__item:visible', { hasText: 'By Name and Address' }).or(p.getByText('By Name and Address', { exact: true })));
    await click(id('parameter-input-clientName').locator('input')); await type('Beispiel AG');
    await click(id('parameter-input-name').locator('input,textarea')); await type('Consulting');
    await click(id('parameter-input-units').locator('input'), { clickCount: 3 }); await type('2');
    await click(id('parameter-input-price').locator('input'), { clickCount: 3 }); await type('150');
    let s = Date.now(); await click(id('node-execute-button')); await lastRun(s, 30000);
    await cap('The invoice is created. Its number and totals come back from Magic Heidi'); await sleep(2500); await show('number'); await sleep(2500); await show('totals'); await sleep(3500); await close();

    }
    if (from <= 5) {
    await fresh(); await cap('More actions in one run: client, invoice, PDF, payment, expense, list and a free QR invoice');
    const N = (name, params, i) => ({ id: 'd' + i, name, type: T, typeVersion: 1, position: [220 * (i + 1), 0], parameters: params, credentials: cred });
    const steps = [
      N('Create or update client', { resource: 'client', operation: 'upsert', name: 'Beispiel AG', additionalFields: { street: 'Bahnhofstrasse', buildingNumber: '12', zip: '8001', city: 'Zürich' } }, 0),
      N('Create invoice', { resource: 'invoice', operation: 'create', type: 'normal', clientMode: 'existing', clientId: rl('={{ $json.id }}'), itemsMode: 'fields', items: { item: [{ name: 'Workshop', units: 1, price: 900, vatRate: 8.1, discount: 0 }] }, additionalFields: {} }, 1),
      N('Download PDF', { resource: 'invoice', operation: 'getPdf', invoiceId: rl('={{ $json.id }}'), binaryPropertyName: 'data', options: {} }, 2),
      N('Record payment', { resource: 'invoice', operation: 'recordPayment', invoiceId: rl("={{ $('Create invoice').item.json.id }}"), amount: 100, methodName: 'TWINT', additionalFields: {} }, 3),
      N('Create expense', { resource: 'expense', operation: 'create', description: 'Train ticket', amount: 48.6, additionalFields: { vatRate: 8.1, date: today + 'T00:00:00' } }, 4),
      N('List invoices', { resource: 'invoice', operation: 'getAll', returnAll: false, limit: 5, filters: {} }, 5),
      N('Free QR invoice', { resource: 'qrInvoice', operation: 'create', invoiceNumber: '2026-014', creditorName: 'Muster GmbH', creditorIban: 'CH93 0076 2011 6238 5295 7', creditorStreet: 'Bahnhofstrasse 1', creditorPostalCode: '8001', creditorCity: 'Zürich', qrItems: { item: [{ description: 'Consulting', quantity: 2, unit_price: 150, vat_rate: 8.1 }] }, output: 'file', binaryPropertyName: 'data', debtor: { name: 'Beispiel AG', street: 'Bahnhofstrasse 12', postal_code: '8001', city: 'Zürich', country: 'CH' }, additionalFields: { language: 'en' } }, 6),
    ];
    steps.at(-1).executeOnce = true; delete steps.at(-1).credentials;
    const start = { id: 'd-s', name: 'Start', type: 'n8n-nodes-base.manualTrigger', typeVersion: 1, position: [0, 0], parameters: {} };
    const all = [start, ...steps], con = {}; all.slice(0, -1).forEach((n, i) => { con[n.name] = { main: [[{ node: all[i + 1].name, type: 'main', index: 0 }]] }; });
    await paste({ nodes: all, connections: con }); await sleep(1500); await click(id('zoom-to-fit')); await sleep(1500);
    s = Date.now(); await click(id('execute-workflow-button')); await lastRun(s, 60000); await sleep(2500);
    await cap('The invoice PDF, as a file for the next node'); await open('Download PDF'); await sleep(1500);
    const view = p.getByRole('button', { name: /^view$/i }); if (await view.count()) { await click(view); await sleep(4500); const cb = p.getByText(/back to list/i); if (await cb.count()) await click(cb); }
    await close(); await cap('A recorded payment'); await open('Record payment'); await sleep(1500); await show('payments'); await sleep(3000); await close();
    await cap('The free QR invoice works without an account or credential'); await open('Free QR invoice'); await sleep(3500); await close();
    }

    // trigger
    if (from <= 6) {
    await cap('The trigger starts a workflow when an invoice is paid or something is created');
    await fresh(); await paste({ nodes: [{ id: 'd-t', name: 'Magic Heidi Trigger', type: T + 'Trigger', typeVersion: 1, position: [0, 0], parameters: { event: 'invoiceCreated', pollTimes: { item: [{ mode: 'everyMinute' }] } }, credentials: cred }], connections: {} });
    await sleep(1200); await open('Magic Heidi Trigger'); await click(id('parameter-input-event')); await sleep(2000); await p.keyboard.press('Escape'); await sleep(500);
    if (!(await id('ndv').count())) await open('Magic Heidi Trigger');
    await click(p.getByRole('button', { name: /fetch test event/i })); await sleep(5500); await close();

    }
    // 5 AI agent
    await fresh(); await cap('5. The same node as a tool for an AI agent, here with a local model', true);
    const ai = (k, d, t = 'string') => `={{ $fromAI('${k}', \`${d}\`, '${t}') }}`;
    await paste({ nodes: [
      { id: 'a1', name: 'Chat', type: '@n8n/n8n-nodes-langchain.chatTrigger', typeVersion: 1.1, position: [0, 0], parameters: { options: {} }, webhookId: 'demo-chat' },
      { id: 'a2', name: 'AI Agent', type: '@n8n/n8n-nodes-langchain.agent', typeVersion: 2, position: [260, 0], parameters: { options: { systemMessage: 'You create invoices with the Magic Heidi tool. Call the tool once, then confirm in one short sentence. /no_think' } } },
      { id: 'a3', name: 'Local model', type: '@n8n/n8n-nodes-langchain.lmChatOllama', typeVersion: 1, position: [200, 240], parameters: { model: MODEL, options: { temperature: 0 } }, credentials: { ollamaApi: { id: E.OLLAMA_CRED, name: 'Ollama' } } },
      { id: 'a4', name: 'Magic Heidi', type: T + 'Tool', typeVersion: 1, position: [420, 240], parameters: { resource: 'invoice', operation: 'create', type: 'normal', clientMode: 'details', clientName: ai('Client_Name', 'Name of the client'), clientFields: {}, itemsMode: 'fields', items: { item: [{ name: ai('Description', 'What is invoiced'), units: ai('Quantity', 'Quantity', 'number'), price: ai('Unit_Price', 'Price per unit in CHF', 'number'), vatRate: 8.1, discount: 0 }] }, additionalFields: {} }, credentials: cred },
    ], connections: { Chat: { main: [[{ node: 'AI Agent', type: 'main', index: 0 }]] }, 'Local model': { ai_languageModel: [[{ node: 'AI Agent', type: 'ai_languageModel', index: 0 }]] }, 'Magic Heidi': { ai_tool: [[{ node: 'AI Agent', type: 'ai_tool', index: 0 }]] } } });
    await sleep(1500); await click(id('zoom-to-fit')); await sleep(1500);
    await click(p.getByRole('button', { name: /open chat/i }).last()); await sleep(1200);
    await click(p.locator('textarea:visible').last()); await type('Invoice Beispiel AG for 3 hours of consulting at 140 francs');
    s = Date.now(); await p.keyboard.press('Enter'); await lastRun(s, 90000); await sleep(4000);
    await cap('The agent called Magic Heidi and the invoice exists'); await open('Magic Heidi'); await sleep(5000); await close();
    await cap('Thank you for reviewing n8n-nodes-magic-heidi', true); await sleep(3000);
  } catch (e) { err = e; log('FAILED ' + String(e).slice(0, 1600)); await p.screenshot({ path: OUT + '/failed.png' }); await p.evaluate(() => [...document.querySelectorAll('[data-test-id],button')].filter((e) => e.offsetParent).map((e) => (e.dataset.testId || e.tagName) + '|' + (e.getAttribute('aria-label') || '') + '|' + e.innerText.slice(0, 25).replace(/\n/g, ' ')).join('\n')).then((x) => fs.writeFileSync(OUT + '/ids.txt', x)).catch(() => {}); }
  await cdp.send('Page.stopScreencast').catch(() => {}); await sleep(500);
  const end = Date.now() / 1000; log('take ends, frames ' + frames.length);
  await b.close();
  const list = frames.map(([n, t], i) => `file '${n}'\nduration ${Math.max(0.01, (frames[i + 1]?.[1] ?? Math.min(end, t + 3)) - t).toFixed(3)}`).join('\n') + `\nfile '${frames.at(-1)[0]}'\n`;
  fs.writeFileSync(path.join(OUT, 'list.txt'), list);
  execFileSync(E.FFMPEG || 'ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-i', 'list.txt', '-vf', 'fps=20,scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', 'demo.mp4'], { cwd: OUT });
  console.log('VIDEO', path.join(OUT, 'demo.mp4'), fs.statSync(path.join(OUT, 'demo.mp4')).size);
  if (err) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
