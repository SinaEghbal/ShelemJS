# ShelemJS

**Shelem: a four-player, two-team trick-taking game in JavaScript**

## 1. Overview
- Single game engine run on the server
- React client

## 2. Scope
- Solo mode: one human with three bots
- Online mode: 2–4 humans join a room, and bots fill empty seats
- Device-held session secret for reconnect
- Full game loop: deal, bidding, floor pick-up and discard, 12 tricks, scoring
- Reconnect, turn timers, and bot takeover for absent players
- Web, iOS and Android clients

## 3. Stack
- JavaScript, React Native
- Server behind a TLS-terminating proxy

## 4. Game Rules
- **Teams:** Four players, with fixed partnerships between seats 0 and 2 vs. seats 1 and 3.
- **Deal:** The dealer is chosen randomly and advances after each round. Starting from the player to the left of the dealer, each player receives 3 cards, 4 times. The last 4 cards are placed face down on the floor.
- **Points:** 5 → 5, 10 → 10, A → 10, and an additional 5 for each trick. The put-down counts as a 13th trick for the ruler's team, so a round totals 165.
- **Bidding:** Starting from the player to the left of the dealer, players bid in multiples of 5. The first bidder must bid at least 95. After that, players can bid higher or pass. A bid of 165 (Shelem) ends the bidding immediately. The highest bidder is the ruler.
- **Floor:** The ruler takes the 4 floor cards (16 in hand) and puts down any 4 cards as their first score.
- **Play:** The ruler leads. The suit of the first card led is trump for the round. Players must follow suit if able, and there is no obligation to trump. The highest trump wins; if there are no trump cards, the highest card of the led suit wins. The winner leads next.

## 5. Scoring
- Score = bid = 165: ruler team += 265, opponent team −= 165
- Score < bid = 165: ruler team −= 265, opponent team += points in round
- Bid < score = 165: ruler team += 165, opponent team −= 165
- Bid ≤ score < 165: ruler team += bid, opponent team += points in round
- 85 ≤ score < bid: ruler team −= bid, opponent team += points in round
- Score < 85: ruler team −= (2 × bid), opponent team += points in round

## 6. Game End
- The first team to reach +1000 wins.
- If both teams go above 1000, the team with the higher score wins.
- If both teams have the same score, one more round is played.

## 7. Functional Requirements
- **Lobby:** Enter a display name, then create or join an existing room by code. Room codes are 6 randomly generated characters.
- **Seating:** The host can fill empty seats with bots and start. Seats are assigned in join order, and the host can change partnerships.
- **Visibility:** At any time, each player can only see their own hand. Bids are visible to everyone.
- **Discard:** Requires 4 unique cards.
- **Play:** Only legal cards are selectable. Trick completion pauses are configurable.
- **Round summary:** Shows winning bids and teams, points, and total scores in all previous rounds.
- **Timers:** Each decision has a time limit. On expiry, a bot makes a safe move. After 3 consecutive timeouts by a seat, it is replaced by a bot.
- **Reconnect:** Each player receives a random session token on join (stored in SecureStorage or localStorage). On reconnect, the client receives the full current view and the pending request, if there is one.
- **Solo mode:** Runs on-device with the same engine and the on-device bot.

## 8. Bots
- Bots receive the current view from their own perspective after each state change.
- Three bot types: a random bot, a heuristic bot, and a neural bot.

## 9. Testing
- **Unit tests:** Deck integrity, shuffling fairness, scores, trick resolution, bidding, legal-move generation.
- **Invariants:** Total points per round, and total cards in the deck.
- **Simulation:** Hundreds of random games, asserting no exceptions.
- **Protocol:** Fake WebSocket clients sending garbage, stale, out-of-turn and duplicate messages, and dropping and reconnecting mid-phase.

## 10. Build
- **Installing dependencies:** npm install
- **Test*:** npm test/npx vitest deck.test.js