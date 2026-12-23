---
id: steam
part: studio
version: 1
aliases: steam, access denied, blocked, 403, 429, rate limit, slow down
help: steam.*
related: browse, downloads
---
# How the Studio talks to Steam

Steam's site can block a whole connection for a while when it gets too many page reads in a short time. It answers "Access Denied", and the Workshop pages in your browser fail too. Steam's own data service (the Web API) is not affected.

## What the Studio does so this never happens

- One Workshop page at a time, at least 0.7 seconds apart, and at most 20 pages a minute.
- Answers are kept on disk, so the same page is not asked for twice.
- When Steam says to slow down, the Studio waits as long as Steam asks.
- When Steam blocks, the Studio stops asking for 1 minute, then 2, 4, and so on up to 30 minutes.
- The app and the MCP server share one pace, so together they never go over it.

## What you see when it waits

A message that says the Studio is pacing its Steam requests, Steam is limiting requests, or Steam is not answering this PC, with the time to wait. Nothing to do: wait. The parts that use the Web API keep working meanwhile.

## For AI tools and scripts

Never read many Workshop pages in parallel. Prefer the Web API, and when a call says to wait, wait.
