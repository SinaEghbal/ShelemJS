import { test } from "node:test";
import assert from "node:assert/strict";
import { Suit, CardValue, Card } from "../src/deck/card.js";
import { Deck } from "../src/deck/deck.js";

test("default deck has 52 unique cards", () => {
    const deck = new Deck();
    assert.equal(deck.cards.length, 52);
    const keys = new Set(deck.cards.map((c) => `${c.suit.id}-${c.value}`));
    assert.equal(keys.size, 52);
});

test("Card.compare within suit", () => {
    const hearts = Suit.HEARTS;
    const two = new Card(hearts, CardValue.TWO);
    const three = new Card(hearts, CardValue.THREE);
    assert.equal(Card.compare(two, three), -1);
    assert.equal(Card.compare(three, two), 1);
});

test("Card.compare across suits returns undefined", () => {
    const twoH = new Card(Suit.HEARTS, CardValue.TWO);
    const twoS = new Card(Suit.SPADES, CardValue.TWO);
    assert.equal(Card.compare(twoH, twoS), undefined);
});

test("Card.toString", () => {
    const card = new Card(Suit.CLUBS, CardValue.ACE);
    assert.equal(card.toString(), "A of CLUBS");
});

test("rejects invalid deck size", () => {
    const deck = new Deck();
    assert.throws(() => new Deck(deck.cards.slice(0, 51)), /Invalid or incomplete deck/);
});

test("rejects duplicate cards", () => {
    const deck = new Deck();
    const dup = [deck.cards[0], deck.cards[0], ...deck.cards.slice(2)];
    assert.throws(() => new Deck(dup), /seen before/);
});

function cardFingerprint(cards) {
    return cards
        .map((c) => `${c.suit.id}-${c.value}`)
        .sort()
        .join(",");
}

function cardOrder(cards) {
    return cards.map((c) => `${c.suit.id}-${c.value}`).join(",");
}

function seededRandom(seed) {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(1664525, s) + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

test("shuffleInPlace keeps 52 cards and same multiset", () => {
    const deck = new Deck();
    const before = cardFingerprint(deck.cards);
    deck.shuffleInPlace();
    assert.equal(deck.cards.length, 52);
    assert.equal(cardFingerprint(deck.cards), before);
});

test("shuffleInPlace with seeded random is deterministic", () => {
    const factoryOrder = cardOrder(new Deck().cards);
    const deckA = new Deck();
    deckA.shuffleInPlace(seededRandom(42));
    const deckB = new Deck();
    deckB.shuffleInPlace(seededRandom(42));
    assert.equal(cardOrder(deckA.cards), cardOrder(deckB.cards));
    assert.notEqual(cardOrder(deckA.cards), factoryOrder);
});

test("bottomSliceToTop keeps 52 cards and same multiset", () => {
    const deck = new Deck();
    const before = cardFingerprint(deck.cards);
    deck.bottomSliceToTop();
    assert.equal(deck.cards.length, 52);
    assert.equal(cardFingerprint(deck.cards), before);
});

test("bottomSliceToTop moves bottom card to top when random is 0", () => {
    const deck = new Deck();
    const bottom = deck.cards[51];
    deck.bottomSliceToTop(() => 0);
    assert.equal(deck.cards[0], bottom);
});

test("bottomSliceToTop moves three bottom cards to top in order", () => {
    const deck = new Deck();
    const tail = deck.cards.slice(49, 52);
    deck.bottomSliceToTop(() => 2 / 15, 15);
    assert.equal(deck.cards[0], tail[0]);
    assert.equal(deck.cards[1], tail[1]);
    assert.equal(deck.cards[2], tail[2]);
});

test("lightShuffle keeps 52 cards and same multiset", () => {
    const deck = new Deck();
    const before = cardFingerprint(deck.cards);
    deck.lightShuffle(5, seededRandom(7));
    assert.equal(deck.cards.length, 52);
    assert.equal(cardFingerprint(deck.cards), before);
});

test("lightShuffle changes order", () => {
    const deck = new Deck();
    const before = cardOrder(deck.cards);
    deck.lightShuffle(5, seededRandom(99));
    assert.notEqual(cardOrder(deck.cards), before);
});

test("drawTop removes from top and returns cards", () => {
    const deck = new Deck();
    const top = deck.cards[0];
    const drawn = deck.drawTop(1);
    assert.equal(drawn.length, 1);
    assert.equal(drawn[0], top);
    assert.equal(deck.cards.length, 51);
});

test("drawTop throws when asking for too many", () => {
    const deck = new Deck();
    assert.throws(() => deck.drawTop(53), /not enough cards/);
});

test("returnCards appends to bottom", () => {
    const deck = new Deck();
    const drawn = deck.drawTop(4);
    const bottomBefore = deck.cards[deck.length - 1];
    deck.returnCards(drawn);
    assert.equal(deck.cards.length, 52);
    assert.equal(deck.cards[0], drawn[0]);
    assert.equal(deck.cards[3], drawn[3]);
});