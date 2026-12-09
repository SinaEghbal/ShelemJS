import { Suit, CardValue, Card } from "./card.js";

class Deck {
    constructor(cards = null) {
        if (cards === null) {
            cards = [];
            for (const suit of Object.values(Suit)) {
                for (const value of Object.values(CardValue)) {
                    cards.push(new Card(suit, value));
                }
            }
            this.cards = cards;
            return;
        }

        if (cards.length !== 52) {
            throw new Error("Invalid or incomplete deck! length: " + cards.length);
        }

        const cardsSeen = Array.from({ length: 4 }, () =>
            Array.from({ length: 13 }, () => false),
        );

        for (const card of cards) {
            const suit = card.suit.id;

            if (suit < 0 || suit >= 4) {
                throw new Error("Invalid suit: " + suit);
            }

            const value = card.value - 2;
            if (value < 0 || value >= 13) {
                throw new Error("Invalid value: " + card.value);
            }

            if (cardsSeen[suit][value]) {
                throw new Error("Card has been seen before: " + card);
            }
            cardsSeen[suit][value] = true;
        }

        this.cards = cards;
    }

    get length() {
        return this.cards.length;
    }

    // Shuffle in place. Only use it in the beginning
    shuffleInPlace(random = Math.random) {
        for (let i = this.cards.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1));
            const tmp = this.cards[i];
            this.cards[i] = this.cards[j];
            this.cards[j] = tmp;
        }
    }

    bottomSliceToTop(random = Math.random, maxTake = 15) {
        const len = this.length;
        
        const take = Math.min(len, 1 + Math.floor(random() * maxTake));
        const start = len - take;
        const batch = this.cards.splice(start, take);
        for (let i = batch.length - 1; i >= 0; i--) {
            this.cards.unshift(batch[i]);
        }
    }

    // TODO: Add tests!!
    midSlideToTop(random = Math.random, maxTake = 15) {
        const len = this.length;
        if (len < 3) return;
        const take = Math.min(len - 2, 1 + Math.floor(random() * maxTake));
        const start = 1 + Math.floor(random() * (len - take - 1));
        const batch = this.cards.splice(start, take);
        this.cards.unshift(...batch);
    }

    // Light shuffle. To be used once the games starts
    lightShuffle(rounds = 5, random = Math.random) {
        for (let i = 0; i < rounds; i++) {
            this.bottomSliceToTop(random);
        }
    }

    drawTop(n) {
        if (!Number.isInteger(n) || n <= 0) {
            throw new Error("drawTop: n must be a positive integer, got " + n);
        }
        if (n > this.cards.length) {
            throw new Error(
                "drawTop: not enough cards (asked " + n + ", have " + this.cards.length + ")",
            );
        }
        return this.cards.splice(0, n);
    }

    // Append cards to the top of the deck
    returnCards(cards) {
        if (!Array.isArray(cards)) {
            throw new Error("returnCards: expected an array");
        }
        this.cards.unshift(...cards);
    }
}

export { Deck };
