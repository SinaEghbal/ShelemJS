import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { Suit, CardValue, Card } from "../src/deck/card.js";
import { Deck } from "../src/deck/deck.js";
import { PASS, MAX_CLAIM, UNKNOWN } from "../src/game/constants.js";
import { Game, Phase, WINNING_SCORE, LOSING_SCORE } from "../src/game/game.js";
import { Player, State } from "../src/game/player.js";
import { RandomAgent } from "../src/agents/random_agent.js";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function randomPlayers() {
    return [0, 1, 2, 3].map(i => new RandomAgent(i));
}
function newGame() {
    return new Game(randomPlayers());
}
function startedGame() {
    const g = newGame();
    g.startRound();
    return g;
}
async function floorPhaseGame() {
    const g = await startedGame();
    await g.doClaim();
    g.turn  = g.ruler;
    g.phase = Phase.FLOOR;
    await g.rulerTakeFloor();
    return g;
}
async function trickPhaseGame() {
    const g = await floorPhaseGame();
    await g.rulerPutDownFour();
    g.floor = [null, null, null, null];
    return g;
}
/** 12 identical cards for hand padding */
function dummyHand(n = 12) {
    return Array.from({ length: n }, () => new Card(Suit.CLUBS, CardValue.TWO));
}

// ---------------------------------------------------------------------------
// Deck
// ---------------------------------------------------------------------------

describe("Deck", () => {
    it("constructs 52 unique cards", () => {
        assert.equal(new Deck().length, 52);
    });
    it("length getter reflects draws", () => {
        const d = new Deck();
        d.drawTop(5);
        assert.equal(d.length, 47);
    });
    it("drawTop removes from the top", () => {
        const d = new Deck();
        assert.equal(d.drawTop(3).length, 3);
        assert.equal(d.length, 49);
    });
    it("drawTop throws for n > available", () => {
        assert.throws(() => new Deck().drawTop(53));
    });
    it("drawTop throws for non-positive n", () => {
        assert.throws(() => new Deck().drawTop(0));
    });
    it("returnCards restores length", () => {
        const d = new Deck();
        d.returnCards(d.drawTop(4));
        assert.equal(d.length, 52);
    });
    it("shuffleInPlace keeps 52 cards", () => {
        const d = new Deck();
        d.shuffleInPlace();
        assert.equal(d.length, 52);
    });
    it("lightShuffle keeps 52 cards", () => {
        const d = new Deck();
        d.lightShuffle(3);
        assert.equal(d.length, 52);
    });
    it("constructor rejects 51-card array", () => {
        assert.throws(() => new Deck(new Deck().drawTop(51)));
    });
    it("constructor rejects duplicate card", () => {
        const cards = new Deck().drawTop(52);
        cards[1] = cards[0];
        assert.throws(() => new Deck(cards));
    });
});

// ---------------------------------------------------------------------------
// Game.getHandPoints
// ---------------------------------------------------------------------------

describe("Game.getHandPoints", () => {
    it("4 plain cards → 5 (trick bonus only)", () => {
        const c = [Suit.HEARTS, Suit.SPADES, Suit.DIAMONDS, Suit.CLUBS]
            .map(s => new Card(s, CardValue.TWO));
        assert.equal(Game.getHandPoints(c), 5);
    });
    it("one 5 → 10 (5 base + 5)", () => {
        assert.equal(Game.getHandPoints([
            new Card(Suit.HEARTS, CardValue.FIVE),
            new Card(Suit.SPADES, CardValue.TWO),
            new Card(Suit.DIAMONDS, CardValue.TWO),
            new Card(Suit.CLUBS, CardValue.TWO),
        ]), 10);
    });
    it("one 10 → 15 (5 base + 10)", () => {
        assert.equal(Game.getHandPoints([
            new Card(Suit.HEARTS, CardValue.TEN),
            new Card(Suit.SPADES, CardValue.TWO),
            new Card(Suit.DIAMONDS, CardValue.TWO),
            new Card(Suit.CLUBS, CardValue.TWO),
        ]), 15);
    });
    it("one Ace → 15 (5 base + 10)", () => {
        assert.equal(Game.getHandPoints([
            new Card(Suit.HEARTS, CardValue.ACE),
            new Card(Suit.SPADES, CardValue.TWO),
            new Card(Suit.DIAMONDS, CardValue.TWO),
            new Card(Suit.CLUBS, CardValue.TWO),
        ]), 15);
    });
    it("5 + 10 + Ace in one trick → 30", () => {
        assert.equal(Game.getHandPoints([
            new Card(Suit.HEARTS, CardValue.FIVE),
            new Card(Suit.SPADES, CardValue.TEN),
            new Card(Suit.DIAMONDS, CardValue.ACE),
            new Card(Suit.CLUBS, CardValue.TWO),
        ]), 30);
    });
    it("throws for non-multiple-of-4 count", () => {
        assert.throws(() => Game.getHandPoints([new Card(Suit.HEARTS, CardValue.TWO)]));
    });
    it("12 cards (3 tricks) with one Ace → 25", () => {
        const suits = Object.values(Suit);

        let points = 0;
        const cards = Array.from({ length: 12 }, (_, i) =>
            new Card(suits[i % 4], i === 0 ? CardValue.ACE : CardValue.TWO));

        for (let i = 0; i < cards.length; i++) {
            points += Game.getHandPoints(cards.splice(0, 4));
        }
        assert.equal(points, 25);
    });
});

// ---------------------------------------------------------------------------
// Player.sortHand
// ---------------------------------------------------------------------------

describe("Player.sortHand", () => {
    it("sorts by suit.id then value ascending", () => {
        const cards = [
            new Card(Suit.CLUBS,    CardValue.ACE),
            new Card(Suit.HEARTS,   CardValue.KING),
            new Card(Suit.HEARTS,   CardValue.TWO),
            new Card(Suit.SPADES,   CardValue.FIVE),
        ];
        Player.sortHand(cards);
        assert.equal(cards[0].suit, Suit.HEARTS);
        assert.equal(cards[0].value, CardValue.TWO);
        assert.equal(cards[1].suit, Suit.HEARTS);
        assert.equal(cards[1].value, CardValue.KING);
        assert.equal(cards[2].suit, Suit.SPADES);
        assert.equal(cards[3].suit, Suit.CLUBS);
    });
});

// ---------------------------------------------------------------------------
// Player base class
// ---------------------------------------------------------------------------

describe("Player base class", () => {
    it("throws for id < 0", () => assert.throws(() => new RandomAgent(-1)));
    it("throws for id > 3", () => assert.throws(() => new RandomAgent(4)));

    it("newRound: cardsSeen all false", () => {
        const p = new RandomAgent(0);
        p.newRound(dummyHand());
        for (const row of p.cardsSeen)
            for (const v of row) assert.equal(v, false);
    });
    it("newRound: opponent rows all UNKNOWN", () => {
        const p = new RandomAgent(1);
        p.newRound(dummyHand());
        for (let pid = 0; pid < 4; pid++) {
            if (pid === 1) continue;
            for (const v of p.playerMissingSuit[pid]) assert.equal(v, UNKNOWN);
        }
    });
    it("newRound: hand sorted and stored", () => {
        const p = new RandomAgent(0);
        const hand = [
            new Card(Suit.CLUBS, CardValue.ACE),
            new Card(Suit.HEARTS, CardValue.TWO),
            ...dummyHand(10),
        ];
        p.newRound(hand);
        assert.equal(p.hand[0].suit.id <= p.hand[1].suit.id, true);
    });
    it("observeCard marks card as seen", () => {
        const p = new RandomAgent(0);
        p.newRound(dummyHand());
        p.observeCard(new Card(Suit.SPADES, CardValue.ACE));
        assert.equal(p.cardsSeen[Suit.SPADES.id][CardValue.ACE - 2], true);
    });
    it("observeMissingSuit records void", () => {
        const p = new RandomAgent(0);
        p.newRound(dummyHand());
        p.observeMissingSuit(2, Suit.CLUBS);
        assert.equal(p.playerMissingSuit[2][Suit.CLUBS.id], true);
    });
    it("getClaim throws for invalid bid", async () => {
        const p = new RandomAgent(0);
        p.newRound(dummyHand());
        p.claim = () => 97;
        assert.rejects(() => p.getClaim(95));
    });
    it("getClaim accepts PASS and sets state WAIT", async () => {
        const p = new RandomAgent(0);
        p.newRound(dummyHand());
        p.claim = () => PASS;
        assert.equal(await p.getClaim(95), PASS);
        assert.equal(p.state, State.WAIT);
    });
    it("getClaim accepts legal numeric bid", async () => {
        const p = new RandomAgent(0);
        p.newRound(dummyHand());
        p.claim = () => 100;
        assert.equal(await p.getClaim(95), 100);
    });
    it("abstract claim() throws", async () => {
        class Bare extends Player {}
        assert.rejects(() => new Bare(0).claim(95));
    });
    it("abstract discardCards() throws", async () => {
        class Bare extends Player {}
        assert.rejects(() => new Bare(0).discardCards());
    });
    it("abstract playACard() throws", async () => {
        class Bare extends Player {}
        assert.rejects(() => new Bare(0).playACard([], []));
    });
});

// ---------------------------------------------------------------------------
// Player.highestRemainingPerSuit — computed, not stored
// ---------------------------------------------------------------------------

describe("Player.highestRemainingPerSuit", () => {
    it("starts at 14 (Ace) for all suits", () => {
        const p = new RandomAgent(0);
        p.newRound(dummyHand());
        assert.deepEqual(p.highestRemainingPerSuit(), [14, 14, 14, 14]);
    });
    it("drops to King after Ace observed", () => {
        const p = new RandomAgent(0);
        p.newRound(dummyHand());
        p.observeCard(new Card(Suit.HEARTS, CardValue.ACE));
        assert.equal(p.highestRemainingPerSuit()[Suit.HEARTS.id], CardValue.KING);
    });
    it("drops to 1 when all cards of a suit are seen", () => {
        const p = new RandomAgent(0);
        p.newRound(dummyHand());
        for (let v = 2; v <= 14; v++) p.observeCard(new Card(Suit.CLUBS, v));
        assert.equal(p.highestRemainingPerSuit()[Suit.CLUBS.id], 1);
    });
    it("unaffected suits remain at 14", () => {
        const p = new RandomAgent(0);
        p.newRound(dummyHand());
        p.observeCard(new Card(Suit.HEARTS, CardValue.ACE));
        const h = p.highestRemainingPerSuit();
        assert.equal(h[Suit.SPADES.id],   14);
        assert.equal(h[Suit.DIAMONDS.id], 14);
        assert.equal(h[Suit.CLUBS.id],    14);
    });
    it("computed fresh each call — not a stale stored value", () => {
        const p = new RandomAgent(0);
        p.newRound(dummyHand());
        assert.equal(p.highestRemainingPerSuit()[Suit.HEARTS.id], 14);
        p.observeCard(new Card(Suit.HEARTS, CardValue.ACE));
        assert.equal(p.highestRemainingPerSuit()[Suit.HEARTS.id], CardValue.KING);
        p.observeCard(new Card(Suit.HEARTS, CardValue.KING));
        assert.equal(p.highestRemainingPerSuit()[Suit.HEARTS.id], CardValue.QUEEN);
    });
});

// ---------------------------------------------------------------------------
// Player.takeFloor
// ---------------------------------------------------------------------------

describe("Player.takeFloor", () => {
    it("adds 4 cards to hand and sorts", () => {
        const p = new RandomAgent(0);
        p.newRound(dummyHand());
        const floor = [
            new Card(Suit.HEARTS, CardValue.ACE),
            new Card(Suit.SPADES, CardValue.TWO),
            new Card(Suit.DIAMONDS, CardValue.KING),
            new Card(Suit.CLUBS, CardValue.THREE),
        ];
        p.takeFloor(floor);
        assert.equal(p.hand.length, 16);
        assert.equal(p.state, State.DISCARD);
    });
    it("marks floor cards as seen in cardsSeen", () => {
        const p = new RandomAgent(0);
        p.newRound(dummyHand());
        const card = new Card(Suit.HEARTS, CardValue.ACE);
        p.takeFloor([card,
            new Card(Suit.SPADES, CardValue.TWO),
            new Card(Suit.DIAMONDS, CardValue.KING),
            new Card(Suit.CLUBS, CardValue.THREE),
        ]);
        assert.equal(p.cardsSeen[Suit.HEARTS.id][CardValue.ACE - 2], true);
    });
});

// ---------------------------------------------------------------------------
// Player.getPutDownCards
// ---------------------------------------------------------------------------

describe("Player.getPutDownCards", () => {
    function rulerWith16(id) {
        const p = new RandomAgent(id);
        p.newRound(dummyHand());
        // Manually extend to 16 by giving 4 extra cards
        const extra = [
            new Card(Suit.HEARTS, CardValue.ACE),
            new Card(Suit.SPADES, CardValue.KING),
            new Card(Suit.DIAMONDS, CardValue.QUEEN),
            new Card(Suit.CLUBS, CardValue.JACK),
        ];
        p.cardsSeen = Array.from({ length: 4 }, () => Array(13).fill(false));
        p.playerMissingSuit = Array.from({ length: 4 }, (_, pid) =>
            Array(4).fill(pid === id ? false : UNKNOWN));
        p.hand = [...p.hand, ...extra];
        p.state = State.DISCARD;
        return p;
    }

    it("removes 4 cards, returns Card[]", async () => {
        const p     = rulerWith16(0);
        const cards = await p.getPutDownCards();
        assert.equal(cards.length, 4);
        assert.equal(p.hand.length, 12);
        for (const c of cards) assert.ok(c instanceof Card);
    });
    it("sets state to PLAY", async () => {
        const p = rulerWith16(0);
        await p.getPutDownCards();
        assert.equal(p.state, State.RULE);
    });
    it("throws on wrong count from discardCards()", () => {
        const p = rulerWith16(0);
        p.discardCards = () => [0, 1, 2];
        assert.rejects(() => p.getPutDownCards());
    });
    it("throws on duplicate index", () => {
        const p = rulerWith16(0);
        p.discardCards = () => [0, 0, 1, 2];
        assert.rejects(() => p.getPutDownCards());
    });
    it("throws on out-of-range index", async () => {
        const p = rulerWith16(0);
        p.discardCards = () => [0, 1, 2, 99];
        assert.rejects(() => p.getPutDownCards());
    });
});

// ---------------------------------------------------------------------------
// Player.playCard — suit-following and wasVoid
// ---------------------------------------------------------------------------

describe("Player.playCard", () => {
    function playerWith(id, hand) {
        const p = new RandomAgent(id);
        p.newRound(dummyHand());
        p.hand = hand;
        return p;
    }

    it("leading allows any card", async () => {
        const p = playerWith(0, [new Card(Suit.HEARTS, CardValue.TWO), new Card(Suit.SPADES, CardValue.ACE)]);
        const card = await p.playCard(null, [null, null, null, null]);

        assert.ok(card instanceof Card);
    });
    it("follows suit when player has it", async () => {
        const hand = [
            new Card(Suit.HEARTS, CardValue.TWO),
            new Card(Suit.HEARTS, CardValue.THREE),
            new Card(Suit.SPADES, CardValue.ACE),
        ];
        for (let t = 0; t < 30; t++) {
            const p = playerWith(0, [...hand]);
            const card= await p.playCard(Suit.HEARTS, [null, null, null, null]);
            assert.equal(card.suit, Suit.HEARTS);
        }
    });
    it("any card legal when the original suit is missing", async () => {
        const p = new RandomAgent(1);
        p.newRound(dummyHand());
        const card = await p.playCard(Suit.CLUBS, [null, null, null, null]);
        assert.ok(card instanceof Card);
        const floor = [card, new Card(Suit.CLUBS, CardValue.EIGHT), new Card(Suit.CLUBS, CardValue.SEVEN), new Card(Suit.HEARTS, CardValue.FIVE)];
        p.observeFloor(floor, 0);
        assert.equal(p.playerMissingSuit[3][Suit.CLUBS.id], true);
    });
    it("removes card from hand", async () => {
        const p = playerWith(0, [new Card(Suit.HEARTS, CardValue.TWO), new Card(Suit.SPADES, CardValue.ACE)]);
        const before = p.hand.length;
        await p.playCard(null, [null, null, null, null]);
        assert.equal(p.hand.length, before - 1);
    });
    it("throws when agent returns illegal index", async () => {
        const p = playerWith(0, [new Card(Suit.HEARTS, CardValue.TWO)]);
        p.playACard = () => 99;
        assert.rejects(() => p.playCard(null, [null, null, null, null]));
    });
});

// ---------------------------------------------------------------------------
// Game constructor
// ---------------------------------------------------------------------------

describe("Game constructor", () => {
    it("accepts 4 valid players", () => assert.doesNotThrow(() => newGame()));
    it("throws for wrong count", () => assert.throws(() => new Game([new RandomAgent(0)])));
    it("throws for null player", () => {
        assert.throws(() => new Game([new RandomAgent(0), null, new RandomAgent(2), new RandomAgent(3)]));
    });
    it("initialises phase as IDLE", () => assert.equal(newGame().phase, Phase.IDLE));
});

// ---------------------------------------------------------------------------
// startRound / deal
// ---------------------------------------------------------------------------

describe("startRound / deal", async () => {
    it("deals exactly 12 cards per player", async () => {
        const g = await startedGame();
        for (let i = 0; i < 4; i++) assert.equal(g.players[i].hand.length, 12);
    });
    it("floor has exactly 4 cards", () => {
        assert.equal(startedGame().floor.length, 4);
    });
    it("deck is empty after deal", () => {
        assert.equal(startedGame().deck.length, 0);
    });
    it("phase is CLAIM", () => {
        assert.equal(startedGame().phase, Phase.CLAIM);
    });
    it("players start NOT knowing the floor (floor cards not in cardsSeen)", async () => {
        const g = await startedGame();
        const floor = g.floor;
        // Before ruler takes floor, no player should have those cards marked seen
        for (const p of g.players) {
            for (const card of floor) {
                assert.equal(
                    p.cardsSeen[card.suit.id][card.value - 2], false,
                    `Player ${p.id} should not know floor card ${card} before rulerTakeFloor`
                );
            }
        }
    });
    it("each hand sorted by suit then value", async () => {
        const g = await startedGame();
        for (const hand of g.players.map(p => p.hand)) {
            for (let i = 1; i < hand.length; i++) {
                const prev = hand[i - 1], curr = hand[i];
                if (prev.suit.id === curr.suit.id) assert.ok(curr.value >= prev.value);
                else assert.ok(curr.suit.id > prev.suit.id);
            }
        }
    });
    it("calls newRound() on every player", () => {
        let called = 0;
        const players = randomPlayers();
        players.forEach(p => {
            const o = p.newRound.bind(p);
            p.newRound = h => {
                called++;
                o(h);
            };
        });
        new Game(players).startRound();
        assert.equal(called, 4);
    });
    it("throws if called after GAME_OVER", () => {
        const g = newGame();
        g.phase = Phase.GAME_OVER;
        assert.throws(() => g.startRound());
    });
});

// ---------------------------------------------------------------------------
// doClaim
// ---------------------------------------------------------------------------

describe("doClaim", () => {
    it("sets ruler to seat 0–3", async () => {
        const g = await startedGame();
        await g.doClaim();
        assert.ok(g.ruler >= 0 && g.ruler <= 3);
    });
    it("winningBid is a multiple of 5 >= 95", async () => {
        const g = await startedGame();
        await g.doClaim();
        assert.ok(g.winningBid >= 95);
        assert.equal(g.winningBid % 5, 0);
    });
    it("MAX_CLAIM short-circuits auction", async () => {
        const players = randomPlayers();
        players.forEach(p => { p.claim = () => MAX_CLAIM; });
        const g = new Game(players);
        g.startRound();
        await g.doClaim();
        assert.equal(g.winningBid, MAX_CLAIM);
    });
    it("single bidder at 95 becomes ruler", async () => {
        const players = randomPlayers();
        players.forEach((p, i) => { p.claim = () => i === 0 ? 95 : PASS; });
        const g = new Game(players);
        g.startRound();
        g.turn = 0;
        await g.doClaim();
        assert.equal(g.ruler, 0);
        assert.equal(g.winningBid, 95);
    });
});

// ---------------------------------------------------------------------------
// rulerTakeFloor
// ---------------------------------------------------------------------------

describe("rulerTakeFloor", async () => {
    it("ruler gains 4 cards", async () => {
        const g = await startedGame();
        await g.doClaim();
        g.turn = g.ruler;
        g.phase = Phase.FLOOR;
        const before = g.players[g.ruler].hand.length;
        g.rulerTakeFloor();
        assert.equal(g.players[g.ruler].hand.length, before + 4);
    });
    it("clears this.floor", async () => {
        const g = await startedGame();
        await g.doClaim();
        g.turn = g.ruler;
        g.phase = Phase.FLOOR;
        g.rulerTakeFloor();
        assert.deepStrictEqual(g.floor, [null, null, null, null]);
    });
    it("throws when not in FLOOR phase", async () => {
        const g = await startedGame();
        await g.doClaim();
        assert.rejects(() => g.rulerTakeFloor());
    });
    it("throws when ruler is null", async () => {
        const g = await startedGame();
        g.phase = Phase.FLOOR;
        assert.rejects(() => g.rulerTakeFloor());
    });
});

// ---------------------------------------------------------------------------
// rulerPutDownFour
// ---------------------------------------------------------------------------

describe("rulerPutDownFour", async () => {
    it("ruler's hand shrinks by 4", async () => {
        const g = await floorPhaseGame();
        const before = g.players[g.ruler].hand.length;
        await g.rulerPutDownFour();
        assert.equal(g.players[g.ruler].hand.length, before - 4);
    });
    it("4 cards go to ruler's team won pile", async () => {
        const g = await floorPhaseGame();
        const team = Game.playerToTeamId(g.ruler);
        await g.rulerPutDownFour();
        assert.equal(g.won[team].length, 4);
    });
    it("phase becomes TRICK", async () => {
        const g = await floorPhaseGame();
        await g.rulerPutDownFour();
        assert.equal(g.phase, Phase.TRICK);
    });
    it("does NOT set this.decree (decree set on trick 0)", async () => {
        const g = await floorPhaseGame();
        g.rulerPutDownFour();
        assert.equal(g.decree, null);
    });
    it("throws when not in FLOOR phase", async () => {
        const g = await startedGame();
        await g.doClaim();
        assert.rejects(async () => await g.rulerPutDownFour());
    });
    it("throws when getPutDownCards returns non-Card", async () => {
        const g = await floorPhaseGame();
        g.players[g.ruler].getPutDownCards = () => ["a", "b", "c", "d"];
        await assert.rejects(() => g.rulerPutDownFour());
    });
});

// ---------------------------------------------------------------------------
// playHand — decree set on trick 0
// ---------------------------------------------------------------------------

describe("playHand", async () => {
    it("decree is null before trick 0", async () => {
        const g = await trickPhaseGame();
        assert.equal(g.decree, null);
    });
    it("decree is set to leader's suit after trick 0", async () => {
        const g = await trickPhaseGame();
        await g.playHand(0);
        assert.ok(g.decree !== null);
        assert.ok(Object.values(Suit).includes(g.decree));
    });
    it("decree unchanged on trick 1+", async () => {
        const g = await trickPhaseGame();
        await g.playHand(0);
        const decree = g.decree;
        await g.playHand(1);
        assert.equal(g.decree, decree);
    });
    it("floor is cleared after trick resolves", async () => {
        const g = await trickPhaseGame();
        await g.playHand(0);
        assert.deepEqual(g.floor, [null, null, null, null]);
    });
    it("points accumulate for winning team", async () => {
        const g = await trickPhaseGame();
        const ptsBefore = [...g.points];
        await g.playHand(0);
        const total = g.points[0] + g.points[1];
        assert.ok(total > ptsBefore[0] + ptsBefore[1]);
    });
});

// ---------------------------------------------------------------------------
// History broadcasting
// ---------------------------------------------------------------------------

describe("History broadcasting", async () => {
    it("all players observe every card played in a trick", async () => {
        const g = await trickPhaseGame();
        const before = g.players.map(p => p.cardsSeen.flat().filter(Boolean).length);
        await g.playHand(0);
        for (let i = 0; i < 4; i++) {
            const after = g.players[i].cardsSeen.flat().filter(Boolean).length;
            assert.ok(after >= before[i] + 3, `player ${i}: gained ${after - before[i]} seen cards`);
        }
    });

    it("all players record void when a player can't follow suit", async () => {
        const g = await trickPhaseGame();
        const leader = g.turn;
        // Give leader a Diamond; give next follower no diamonds
        g.players[leader].hand = [new Card(Suit.DIAMONDS, CardValue.ACE)];
        const follower = (leader + 1) % 4;
        g.players[follower].hand = [new Card(Suit.CLUBS, CardValue.TWO)];
        for (let i = 2; i < 4; i++) {
            const pid = (leader + i) % 4;
            g.players[pid].hand = [new Card(Suit.DIAMONDS, CardValue.TWO)];
        }
        await g.playHand(0);
        for (const p of g.players) {
            if (p.id === follower) continue;
            assert.equal(p.playerMissingSuit[follower][Suit.DIAMONDS.id], true,
                `player ${p.id} should know player ${follower} is void in DIAMONDS`);
        }
    });

    it("floor cards unknown to all players before rulerTakeFloor", async () => {
        const g = await startedGame();
        const floorCards = [...g.floor];
        for (const p of g.players) {
            for (const card of floorCards) {
                assert.equal(p.cardsSeen[card.suit.id][card.value - 2], false);
            }
        }
    });

    it("floor cards known to the ruler after rulerTakeFloor", async () => {
        const g = await startedGame();
        await g.doClaim();
        g.turn = g.ruler;
        g.phase = Phase.FLOOR;
        const floorCards = [...g.floor];
        await g.rulerTakeFloor();
        for (const card of floorCards) {
            assert.equal(g.players[g.ruler].cardsSeen[card.suit.id][card.value - 2], true);
        }
    });
});

// ---------------------------------------------------------------------------
// updateScores
// ---------------------------------------------------------------------------

describe("updateScores", async () => {
    async function scoreGame(rulerSeat, pts, bid) {
        const g = await startedGame();
        await g.doClaim();
        g.ruler      = rulerSeat;
        g.winningBid = bid;
        const rt     = Game.playerToTeamId(rulerSeat);
        g.points     = [0, 0];
        g.points[rt]     = pts;
        g.points[1 - rt] = 165 - pts;
        return g;
    }

    it("claimed Shelem: ruler +265, other -165", async () => {
        const g = await scoreGame(0, 165, 165);
        g.updateScores();
        assert.equal(g.scores[0], 265);
        assert.equal(g.scores[1], -165);
    });
    it("unclaimed Shelem: ruler +165, other -165", async () => {
        const g = await scoreGame(0, 165, 100);
        g.updateScores();
        assert.equal(g.scores[0], 165);
        assert.equal(g.scores[1], -165);
    });
    it("met bid: ruler +bid, other +their points", async () => {
        const g = await scoreGame(0, 120, 100);
        g.updateScores();
        assert.equal(g.scores[0], 100);
        assert.equal(g.scores[1], 45);  // 165 - 120
    });
    it("missed bid pts>=85: ruler -bid, other +their points", async () => {
        const g = await scoreGame(0, 90, 100);
        g.updateScores();
        assert.equal(g.scores[0], -100);
        assert.equal(g.scores[1], 75);  // 165 - 90
    });
    it("double negative pts<85: ruler -(2*bid), other +their points", async () => {
        const g = await scoreGame(0, 60, 100);
        g.updateScores();
        assert.equal(g.scores[0], -200);
        assert.equal(g.scores[1], 105); // 165 - 60
    });
    it("scores accumulate across rounds", async () => {
        const g = await scoreGame(0, 120, 100);
        g.updateScores();
        g.ruler = 0;
        g.winningBid = 100;
        g.points = [120, 45];
        g.updateScores();
        assert.equal(g.scores[0], 200);
    });
    it("throws when ruler is null", async () => {
        const g = await startedGame();
        assert.throws(() => g.updateScores());
    });
});

// ---------------------------------------------------------------------------
// RandomAgent strategies
// ---------------------------------------------------------------------------

describe("RandomAgent strategies", () => {
    it("claim() always returns PASS or a legal bid", () => {
        const p = new RandomAgent(0);
        p.newRound(dummyHand());
        for (let i = 0; i < 50; i++) {
            p.claim(true, 95).then((bid) => {
                const ok = (bid === PASS) ||
                    ((Number.isInteger(bid) && bid >= 95 && bid <= MAX_CLAIM && bid % 5 === 0));
                assert.ok(ok, `illegal bid: ${bid}`);
            });
        }
    });
    it("discardCards() returns 4 unique valid indices for 16-card hand", async () => {
        const g = await floorPhaseGame();
        const p = g.players[g.ruler];
        assert.equal(p.hand.length, 16);
        p.discardCards().then((indices) => {
            assert.equal(indices.length, 4);
            assert.equal(new Set(indices).size, 4);
            for (const i of indices) assert.ok(i >= 0 && i < 16);
        });
    });
    it("playACard() returns a value from legalIndices", () => {
        const p = new RandomAgent(0);
        p.newRound(dummyHand());
        const legal = [1, 3, 7];
        for (let i = 0; i < 20; i++) {
            p.playACard(legal, []).then((selectedIndex) => {
                assert.ok(legal.includes(selectedIndex));
            });
        }
    });
});

// ---------------------------------------------------------------------------
// Full game smoke run
// ---------------------------------------------------------------------------

describe("Full game smoke run", async () => {
    it("completes without throwing", async () => assert.doesNotThrow(() => newGame().play()));
    it("phase is GAME_OVER", async () => {
        const g = newGame();
        await g.play();
        assert.equal(g.phase, Phase.GAME_OVER);
    });
    it("winner is 0 or 1", async () => {
        const g = newGame();
        await g.play();
        assert.ok(g.winner === 0 || g.winner === 1);
    });
    it("termination condition satisfied", async () => {
        const g = newGame();
        await g.play();
        const hi = Math.max(...g.scores), lo = Math.min(...g.scores);
        assert.ok(hi >= WINNING_SCORE || lo <= LOSING_SCORE, `scores: ${g.scores}`);
    });
    it("deck fully restored to 52", async () => {
        const g = newGame();
        await g.play();
        assert.equal(g.deck.length, 52);
    });
    it("no cards remain in any hand", async () => {
        const g = newGame();
        await g.play();
        for (let i = 0; i < 4; i++) assert.equal(g.players[i].hand.length, 0);
    });
    it("5 independent games complete", () => {
        for (let i = 0; i < 5; i++) assert.doesNotThrow(() => newGame().play(), `game ${i + 1}`);
    });
});