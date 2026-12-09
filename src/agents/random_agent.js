import { MAX_CLAIM, PASS } from "../game/game.js";
import { Player } from "../game/player.js";

class RandomAgent extends Player {
    constructor(id, name = `Random ${id}`) {
        super(id, name);
    }

    async claim(passAllowed, minClaim) {
        const options = [];
        for (let v = minClaim; v <= MAX_CLAIM; v += 5) options.push(v);

        if (passAllowed && Math.random() < 0.4) return PASS;
        return options[Math.floor(Math.random() * options.length)];
    }

    async decree() {
        // Pick the suit held most
        const counts = {};
        for (const card of this.hand) {
            counts[card.suit.name] = (counts[card.suit.name] || 0) + 1;
        }
        const bestName = Object.keys(counts).reduce((a, b) =>
            counts[a] >= counts[b] ? a : b
        );
        return this.hand.find(c => c.suit.name === bestName).suit;
    }

    async discardCards() {
        // Discard the 4 cards with the lowest point contribution
        const scored = this.hand.map((card, idx) => {
            let pts = 0;
            if (card.value === 14 || card.value === 10) pts = 10;
            else if (card.value === 5) pts = 5;
            return { idx, pts };
        });
        scored.sort((a, b) => a.pts - b.pts);
        return scored.slice(0, 4).map(x => x.idx);
    }

    async playACard(legalIndices) {
        return legalIndices[Math.floor(Math.random() * legalIndices.length)];
    }

    highestRemainingPerSuit() {
        const result = [1, 1, 1, 1];
        for (let si = 0; si < 4; si++) {
            for (let v = 14; v >= 2; v--) {
                if (!this.cardsSeen[si][v - 2]) {
                    result[si] = v;
                    break;
                }
            }
        }
        return result;
    }

}

export { RandomAgent };