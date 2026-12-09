const Suit = Object.freeze({
    HEARTS: { id: 0, name: "HEARTS" },
    SPADES: { id: 1, name: "SPADES" },
    DIAMONDS: { id: 2, name: "DIAMONDS" },
    CLUBS: { id: 3, name: "CLUBS" },
});

const CardValue = Object.freeze({
    TWO: 2,
    THREE: 3,
    FOUR: 4,
    FIVE: 5,
    SIX: 6,
    SEVEN: 7,
    EIGHT: 8,
    NINE: 9,
    TEN: 10,
    JACK: 11,
    QUEEN: 12,
    KING: 13,
    ACE: 14,
});

const faces = Object.freeze({11: "J", 12: "Q", 13: "K", 14: "A"});

class Card {
    constructor(suit, value) {
        this.suit = suit;
        this.value = value;

        Object.freeze(this);
    }

    toString() {
        const val = this.value <= 10 ? this.value : faces[this.value];
        if (!val || val < 2 || val > 14) {
            throw new Error(`Invalid value ${this.value}`);
        }

        return `${val} of ${this.suit.name}`;
    }

    static compare(cardA, cardB) {
        if (cardA.suit.id !== cardB.suit.id) return undefined;
        return cardA.value - cardB.value;
    }
}

export { Suit, CardValue, Card };
