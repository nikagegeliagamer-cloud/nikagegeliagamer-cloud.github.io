// final_game_with_fade.js
// Complete game JS with fade-on-capture behavior. Replace your existing JS with this.

let playerTotal = 0;
let computerTotal = 0;
let cardname = "";
let inv = []; // player's hand (array of "cards/xx.png")
let cardsLeft = ["1c","1d","1h","1s",
                 "2c","2d","2h","2s",
                 "3c","3d","3h","3s",
                 "4c","4d","4h","4s",
                 "5c","5d","5h","5s",
                 "6c","6d","6h","6s",
                 "7c","7d","7h","7s",
                 "8c","8d","8h","8s",
                 "9c","9d","9h","9s",
                 "tc","td","th","ts",
                 "Jc","Jd","Jh","Js",
                 "Kc","Kd","Kh","Ks",
                 "Qc","Qd","Qh","Qs"];

const card1 = document.querySelector(".card1");
const card2 = document.querySelector(".card2");
const card3 = document.querySelector(".card3");
const card4 = document.querySelector(".card4");
let cardsOfPlayer = [card1, card2, card3, card4];

const table = document.querySelector(".table");
const backsContainer = document.querySelector(".backs");

// bot data: array of src strings (face images)
let botsCards = [];
let botcards = document.querySelectorAll(".botcard"); // back images NodeList

// play lock to prevent spamming while bot acts
let canPlay = true;

// capture tracking for scoring
let playerCaptured = []; // src strings
let botCaptured = [];    // src strings
let lastCapturer = null; // "player" or "bot" — updated when actual capture occurs
let gameEnded = false;

// ---- helpers ----
function logWarn(...args){ if (window && window.console) console.warn(...args); }
function getCardRank(src) {
    if (!src) return null;
    const name = String(src).split("/").pop().split(".")[0];
    if (!name) return null;
    return name[0]; // "1".."9", "t", "J", "Q", "K"
}
function rankToNumber(rank) {
    if (!rank) return null;
    if (rank === "t") return 10;
    if (["J","Q","K"].includes(rank)) return null;
    const n = parseInt(rank, 10);
    return isNaN(n) ? null : n;
}
function removeIfPresent(el) {
    if (el && el.parentNode) el.parentNode.removeChild(el);
}
function safeSetSrc(imgEl, src) {
    if (!imgEl) return;
    if (!src) { imgEl.src = ""; return; }
    if (typeof src !== "string") { imgEl.src = ""; return; }
    imgEl.src = src;
}
function drawCards(count) {
    const drawn = [];
    while (drawn.length < count && cardsLeft.length > 0) {
        const idx = Math.floor(Math.random() * cardsLeft.length);
        const card = cardsLeft.splice(idx, 1)[0];
        if (card) drawn.push(`cards/${card}.png`);
    }
    return drawn;
}

// render player's hand UI from inv[]
function renderPlayerHand() {
    for (let i = 0; i < 4; i++) {
        safeSetSrc(cardsOfPlayer[i], inv[i] || "");
    }
}

// render bot back images based on botsCards.length
function renderBotBacks() {
    backsContainer.innerHTML = "";
    for (let i = 0; i < botsCards.length; i++) {
        const img = document.createElement("img");
        img.className = "botcard";
        img.src = "pictures/back.png";
        backsContainer.appendChild(img);
    }
    botcards = document.querySelectorAll(".botcard");
}

// picks best subset (largest cardinality) of numeric table cards that sum with playedVal to 11
function findBestCaptureSet(playedVal, tableCardElems) {
    const elems = [];
    const vals = [];
    tableCardElems.forEach(el => {
        if (!el || !el.src) return;
        const r = getCardRank(el.src);
        const v = rankToNumber(r);
        if (v !== null) { elems.push(el); vals.push(v); }
    });
    const n = vals.length;
    if (n === 0) return null;
    let best = null, bestCount = 0;
    for (let mask = 1; mask < (1 << n); mask++) {
        let sum = 0;
        let subset = [];
        for (let i = 0; i < n; i++) {
            if (mask & (1 << i)) { sum += vals[i]; subset.push(elems[i]); }
        }
        if (sum + playedVal === 11) {
            if (subset.length > bestCount) { bestCount = subset.length; best = subset.slice(); }
        }
    }
    return best;
}

// === fade + record helper ===
// Adds .fade to elems, waits for their transitionend (or fallback timeout), records captured srcs, and removes them.
// Returns a Promise that resolves when all elements have been removed and recorded.
// owner: "player" or "bot"
function fadeAndRecord(owner, elems) {
    return new Promise(resolve => {
        if (!elems || elems.length === 0) {
            resolve();
            return;
        }
        // normalize to unique existing elements only
        const targets = elems.filter(e => e && e.parentNode);
        if (targets.length === 0) { resolve(); return; }

        let remaining = targets.length;

        targets.forEach(el => {
            // store src safely
            const src = el.src || "";
            el.dataset._capt = src;

            // ensure we only react once per element
            let done = false;
            function finishOnce() {
                if (done) return;
                done = true;
                // record src
                const rec = el.dataset._capt || src;
                if (owner === "player") playerCaptured.push(rec);
                else if (owner === "bot") botCaptured.push(rec);
                // remove element
                removeIfPresent(el);
                // update last capturer
                lastCapturer = owner;
                remaining--;
                if (remaining === 0) resolve();
            }

            // fallback timeout in case no transitionend fires
            const fallbackMs = 900; // must be slightly longer than CSS duration
            const to = setTimeout(() => {
                finishOnce();
            }, fallbackMs);

            function onTransition(e) {
                // only handle transitions on this element
                el.removeEventListener("transitionend", onTransition);
                clearTimeout(to);
                finishOnce();
            }
            el.addEventListener("transitionend", onTransition);

            // Trigger reflow then add class
            // (user already has .fade CSS; this starts the transition)
            // Use requestAnimationFrame to ensure class addition happens on next frame
            window.requestAnimationFrame(() => {
                el.classList.add("fade");
            });
        });
    });
}

// capture helper kept for backwards style, but now uses fadeAndRecord
function captureAndRemove(owner, elems) {
    // synchronous alias replaced by fade-based; return a Promise for convenience
    return fadeAndRecord(owner, elems);
}

// parse file helper used in scoring
function parseFile(src) {
    if (!src) return { rank: null, suit: null, file: null };
    const file = String(src).split("/").pop().split(".")[0];
    const rank = file ? file[0] : null;
    const suit = file ? file[file.length - 1] : null;
    return { rank, suit, file };
}

// compute and show final scores via alert
function computeAndShowScores() {
    const playerCards = playerCaptured.length;
    const botCards = botCaptured.length;

    function countSuit(capturedArray, suitChar) {
        return capturedArray.reduce((acc, s) => {
            const p = parseFile(s);
            return acc + (p.suit === suitChar ? 1 : 0);
        }, 0);
    }

    let playerPoints = 0, botPoints = 0;

    // most cards -> 2 points
    if (playerCards > botCards) playerPoints += 2;
    else if (botCards > playerCards) botPoints += 2;

    // most clubs -> 1 point
    const playerClubs = countSuit(playerCaptured, "c");
    const botClubs = countSuit(botCaptured, "c");
    if (playerClubs > botClubs) playerPoints += 1;
    else if (botClubs > playerClubs) botPoints += 1;

    // Good Ten: Ten of Diamonds (td)
    const playerHasGoodTen = playerCaptured.some(s => { const p = parseFile(s); return p.rank === "t" && p.suit === "d"; });
    const botHasGoodTen = botCaptured.some(s => { const p = parseFile(s); return p.rank === "t" && p.suit === "d"; });
    if (playerHasGoodTen) playerPoints += 1;
    else if (botHasGoodTen) botPoints += 1;

    // Good Two: Two of Clubs (2c)
    const playerHasGoodTwo = playerCaptured.some(s => { const p = parseFile(s); return p.rank === "2" && p.suit === "c"; });
    const botHasGoodTwo = botCaptured.some(s => { const p = parseFile(s); return p.rank === "2" && p.suit === "c"; });
    if (playerHasGoodTwo) playerPoints += 1;
    else if (botHasGoodTwo) botPoints += 1;

    const lines = [
        "GAME OVER — Final counts & points:",
        `Player captured cards: ${playerCards}`,
        `Bot captured cards: ${botCards}`,
        `Player clubs: ${playerClubs}  | Bot clubs: ${botClubs}`,
        `Player points: ${playerPoints}`,
        `Bot points: ${botPoints}`,
        "",
        "Breakdown:",
        `- 2 points for most cards`,
        `- 1 point for most clubs`,
        `- 1 point for Good Ten (♦10)`,
        `- 1 point for Good Two (♣2)`
    ];
    window.alert(lines.join("\n"));
    const playagain = document.getElementById("playAgain");
    const home = document.getElementById("home");
    playagain.style.display = "block";
    home.style.display = "block";
    const overlaySelectors = ['.table', '.backs', '.pile', '.player', '.onepile'];
    overlaySelectors.forEach(sel => {
        document.querySelectorAll(sel).forEach(el => {
        // hide and disable pointer events to let clicks fall through to options
        el.style.display = 'none';
        el.style.pointerEvents = 'none';
        });
    });
}

// refill rules: only when hand is empty; never refill if deck empty
function refillIfNeeded() {
    if (cardsLeft.length === 0) return;
    if (inv.length === 0) {
        const take = Math.min(4, cardsLeft.length);
        if (take > 0) {
            const newp = drawCards(take);
            inv = inv.concat(newp);
            renderPlayerHand();
        }
    }
    if (botsCards.length === 0) {
        const take = Math.min(4, cardsLeft.length);
        if (take > 0) {
            const newb = drawCards(take);
            botsCards = botsCards.concat(newb);
            renderBotBacks();
        }
    }
}

// check game end; if deck empty and both hands empty, last capturer gets table cards, then show scores
function checkGameEnd() {
    if (gameEnded) return;
    const tableLive = Array.from(document.querySelectorAll(".cardOnTable")).filter(el => el.src && el.src.trim() !== "");
    const tableEmpty = tableLive.length === 0;
    if (cardsLeft.length === 0 && inv.length === 0 && botsCards.length === 0) {
        // if cards left on table, assign to last capturer (fade them then record immediately)
        if (!tableEmpty && lastCapturer) {
            // capture visually: fade then record
            fadeAndRecord(lastCapturer, tableLive).then(() => {
                gameEnded = true;
                computeAndShowScores();
            });
        } else {
            gameEnded = true;
            computeAndShowScores();
        }
    }
}

// ----------------- initial deal -----------------
(function initialDeal(){
    inv = drawCards(4);
    renderPlayerHand();

    const tablePlaceholders = document.querySelectorAll(".cardOnTable");
    const initialTable = drawCards(4);
    for (let i = 0; i < tablePlaceholders.length; i++) {
        safeSetSrc(tablePlaceholders[i], initialTable[i] || "");
    }

    botsCards = drawCards(4);
    renderBotBacks();
})();

// ----------------- player click handling -----------------
// NOTE: match slot -> inv by filename to avoid index desync
cardsOfPlayer.forEach((slot) => {
    slot.addEventListener("click", (ev) => {
        if (!canPlay) return;
        const src = slot.src;
        if (!src) return; // empty slot
        // find matching index in inv by filename
        const slotFile = String(src).split("/").pop();
        const invIndex = inv.findIndex(s => String(s).split("/").pop() === slotFile);
        if (invIndex === -1) return;

        canPlay = false;

        // snapshot table BEFORE play
        const tableBefore = Array.from(document.querySelectorAll(".cardOnTable")).filter(el => el.src);

        // remove from inv and clear slot
        const playedSrc = inv.splice(invIndex, 1)[0];
        slot.src = "";

        if (!playedSrc) { canPlay = true; return; }

        // put a face-up card on table
        const tableCardImg = document.createElement("img");
        tableCardImg.src = playedSrc;
        tableCardImg.classList.add("cardOnTable");
        table.appendChild(tableCardImg);

        const rank = getCardRank(playedSrc);

        // PLAYER CAPTURE LOGIC (now fades then removes)
        if (rank === "J") {
            const targets = tableBefore.filter(c => {
                const r = getCardRank(c.src); return r !== "Q" && r !== "K";
            });
            if (targets.length > 0) {
                // fade & record captured targets + the played card, then continue
                fadeAndRecord("player", targets.concat([tableCardImg])).then(() => {
                    cardOnTable = document.querySelectorAll(".cardOnTable");
                    refillIfNeeded();
                    checkGameEnd();
                    setTimeout(botMove, 300);
                });
            } else {
                // no capture -> jack stays, proceed
                cardOnTable = document.querySelectorAll(".cardOnTable");
                refillIfNeeded();
                checkGameEnd();
                setTimeout(botMove, 300);
            }
            return;
        }

        if (rank === "Q") {
            const target = tableBefore.find(c => getCardRank(c.src) === "Q");
            if (target) {
                fadeAndRecord("player", [target, tableCardImg]).then(() => {
                    cardOnTable = document.querySelectorAll(".cardOnTable");
                    refillIfNeeded();
                    checkGameEnd();
                    setTimeout(botMove, 300);
                });
            } else {
                cardOnTable = document.querySelectorAll(".cardOnTable");
                refillIfNeeded();
                checkGameEnd();
                setTimeout(botMove, 300);
            }
            return;
        }

        if (rank === "K") {
            const target = tableBefore.find(c => getCardRank(c.src) === "K");
            if (target) {
                fadeAndRecord("player", [target, tableCardImg]).then(() => {
                    cardOnTable = document.querySelectorAll(".cardOnTable");
                    refillIfNeeded();
                    checkGameEnd();
                    setTimeout(botMove, 300);
                });
            } else {
                cardOnTable = document.querySelectorAll(".cardOnTable");
                refillIfNeeded();
                checkGameEnd();
                setTimeout(botMove, 300);
            }
            return;
        }

        if (["1","2","3","4","5","6","7","8","9","t"].includes(rank)) {
            const playedVal = (rank === "t") ? 10 : parseInt(rank, 10);
            const captureSet = findBestCaptureSet(playedVal, tableBefore);
            if (captureSet && captureSet.length > 0) {
                fadeAndRecord("player", captureSet.concat([tableCardImg])).then(() => {
                    cardOnTable = document.querySelectorAll(".cardOnTable");
                    refillIfNeeded();
                    checkGameEnd();
                    setTimeout(botMove, 300);
                });
            } else {
                cardOnTable = document.querySelectorAll(".cardOnTable");
                refillIfNeeded();
                checkGameEnd();
                setTimeout(botMove, 300);
            }
            return;
        }

        // fallback
        cardOnTable = document.querySelectorAll(".cardOnTable");
        refillIfNeeded();
        checkGameEnd();
        setTimeout(botMove, 300);
    });
});

// ----------------- botMove (robust with fade) -----------------
function botMove() {
    // if no bot cards left, try refill
    if (botsCards.length === 0) {
        refillIfNeeded();
        if (botsCards.length === 0) { canPlay = true; checkGameEnd(); return; }
    }

    // pick random index from bot's data array and remove it immediately
    const botIdx = Math.floor(Math.random() * botsCards.length);
    const playedSrc = botsCards.splice(botIdx, 1)[0];

    if (!playedSrc) { canPlay = true; checkGameEnd(); return; }

    // remove one back image from the displayed bot hand (keep visuals synced)
    const backEls = Array.from(document.querySelectorAll(".botcard"));
    if (backEls[botIdx]) backEls[botIdx].remove();
    botcards = document.querySelectorAll(".botcard");

    // compute table snapshot BEFORE placing bot's new card
    const tableBefore = Array.from(document.querySelectorAll(".cardOnTable")).filter(el => el.src);

    // create a new face-up img for the table (do not reuse back)
    const tableCardImg = document.createElement("img");
    tableCardImg.src = playedSrc;
    tableCardImg.classList.add("cardOnTable");
    table.appendChild(tableCardImg);

    const rank = getCardRank(playedSrc);

    // lock player while bot acts
    canPlay = false;

    // determine what will be captured (based on tableBefore)
    let willCapture = false;
    let captureTargets = [];

    if (rank === "J") {
        captureTargets = tableBefore.filter(c => {
            const r = getCardRank(c.src); return r !== "Q" && r !== "K";
        });
        willCapture = captureTargets.length > 0;
    } else if (rank === "Q") {
        const t = tableBefore.find(c => getCardRank(c.src) === "Q");
        if (t) { captureTargets = [t]; willCapture = true; }
    } else if (rank === "K") {
        const t = tableBefore.find(c => getCardRank(c.src) === "K");
        if (t) { captureTargets = [t]; willCapture = true; }
    } else {
        const playedVal = (rank === "t") ? 10 : parseInt(rank, 10);
        const set = findBestCaptureSet(playedVal, tableBefore);
        if (set && set.length > 0) { captureTargets = set; willCapture = true; }
    }

    if (willCapture) {
        // show card for 1s, then fade & capture everything (including placed card)
        setTimeout(() => {
            fadeAndRecord("bot", captureTargets.concat([tableCardImg])).then(() => {
                cardOnTable = document.querySelectorAll(".cardOnTable");
                refillIfNeeded();
                checkGameEnd();
                canPlay = true;
            });
        }, 1000);
    } else {
        // no capture: leave card on table and immediately unlock player
        cardOnTable = document.querySelectorAll(".cardOnTable");
        refillIfNeeded();
        checkGameEnd();
        canPlay = true;
    }
}