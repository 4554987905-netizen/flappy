const game = document.getElementById("game");
const bird = document.getElementById("bird");
const scoreElement = document.getElementById("score");
const message = document.getElementById("message");
const startButton = document.getElementById("startButton");
const ground = document.getElementById("ground");
const flash = document.getElementById("flash");
const muteBtn = document.getElementById("muteBtn");
const fullscreenBtn = document.getElementById("fullscreenBtn");
const menuBest = document.getElementById("menuBest");
const activeBuffsContainer = document.getElementById("activeBuffs");

// Configurações Dinâmicas
let birdY = window.innerHeight * 0.45;
let velocity = 0;
const gravity = 0.38;
const jump = -7.2;

let pipes = [];
let items = [];
let score = 0;
let highScore = Number(localStorage.getItem("flappyHighScore")) || 0;
let playing = false;
let animation;
let frame = 0;
let gameSpeed = 3.2;
let groundPos = 0;
let isMuted = false;

// Estado dos Buffs
const SHIELD_DURATION = 6000;
const DOUBLE_DURATION = 8000;
let shieldEndTime = 0;
let doubleEndTime = 0;

const birdWidth = 40;
const birdHeight = 30;
const pipeWidth = 75;
const groundHeight = 45;

function getBirdX() {
    return Math.min(Math.max(window.innerWidth * 0.18, 70), 220);
}

let birdX = getBirdX();
bird.style.left = birdX + "px";

function getBaseGap() {
    return Math.min(Math.max(window.innerHeight * 0.27, 155), 210);
}

let currentGap = getBaseGap();
menuBest.textContent = highScore;

window.addEventListener("resize", () => {
    birdX = getBirdX();
    bird.style.left = birdX + "px";
});

fullscreenBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
    } else {
        document.exitFullscreen().catch(() => {});
    }
});

// --- SISTEMA DE ÁUDIO ---
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx;

function playSound(type) {
    if (isMuted) return;
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === "suspended") audioCtx.resume();

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    const now = audioCtx.currentTime;

    if (type === "flap") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.1);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.1);
    } else if (type === "score") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(587.33, now);
        osc.frequency.setValueAtTime(880, now + 0.07);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
        osc.start(now);
        osc.stop(now + 0.2);
    } else if (type === "coin") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(987.77, now);
        osc.frequency.setValueAtTime(1318.51, now + 0.06);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
        osc.start(now);
        osc.stop(now + 0.25);
    } else if (type === "powerup") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.setValueAtTime(659.25, now + 0.07);
        osc.frequency.setValueAtTime(880, now + 0.14);
        osc.frequency.setValueAtTime(1174.66, now + 0.21);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);
        osc.start(now);
        osc.stop(now + 0.35);
    } else if (type === "hit") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(45, now + 0.25);
        gain.gain.setValueAtTime(0.25, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
        osc.start(now);
        osc.stop(now + 0.25);
    }
}

muteBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    isMuted = !isMuted;
    muteBtn.textContent = isMuted ? "🔇" : "🔊";
});

// --- GERENCIAMENTO DE BUFFS ---
function activateBuff(type) {
    const now = performance.now();
    playSound("powerup");

    if (type === "shield") {
        shieldEndTime = now + SHIELD_DURATION;
        showFloatingText("INVENCÍVEL!", "#38bdf8");
    } else if (type === "double") {
        doubleEndTime = now + DOUBLE_DURATION;
        showFloatingText("PONTOS 2X!", "#c084fc");
    }
}

function updateBuffsUI() {
    const now = performance.now();
    const shieldRemaining = Math.max(0, shieldEndTime - now);
    const doubleRemaining = Math.max(0, doubleEndTime - now);

    if (shieldRemaining > 0) {
        bird.classList.add("has-shield");
        if (shieldRemaining < 1500) {
            bird.classList.add("shield-ending");
        } else {
            bird.classList.remove("shield-ending");
        }
    } else {
        bird.classList.remove("has-shield", "shield-ending");
    }

    if (doubleRemaining > 0) {
        bird.classList.add("has-double");
        scoreElement.classList.add("double-active");
    } else {
        bird.classList.remove("has-double");
        scoreElement.classList.remove("double-active");
    }

    let html = "";
    if (shieldRemaining > 0) {
        const pct = (shieldRemaining / SHIELD_DURATION) * 100;
        const sec = (shieldRemaining / 1000).toFixed(1);
        html += `
            <div class="buff-badge shield">
                <div class="buff-header"><span>🛡️ Escudo</span><span>${sec}s</span></div>
                <div class="buff-bar-bg"><div class="buff-bar-fill" style="width:${pct}%"></div></div>
            </div>
        `;
    }
    if (doubleRemaining > 0) {
        const pct = (doubleRemaining / DOUBLE_DURATION) * 100;
        const sec = (doubleRemaining / 1000).toFixed(1);
        html += `
            <div class="buff-badge double">
                <div class="buff-header"><span>⚡ Pontos 2x</span><span>${sec}s</span></div>
                <div class="buff-bar-bg"><div class="buff-bar-fill" style="width:${pct}%"></div></div>
            </div>
        `;
    }
    activeBuffsContainer.innerHTML = html;
}

function showFloatingText(text, color = "#ffd43b") {
    const el = document.createElement("div");
    el.className = "floating-text";
    el.textContent = text;
    el.style.color = color;
    el.style.left = (birdX + 10) + "px";
    el.style.top = (birdY - 15) + "px";
    game.appendChild(el);
    setTimeout(() => el.remove(), 800);
}

// --- INICIAR JOGO ---
function startGame() {
    cancelAnimationFrame(animation);

    pipes.forEach(p => {
        p.top.remove();
        p.bottom.remove();
    });
    items.forEach(item => item.el.remove());

    pipes = [];
    items = [];
    score = 0;
    frame = 0;
    shieldEndTime = 0;
    doubleEndTime = 0;
    birdX = getBirdX();
    birdY = game.clientHeight * 0.42;
    velocity = 0;
    gameSpeed = 3.2;
    currentGap = getBaseGap();
    playing = true;

    scoreElement.textContent = "0";
    message.style.display = "none";
    game.className = "sky-day";
    activeBuffsContainer.innerHTML = "";
    bird.className = "";

    bird.style.left = birdX + "px";
    bird.style.top = birdY + "px";
    bird.style.transform = "rotate(0deg)";

    flap();
    createPipe();
    gameLoop();
}

// --- PULO E PARTÍCULAS ---
function flap() {
    if (!playing) return;
    velocity = jump;
    playSound("flap");
    spawnParticles();
}

function spawnParticles() {
    for (let i = 0; i < 4; i++) {
        const p = document.createElement("div");
        p.className = "particle";
        p.style.left = (birdX + 5) + "px";
        p.style.top = (birdY + 16 + (Math.random() * 12 - 6)) + "px";
        game.appendChild(p);
        setTimeout(() => p.remove(), 450);
    }
}

// --- CRIAÇÃO DE CANOS (FIXOS E MÓVEIS), MOEDAS E BUFFS ---
function createPipe() {
    const gameHeight = game.clientHeight;
    const minHeight = 70;
    const maxHeight = gameHeight - currentGap - groundHeight - minHeight;

    const topHeight = Math.floor(Math.random() * (maxHeight - minHeight) + minHeight);
    const bottomHeight = gameHeight - topHeight - currentGap - groundHeight;

    // Canos móveis começam a partir de 5 pontos e aumentam a frequência
    const movingChance = score < 5 ? 0 : Math.min(0.35 + (score - 5) * 0.015, 0.75);
    const isMoving = Math.random() < movingChance;

    const top = document.createElement("div");
    const bottom = document.createElement("div");

    top.className = isMoving ? "pipe top moving" : "pipe top";
    bottom.className = isMoving ? "pipe bottom moving" : "pipe bottom";

    top.style.height = topHeight + "px";
    bottom.style.height = bottomHeight + "px";

    const startX = game.clientWidth;
    top.style.left = startX + "px";
    bottom.style.left = startX + "px";

    game.appendChild(top);
    game.appendChild(bottom);

    const moveSpeedY = isMoving ? (1.1 + Math.min(score * 0.025, 1.4)) : 0;
    const moveDirY = Math.random() < 0.5 ? 1 : -1;

    const pipeObj = {
        top,
        bottom,
        x: startX,
        scored: false,
        topHeight,
        gap: currentGap,
        isMoving,
        vy: moveSpeedY * moveDirY,
        minY: minHeight,
        maxY: maxHeight,
        linkedItem: null
    };

    // Chance de gerar coletável no vão (50% no total)
    const roll = Math.random();
    if (roll < 0.50) {
        let itemType = "coin";
        let label = "★";

        if (roll < 0.13) {
            itemType = "shield";
            label = "🛡️";
        } else if (roll < 0.26) {
            itemType = "double";
            label = "2X";
        }

        const itemEl = document.createElement("div");
        itemEl.className = `collectible ${itemType === "coin" ? "coin" : "buff-" + itemType}`;
        itemEl.textContent = label;

        const itemY = topHeight + (currentGap / 2) - 17;
        const itemX = startX + (pipeWidth / 2) - 17;

        itemEl.style.left = itemX + "px";
        itemEl.style.top = itemY + "px";
        game.appendChild(itemEl);

        const itemObj = {
            el: itemEl,
            type: itemType,
            x: itemX,
            y: itemY,
            collected: false
        };

        items.push(itemObj);
        pipeObj.linkedItem = itemObj;
    }

    pipes.push(pipeObj);
}

// --- PONTUAÇÃO E CICLO ---
function updateEnvironment() {
    if (score >= 30) {
        game.className = "sky-night";
    } else if (score >= 12) {
        game.className = "sky-sunset";
    }

    gameSpeed = Math.min(3.2 + score * 0.045, 5.5);
    const baseGap = getBaseGap();
    currentGap = Math.max(baseGap - score * 0.5, 135);
}

function addScore(basePoints, soundType = "score") {
    const isDouble = performance.now() < doubleEndTime;
    const finalPoints = isDouble ? basePoints * 2 : basePoints;

    score += finalPoints;
    scoreElement.textContent = score;
    playSound(soundType);

    if (isDouble || basePoints > 1) {
        showFloatingText(`+${finalPoints}`, isDouble ? "#e9d5ff" : "#ffd43b");
    }

    scoreElement.classList.remove("bump");
    void scoreElement.offsetWidth;
    scoreElement.classList.add("bump");

    updateEnvironment();
}

// --- LOOP PRINCIPAL ---
function gameLoop() {
    if (!playing) return;

    frame++;
    const now = performance.now();
    const isInvincible = now < shieldEndTime;
    const gameHeight = game.clientHeight;

    updateBuffsUI();

    // Mover chão
    groundPos -= gameSpeed;
    ground.style.backgroundPositionX = groundPos + "px";

    // Física do pássaro
    velocity += gravity;
    birdY += velocity;
    bird.style.top = birdY + "px";

    let rotation = Math.min(Math.max(velocity * 4.2, -25), 75);
    bird.style.transform = `rotate(${rotation}deg)`;

    // Limites do mapa
    if (birdY < 0) {
        birdY = 0;
        velocity = 0;
    }
    if (birdY + birdHeight > gameHeight - groundHeight) {
        triggerGameOver();
        return;
    }

    // Espaçamento entre canos
    const pipeSpacing = 320;
    const lastPipe = pipes[pipes.length - 1];
    if (!lastPipe || game.clientWidth - lastPipe.x >= pipeSpacing) {
        createPipe();
    }

    // Hitbox justa
    const birdLeft = birdX + 6;
    const birdRight = birdX + birdWidth - 6;
    const birdTop = birdY + 4;
    const birdBottom = birdY + birdHeight - 4;

    // Movimentar e checar canos (Horizontal + Vertical nos móveis)
    for (let i = pipes.length - 1; i >= 0; i--) {
        const pipe = pipes[i];
        pipe.x -= gameSpeed;

        if (pipe.isMoving) {
            pipe.topHeight += pipe.vy;

            if (pipe.topHeight <= pipe.minY) {
                pipe.topHeight = pipe.minY;
                pipe.vy *= -1;
            } else if (pipe.topHeight >= pipe.maxY) {
                pipe.topHeight = pipe.maxY;
                pipe.vy *= -1;
            }

            const newBottomHeight = gameHeight - pipe.topHeight - pipe.gap - groundHeight;
            pipe.top.style.height = pipe.topHeight + "px";
            pipe.bottom.style.height = newBottomHeight + "px";

            if (pipe.linkedItem && !pipe.linkedItem.collected) {
                pipe.linkedItem.y = pipe.topHeight + (pipe.gap / 2) - 17;
                pipe.linkedItem.el.style.top = pipe.linkedItem.y + "px";
            }
        }

        pipe.top.style.left = pipe.x + "px";
        pipe.bottom.style.left = pipe.x + "px";

        if (!pipe.scored && pipe.x + pipeWidth < birdX) {
            pipe.scored = true;
            addScore(1, "score");
        }

        const hitHorizontal = birdRight > pipe.x && birdLeft < pipe.x + pipeWidth;
        const hitVertical = birdTop < pipe.topHeight || birdBottom > pipe.topHeight + pipe.gap;

        if (hitHorizontal && hitVertical) {
            if (isInvincible) {
                pipe.top.classList.add("phased");
                pipe.bottom.classList.add("phased");
            } else {
                triggerGameOver();
                return;
            }
        }

        if (pipe.x < -pipeWidth - 30) {
            pipe.top.remove();
            pipe.bottom.remove();
            pipes.splice(i, 1);
        }
    }

    // Movimentar e checar coletáveis (Moedas e Buffs)
    for (let i = items.length - 1; i >= 0; i--) {
        const item = items[i];
        item.x -= gameSpeed;
        item.el.style.left = item.x + "px";

        if (!item.collected) {
            const hitItem =
                birdRight > item.x &&
                birdLeft < item.x + 34 &&
                birdBottom > item.y &&
                birdTop < item.y + 34;

            if (hitItem) {
                item.collected = true;
                item.el.remove();

                if (item.type === "coin") {
                    addScore(3, "coin");
                } else {
                    activateBuff(item.type);
                }
            }
        }

        if (item.x < -50) {
            item.el.remove();
            items.splice(i, 1);
        }
    }

    animation = requestAnimationFrame(gameLoop);
}

// --- GAME OVER ---
function getMedal(pts) {
    if (pts >= 60) return { icon: "💎", name: "Platina", bg: "#a5f3fc" };
    if (pts >= 30) return { icon: "🥇", name: "Ouro", bg: "#fde047" };
    if (pts >= 15) return { icon: "🥈", name: "Prata", bg: "#e2e8f0" };
    if (pts >= 5)  return { icon: "🥉", name: "Bronze", bg: "#fdba74" };
    return { icon: "🥚", name: "Iniciante", bg: "#f1f5f9" };
}

function triggerGameOver() {
    playing = false;
    cancelAnimationFrame(animation);
    playSound("hit");

    activeBuffsContainer.innerHTML = "";
    bird.className = "";
    scoreElement.classList.remove("double-active");

    flash.classList.remove("flash-active");
    void flash.offsetWidth;
    flash.classList.add("flash-active");

    game.classList.remove("shake");
    void game.offsetWidth;
    game.classList.add("shake");

    let isNewRecord = false;
    if (score > highScore) {
        highScore = score;
        localStorage.setItem("flappyHighScore", highScore);
        isNewRecord = true;
    }

    const medal = getMedal(score);

    setTimeout(() => {
        message.style.display = "flex";
        message.innerHTML = `
            <h2>GAME OVER</h2>
            <div class="score-card">
                <div class="medal-box">
                    <div class="medal" style="background: ${medal.bg}">${medal.icon}</div>
                    <small><strong>${medal.name}</strong></small>
                </div>
                <div class="stats-box">
                    <div>PONTOS <span>${score}</span></div>
                    <div>
                        RECORDE ${isNewRecord ? '<b class="new-record">NOVO!</b>' : ''}
                        <span>${highScore}</span>
                    </div>
                </div>
            </div>
            <button id="restartButton" class="btn-play">JOGAR NOVAMENTE</button>
        `;

        document.getElementById("restartButton").addEventListener("click", startGame);
    }, 300);
}

// --- CONTROLES ---
document.addEventListener("keydown", (event) => {
    if (event.code === "Space" || event.code === "ArrowUp") {
        event.preventDefault();
        if (!playing && message.style.display !== "none") {
            startGame();
        } else {
            flap();
        }
    }
});

game.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button")) return;
    if (playing) {
        flap();
    }
});

startButton.addEventListener("click", startGame);