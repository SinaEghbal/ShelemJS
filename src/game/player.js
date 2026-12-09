import { MAX_CLAIM, PASS, UNKNOWN } from "./constants.js"

const State = Object.freeze({
    IDLE: "idle",
    CLAIM: "claim",
    WAIT: "wait",        // For the ruler; post-bidding
    DISCARD: "discard",  // Ruler only
    RULE: "rule",        // Ruler only
    PLAY: "play",
});

// Player must be extended by agents implementing:
//      async claim(minClaim) => number >= minClaim || PASS
//      async discardCards()  => Card[4]
//      async playACard(legal, floor) => Card
class Player {
    constructor(id, name = `Player ${id + 1}`) {
        if (!Number.isInteger(id) || id < 0 || id > 3) {
            throw new Error(`Player: invalid id ${id}`);
        }
        this.id = id;
        this.name  = name;
        this.state = State.IDLE;
        this.hand = [];

        this.cardsSeen = null;
        this.playerMissingSuit = null;
    }

    static sortHand(hand) {
        hand.sort((cardA, cardB) => {
            if (cardA.suit !== cardB.suit) {
                return cardA.suit.id - cardB.suit.id;
            }
            return cardA.value - cardB.value;
        });
    }

    newRound(hand) {
        if (hand.length != 12) {
            throw Error(`newRound: Hand should contain 12 cards, not ${hand.length}.`)
        }
        // Clear player history
        this.cardsSeen = Array.from({ length: 4 }, () =>
            Array.from({ length: 13 }, () => false),
        );

        this.playerMissingSuit = Array.from({ length: 4 }, () =>
            Array.from({ length: 4 }, () => UNKNOWN),
        );
        this.playerMissingSuit[this.id] = null;
        Player.sortHand(hand);
        this.hand = hand;
        this.state = State.CLAIM;
    }

    async getClaim(passAllowed, minClaim) {
        // Enforce the player either claiming minClaim or above (also leq 165, and divisible by 5), or PASS.
        let claim = await this.claim(passAllowed, minClaim);

        if (!claim || (claim != PASS && (claim % 5 !== 0 || claim < minClaim || claim > MAX_CLAIM))) {
            throw new Error(`getClaim: Invalid claim ${claim}. Must be ${PASS}, divisible by 5, < 165, and >= ${minClaim}`);
        }
        if (claim === PASS) this.state = State.WAIT;
        return claim;
    }


    takeFloor(floor) {
        floor.forEach((card) => this.observeCard(card));
        this.hand.push(...floor);
        Player.sortHand(this.hand);
        this.state = State.DISCARD;
    }

    async getPutDownCards() {
        // Get 4 cards from the ruler's hand to put down.
        // Enforce array of length 4 with unique elements between 0 and 15 (inclusive).
        
        // To be replaced by interactive code later!
        const discardedIndices = await this.discardCards();
        if (discardedIndices.length != 4) {
            throw new Error(`${discardedIndices.length} cards are put down. There should be 4.`);
        }

        discardedIndices.sort((a, b) => b - a);

        // const cards = [];
        let prevIndex = null;
        for (const index of discardedIndices) {
            if (!Number.isInteger(index) || index < 0 || index >= 16) {
                throw new Error(`Invalid index ${index}`);
            }
            if (index == prevIndex) {
                throw new Error(`Duplicate ${index}`);
            }
            prevIndex = index;
            // this.observeCard(this.hand[index]);
            // cards.push(this.hand.splice(index, 1)[0]);
        }

        const cards = discardedIndices.map(idx => this.hand.splice(idx, 1)[0]);
        cards.forEach(card => this.observeCard(card));

        this.state = State.RULE;
        return cards;
    }

    async playCard(suit = null, floor) {
        // Get a card from player 'playerId' and remove it from their hand.
        // Enforce the card being of 'suit' unless suit is null (first card being put on the floor) or the player doesn't have the suit that was played first.
        this.state = State.PLAY;
        let legal;
        if (suit === null) {
            // Leading card — anything goes
            legal = this.hand.map((_, i) => i);
        } else {
            // Must follow suit if possible
            const suitIndices = this.hand
                .map((card, i) => ({ card, i }))
                .filter(({ card }) => card.suit === suit)
                .map(({ i }) => i);
            legal = suitIndices.length > 0 ? suitIndices : this.hand.map((_, i) => i);
        }
        
        // The agent should choose a legal index
        let cardIndex = await this.playACard(legal, floor);
        if (!legal.includes(cardIndex)) {
            throw new Error(`Illegal card played ${cardIndex} not in {${legal.join(", ")}}`);
        }

        const playedCard = this.hand.splice(cardIndex, 1)[0];
        return playedCard;
    }

    // Observe the floor to keep track of the game
    observeMissingSuit(playerId, suit) {
        this.playerMissingSuit[playerId][suit.id] = true;
    }

    observeCard(card) {
        this.cardsSeen[card.suit.id][card.value - 2] = true;
    }

    observeFloor(floor, turnStarterId) {
        for (let i = 0; i < 4; i++) {
            this.observeCard(floor[i]);
            if (i === this.id) continue;
            if (floor[i].suit !== floor[turnStarterId].suit) {
                this.observeMissingSuit(i, floor[turnStarterId].suit);
            }
        }
    }

    // Agent methods
    async claim(passAllowed = true, minClaim) {
        throw new Error("claim() must be implemented");
    }

    async playACard(allowCards, floor) {
        throw new Error("playACard() must be implemented");
    }

    async discardCards() {
        throw new Error("discardCards() must be implemented");
    }
}

export { Player, State };