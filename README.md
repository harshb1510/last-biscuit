# Last Biscuit 🍪

A quick biscuit-shedding game for a tea break. Everyone plays from their own phone's browser, with nothing to install.

**Play it: https://last-biscuit.onrender.com**

It works for 2–6 people at one table, or as a tournament for up to 64.

## How to play

Get rid of your biscuits first. On your turn, play one that matches the **flavour** or **number** on the pile, or take one from the jar.

| Biscuit | What it does |
|---|---|
| ☕ Skip | The next player misses a turn |
| 🥄 Stir | Reverses the order of play (with two players, you go again) |
| +2 Crumbs | The next player takes 2 and misses a turn |
| ★ Any | Goes on anything, and you choose the next flavour |
| ⚡ Duel | Pick a rival. When the screen turns green, the slower tap takes 2 |

Down to one biscuit? Tap **Last biscuit!** quickly, or someone can catch you and you take 2.

- **Quick game:** one person creates a room, up to five others join with the 4-letter code, and the host starts.
- **Tournament (4–64 players):** everyone is split into tables. Each table's winner goes through, until one final table decides the champion.
- **Big screen:** open `/screen/CODE` on a TV to show the live tables and the champion.

**Trying it alone?** Create a room and tap **Add a bot**. One is enough for a game, and three or more also unlock a tournament.

## How it works

```mermaid
flowchart LR
  P[Phones<br/>React] <-->|Socket.IO| H[Socket handlers<br/>check every request]
  S[Big screen<br/>React] <-->|Socket.IO| H
  H --> R[Rooms<br/>players, host, reconnecting]
  H --> T[Tables and tournaments<br/>timers, randomness]
  T --> E[Game engine<br/>pure functions]
```

| Folder | What's in it |
|---|---|
| `shared/events.ts` | Every message between phone and server, typed once for both sides |
| `server/src/engine` | The rules: table, reaction duel, tournament. No clock, network or randomness of their own |
| `server/src/tables` | Runs the rules in real time: turn limits, duels, rounds |
| `server/src/rooms`, `server/src/socket` | Who is in which room, and the network layer |
| `client/src` | The phone and big-screen views |

## Choices, and why

- **A familiar kind of game with a twist.** Matching games need almost no explaining, which matters in a 10-minute break. The duel adds a moment when two people race head to head.
- **The server decides everything.** Phones only send requests such as "play this biscuit". Each player is sent their own biscuits and only a count of everyone else's, so looking at the network traffic reveals nothing.
- **Fair duels on uneven connections.** The server times each tap on its own clock, then subtracts that player's measured network delay, up to 150 ms. **The trade-off:** someone faking a slow connection could gain up to 150 ms, while anyone with a real delay above that is still at a disadvantage. For an office game I think that's a good balance.
- **Phones lock and Wi-Fi drops.** A refresh or a dropped connection gives you back the same seat and biscuits. While you're away your turns are short, and after 60 seconds you forfeit that game but stay in the room. If the host disappears, someone else takes over.
- **Bots play by the same rules.** A bot gets the same view as a person in its seat and makes its moves through the same code, so it can't peek. It hesitates, and sometimes forgets to call its last biscuit.
- **Nobody waits long.** Turns last 20 seconds at most and games 8 minutes. If time runs out, the fewest biscuits wins.
- **One small service.** A single Node process serves both the page and the sockets: one URL and one deploy. The server runs TypeScript directly, with no build step.
- **No accounts or database.** For a break-time game, joining quickly matters more than keeping history.

## Scaling

Today everything runs in one process, with rooms in memory. I ran a full 64-player bot tournament on my laptop without a refused move, but I haven't load-tested many rooms at once.

To go further:

1. **Run several servers and keep each room on one of them.** Rooms never interact, so they split cleanly. A small lookup from room code to server is enough, with sticky sessions so a phone stays on the right one.
2. **Save rooms to Redis,** so a deploy or crash doesn't end the game. Rooms and games are already plain data. The timers would have to be restarted from saved deadlines.
3. **Add the Socket.IO Redis adapter** if one room ever has to span several servers.

## Trade-offs, and what I'd do with more time

- Rooms live in memory, so **a restart or deploy ends any games in progress**.
- Next I'd save results for an office leaderboard and let players change their name or avatar after joining.
- I'd also run a proper load test and add basic monitoring.

## Run it locally

You need Node 24 or newer.

```bash
npm install
npm run dev        # http://localhost:5173, also on your Wi-Fi address for phones
npm test           # rules, timers, and real sockets against a real server
npm run typecheck
```

To run it as in production: `npm run build && npm start`, then open http://localhost:3001.
