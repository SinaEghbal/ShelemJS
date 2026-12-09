import { Card } from "../deck/card.js";
import { Deck } from "../deck/deck.js";
import { MAX_CLAIM, PASS, UNKNOWN } from "./constants.js";
import { Player } from "./player.js";

const Phase = Object.freeze({
    IDLE: "idle",
    CLAIM: "claim",
    FLOOR: "floor",
    TRICK: "trick",
    SCORE: "score",
    GAME_OVER: "gameOver",
});

const WINNING_SCORE = 1000;
const LOSING_SCORE  = -1000;

class Game {
    constructor(players) {
        // Check for null or undefined players
        if (players.length !== 4) {
            throw new Error(`Players provided: ${players?.length}`);
        }

        const nullPlayers = players
            .map((value, index) => value ? -1 : index)
            .filter(index => index !== -1);

        if (nullPlayers.length > 0) {
            throw new Error(`Invalid players ${nullPlayers.join(", ")}.`);
        }

        this.players = players;
        this.scores = [0, 0];
        this.deck = new Deck();
        this.deck.shuffleInPlace();
        this.dealer = Math.floor(Math.random() * 4);
        this.phase = Phase.IDLE;
    }

    /**
     * Deal 12 cards per seat + 4 floor. Uses deck.drawTop (mutates deck).
    */
    deal() {
        const hands = [[], [], [], []];
        for (let round = 0; round < 4; round++) {
            for (let j = 1; j <= 4; j++) {
                const receiver = (this.dealer + j) % 4;
                const cards = this.deck.drawTop(3);
                hands[receiver].push(...cards);
            }
        }

        if (this.deck.length != 4) {
            throw Error(`There should be 4 cards left. But there are ${this.deck.length}`);
        }

        this.floor = this.deck.drawTop(4);
        Player.sortHand(this.floor);
        return hands;
    }

    /**
     * Begin a new round: fresh hands, shuffle deal, move to claim phase.
     * Claim / tricks / scoring come later.
     */
    startRound() {
        if (this.phase === Phase.GAME_OVER) {
            throw new Error("startRound: game is already over");
        }

        this.floor = [];
        this.ruler = null;
        this.winningBid = 0;
        this.won = [[], []];
        this.points = [0, 0];
        this.decree = null;

        this.deck.lightShuffle(5);

        const hands = this.deal();
        this.turn = (this.dealer + 1) % 4;
        this.phase = Phase.CLAIM;

        // Clear player history
        this.players.forEach((p, i) => p.newRound(hands[i]));
    }

    async doClaim() {
        const bids = [null, null, null, null];
        let numPasses = 0;
        let minBid = 95;
        let playerId = this.turn;

        let passAllowed = false;
        while (numPasses < 3) {
            if (bids[playerId] === PASS) {
                playerId = (playerId + 1) % 4;
                continue;
            }
            const playerBid = await this.players[playerId].getClaim(passAllowed, minBid);
            passAllowed = true;
            bids[playerId] = playerBid;

            if (playerBid === PASS) {
                numPasses++;
            } else {
                if (playerBid === MAX_CLAIM) {
                    // Immediate Shelem claim
                    this.ruler = playerId;
                    this.winningBid = MAX_CLAIM;
                    return;
                }
                minBid = playerBid + 5;
            }

            playerId = (playerId + 1) % 4;
        }

        this.ruler = bids.findIndex(x => x !== PASS);
        this.winningBid = bids[this.ruler];
    }

    async rulerTakeFloor() {
        if (this.phase !== Phase.FLOOR) {
            throw new Error("rulerTakeFloor: not in FLOOR phase");
        }
        if (this.ruler === null) {
            throw new Error("rulerTakeFloor: this.ruler is not set");
        }
        if (!Array.isArray(this.floor) || this.floor.length !== 4) {
            throw new Error("rulerTakeFloor: floor must have 4 cards");
        }

        // Move floor cards into the ruler's hand
        this.players[this.ruler].takeFloor(this.floor);
        
        this.floor = [null, null, null, null];
    }

    async rulerPutDownFour() {
        if (this.phase !== Phase.FLOOR) {
            throw new Error("putDownFour: not in FLOOR phase");
        }
        if (this.ruler === null) {
            throw new Error("putDownFour: this.ruler is not set");
        }

        const cards = await this.players[this.ruler].getPutDownCards();

        if (!Array.isArray(cards) || cards.length !== 4) {
            throw new Error("putDownFour: must provide exactly 4 cards");
        }

        // Validate cards
        for (const card of cards) {
            if (!(card instanceof Card)) {
                throw new Error("putDownFour: all cards must be of type Card");
            }
        }
        // Uniqueness
        for (let i = 0; i < 4; i++) {
            for (let j = i + 1; j < 4; j++) {
                if (cards[i] === cards[j]) {
                    throw new Error("putDownFour: duplicate Card reference");
                }
            }
        }

        const rulerTeam = Game.playerToTeamId(this.ruler);
        for (const card of cards) {
            this.won[rulerTeam].push(card);
        }

        this.points[rulerTeam] = Game.getHandPoints(this.won[rulerTeam]);

        // Transition to trick play
        this.phase = Phase.TRICK;
    }

    async playHand(handIndex) {
        const cardOne = await this.players[this.turn].playCard(null, this.floor);
        if (handIndex === 0) this.decree = cardOne.suit;
        this.floor[this.turn] = cardOne;
        for (let i = 1; i < 4; i++) {
            const nextPlayer = (this.turn + i) % 4;
            const card = await this.players[nextPlayer].playCard(cardOne.suit, this.floor);
            this.floor[nextPlayer] = card;
        }
        
        this.players.forEach(p => p.observeFloor(this.floor, this.turn));
        
        // // Determine the winner by taking the maximum card of rule suit.
        // let winnerCard = this.floor
        //     .filter(card => card.suit === this.decree)
        //     .reduce((highest, card) => {
        //         return highest === null || card.value > highest.value ? card : highest;
        //     }, null);

        // // If no such card exists, take the card that has the maximum value and has the same suit as cardOne.
        // if (winnerCard === null) {
        //     winnerCard = this.floor
        //         .filter(card => card.suit === this.floor[this.turn].suit)
        //         .reduce((highest, card) => {
        //             return highest === null || card.value > highest.value ? card : highest;
        //         }, null);
        // }

        const trumpCards = this.floor.filter(c => c !== null && c.suit === this.decree);
        const ledCards   = this.floor.filter(c => c !== null && c.suit === cardOne.suit);
        const best       = arr => arr.reduce(
            (hi, c) => hi === null || c.value > hi.value ? c : hi, null
        );

        const winnerCard = trumpCards.length > 0 ? best(trumpCards) : best(ledCards);

        const winnerId = this.floor.findIndex(c => c === winnerCard);

        if (winnerId === -1) {
            throw new Error("playHand: could not determine hand winner");
        }

        const winnerTeam = Game.playerToTeamId(winnerId);
        this.points[winnerTeam] += Game.getHandPoints(this.floor);
        this.won[winnerTeam].push(...this.floor);
        this.turn = winnerId;
        this.floor = [null, null, null, null];
    }

    async play() {
        while (this.phase !== Phase.GAME_OVER) {
            this.startRound();
            await this.doClaim();
            this.turn = this.ruler;
            this.phase = Phase.FLOOR;
            this.rulerTakeFloor();
            // Reuse floor as the cards being played.
            // Unlike the cards initially on the floor, these cards should be visible to everyone
            this.floor = [null, null, null, null];
            // Get the cards to be put down
            await this.rulerPutDownFour();

            for (let hand = 0; hand < 12; hand++) {
                await this.playHand(hand);
            }

            this.endRound();
        }
    }

    endRound() {
        this.updateScores();

        // Return won cards to the deck
        this.deck.returnCards(this.won[0]);
        this.deck.returnCards(this.won[1]);

        // Are there leftovers?!
        for (let playerId = 0; playerId < 4; playerId++) {
            if (this.players[playerId].hand.length) {
                throw new Error(`endRound: Player ${playerId} still has ${this.players[playerId].hand.length} card(s)`);
            }
        }
        // Anything on the floor?!
        const onTheFloor = this.floor.filter(c => c !== null).length;
        if (onTheFloor) throw new Error(`endRound: Floor must be empty but contains ${this.floor.length} cards!`);

        // Game over?
        if (this.scores[0] >= WINNING_SCORE || this.scores[1] >= WINNING_SCORE) {
            this.phase = Phase.GAME_OVER;
            // For now until there's a UI that we can integrate and announce the winner
            this.winner = this.scores[0] >= WINNING_SCORE ? 0 : 1;
        } else if (this.scores[0] <= LOSING_SCORE || this.scores[1] <= LOSING_SCORE) {
            // TODO: Possibly remove this once a proper agent is implemented.
            this.phase  = Phase.GAME_OVER;
            this.winner = this.scores[0] >= this.scores[1] ? 0 : 1;
        } else {
            this.phase = Phase.IDLE;
            this.dealer = (this.dealer + 1) % 4;
        }
    }

    updateScores() {
        if (this.ruler === null) {
            throw new Error("teamPoints: this.ruler is not set");
        }

        const rulerTeam = Game.playerToTeamId(this.ruler);
        const otherTeam = 1 - rulerTeam;
        if (this.winningBid === MAX_CLAIM && this.points[rulerTeam] === MAX_CLAIM) {
            // Claimed and got Shelem
            this.scores[rulerTeam] += 265;
            this.scores[otherTeam] -= 165;
        }
        else if (this.points[rulerTeam] === MAX_CLAIM) {
            // Shelem without having claimed it
            this.scores[rulerTeam] += 165;
            this.scores[otherTeam] -= 165;
        } else if (this.points[rulerTeam] >= this.winningBid) {
            this.scores[rulerTeam] += this.winningBid;
            this.scores[otherTeam] += this.points[otherTeam];
        } else if (this.points[rulerTeam] < this.winningBid && this.points[rulerTeam] >= 85) {
            this.scores[rulerTeam] -= this.winningBid;
            this.scores[otherTeam] += this.points[otherTeam];
        } else {
            // "Double negative"
            this.scores[rulerTeam] -= (2 * this.winningBid);
            this.scores[otherTeam] += this.points[otherTeam];
        }
    }

    // ----------------
    // Static functions
    // ----------------

    static playerToTeamId(playerId) {
        return playerId % 2;
    }

    static getHandPoints(cards) {
        if (cards.length != 4) {
            throw new Error(`getHandPoints: is being called on ${cards.length} cards!`);
        }

        let points = Math.floor(cards.length / 4) * 5;
        for (let card of cards) {
            if (card.value === 5) points += 5;
            else if (card.value === 10 || card.value === 14) points += 10;
        }
        return points;
    }

}

export { Game, Phase, PASS, WINNING_SCORE, LOSING_SCORE, MAX_CLAIM };