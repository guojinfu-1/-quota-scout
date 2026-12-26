# Quota Scout 免费额度巡查员

A personal agent that lives on a Fly.io Sprite and hunts for genuinely free
developer resources: free API credits, free tiers, and hackathons a solo
developer can join at zero cost.

Built for Fly.io Hack-mas (Dec 26, 2026 – Jan 1, 2027).

## What it does

1. Scans Hacker News, V2EX and DEV.to for hackathon / free-credit posts.
2. Filters out scams (gambling, pyramid schemes, deposit schemes).
3. Asks an LLM (Cloudflare Workers AI free tier) to pick the 5 most
   worthwhile finds and write a brief: what it is, cost, deadline, link.
4. Serves the brief as a web page + JSON API from the Sprite.
5. Uses the Sprites **GitHub connector** (gateway proxy, no token inside
   the sprite) to identify the owner.

## Run

```bash
export CF_ACCOUNT_ID=<cloudflare account id>
export CF_API_TOKEN=<workers ai token>
node server.js   # http://localhost:8080
```

No dependencies. Node >= 18.

## Why

Free credits and hackathons are scattered across forums and expire fast.
Quota Scout does the daily patrol so a solo developer with a tiny budget
never misses one — and never wastes time on scams.
