// Quota Scout - free-tier & hackathon deal scanner agent
// Runs on a Fly.io Sprite. No dependencies, Node >= 18.
const http = require('http');
const fs = require('fs');

const PORT = process.env.PORT || 8080;
const CF_ACCOUNT = process.env.CF_ACCOUNT_ID || '';
const CF_TOKEN = process.env.CF_API_TOKEN || '';
const CACHE = 'cache.json';

const hn = q => ({ name: 'Hacker News', url: `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(q)}&tags=story&hitsPerPage=20`,
  parse: j => (j.hits || []).map(h => ({ title: h.title, url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`, date: h.created_at })) });
const SOURCES = [
  hn('hackathon'), hn('free credits'), hn('free tier'), hn('API credits'),
  { name: 'V2EX', url: 'https://www.v2ex.com/api/topics/hot.json',
    parse: j => (Array.isArray(j) ? j : []).map(t => ({ title: t.title, url: t.url, date: new Date(t.created * 1000).toISOString() })) },
  { name: 'DEV', url: 'https://dev.to/api/articles?tag=hackathon&per_page=20',
    parse: j => (Array.isArray(j) ? j : []).map(a => ({ title: a.title, url: a.url, date: a.published_at })) },
];

const GOOD = /free|credit|hackathon|trial|grant|免费|额度|黑客松|试用|赠送|羊毛/i;
const BAD = /刷单|博彩|赌|资金盘|传销|垫资|押金|casino|gambling/i;

async function fetchSource(s) {
  try {
    const r = await fetch(s.url, { headers: { 'User-Agent': 'quota-scout/1.0' }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) return [];
    return s.parse(await r.json()).map(x => ({ ...x, source: s.name }));
  } catch { return []; }
}

async function summarize(items) {
  if (!CF_ACCOUNT || !CF_TOKEN) return null;
  const prompt = `You are Quota Scout, an agent that finds genuinely free developer resources. From these posts, pick up to 5 that look like real free credits, free tiers, or hackathons a solo developer can join at zero cost. Exclude scams, gambling, paid-only offers. For each: title, why it is worth it, cost, deadline if stated, link. Be brief. If none qualify, say so.\n\n` +
    items.map((x, i) => `${i + 1}. [${x.source}] ${x.title} ${x.url}`).join('\n');
  try {
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT}/ai/run/@cf/meta/llama-3.3-70b-instruct-fp8-fast`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${CF_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: prompt }] }),
      signal: AbortSignal.timeout(60000),
    });
    const j = await r.json();
    return j?.result?.response || null;
  } catch { return null; }
}

// Sprites connector: GitHub via Fly gateway (no token inside the sprite)
const GH = process.env.GH_GATEWAY || 'http://sprite.internal/v1/gateway/github/Mji58EKBJhAwJGna_1nuGA';
async function githubUser() {
  try {
    const r = await fetch(`${GH}/user`, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) return null;
    const u = await r.json();
    return u.login || null;
  } catch { return null; }
}

async function scan() {
  const all = (await Promise.all(SOURCES.map(fetchSource))).flat();
  const items = all.filter(x => x.title && GOOD.test(x.title) && !BAD.test(x.title)).slice(0, 40);
  const brief = await summarize(items);
  const data = { scannedAt: new Date().toISOString(), total: all.length, items, brief, github: await githubUser() };
  fs.writeFileSync(CACHE, JSON.stringify(data));
  return data;
}

function page(d) {
  const rows = d.items.map(x => `<li><b>[${x.source}]</b> <a href="${x.url}">${x.title}</a></li>`).join('');
  return `<!doctype html><meta charset="utf-8"><title>Quota Scout</title>
<body style="font-family:system-ui;max-width:760px;margin:40px auto;padding:0 16px">
<h1>🕵️ Quota Scout 免费额度巡查员</h1>
<p>Last scan: ${d.scannedAt} · scanned ${d.total} posts · ${d.items.length} candidates${d.github ? ` · GitHub connector: @${d.github}` : ''}</p>
${d.brief ? `<h2>Agent brief</h2><pre style="white-space:pre-wrap;background:#f6f6f6;padding:16px;border-radius:8px">${d.brief}</pre>` : '<p><i>AI brief unavailable (set CF_ACCOUNT_ID / CF_API_TOKEN).</i></p>'}
<h2>Candidates</h2><ul>${rows || '<li>none</li>'}</ul>
<p><a href="/scan">Run a fresh scan</a> · <a href="/api">JSON API</a></p></body>`;
}

http.createServer(async (req, res) => {
  try {
    let d;
    if (req.url === '/scan' || !fs.existsSync(CACHE)) d = await scan();
    else d = JSON.parse(fs.readFileSync(CACHE, 'utf8'));
    if (req.url === '/api') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(d)); }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(page(d));
  } catch (e) { res.writeHead(500); res.end(String(e)); }
}).listen(PORT, () => console.log('quota-scout on', PORT));
