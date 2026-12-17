/*
 * Bundled from stackedlol/ascii-sharks (MIT License, Copyright (c) 2026 drewdi)
 * Low-power adaptation: maxDpr=1, focused 28 FPS, unfocused 6 FPS, hidden 0 FPS.
 */
(function () {
  'use strict';
// --- math.ts ---
let _rngState = 0;
let _useSeededRng = false;
function setSeededRng(seed) {
    if (typeof seed === 'number' && Number.isFinite(seed)) {
        _rngState = (seed >>> 0) || 1;
        _useSeededRng = true;
    } else {
        _useSeededRng = false;
    }
}
function rng() {
    if (!_useSeededRng) return Math.random();
    let t = _rngState += 0x6D2B79F5;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const TAU = Math.PI * 2;
const clamp = (v, lo, hi)=>v < lo ? lo : v > hi ? hi : v;
const rand = (lo, hi)=>lo + rng() * (hi - lo);
const randInt = (lo, hi)=>Math.floor(rand(lo, hi + 1));
function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
}
function angleDiff(a, b) {
    let d = (b - a) % TAU;
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    return d;
}
function hash3(x, y, z) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1442695041);
    h = Math.imul(h ^ h >>> 13, 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
}
const K1 = 1 / 260;
const K2 = 1 / 310;
const K3 = 1 / 190;
const CURRENT_SCALE = 3400;
function current(x, y, t, out) {
    const a = x * K1 + t * 0.07;
    const b = y * K2 - t * 0.05;
    const c = (x + y) * K3 + t * 0.11;
    out.x = (-K2 * Math.sin(a) * Math.sin(b) + 0.5 * K3 * Math.cos(c)) * CURRENT_SCALE;
    out.y = (-K1 * Math.cos(a) * Math.cos(b) - 0.5 * K3 * Math.cos(c)) * CURRENT_SCALE;
    return out;
}


// --- species.ts ---
const SPECIES = [
    {
        name: "sardine",
        cruise: 36,
        maxSpeed: 64,
        minSpeed: 18,
        weight: 3,
        schoolSize: [
            18,
            28
        ],
        spacing: [
            1.8,
            1.1
        ],
        align: 1.6,
        cohesion: 1.6,
        jitter: 40,
        mill: 70,
        verticalDrag: 0.5
    },
    {
        name: "anchovy",
        cruise: 46,
        maxSpeed: 78,
        minSpeed: 22,
        weight: 3,
        schoolSize: [
            20,
            32
        ],
        spacing: [
            1.5,
            1
        ],
        align: 3.2,
        cohesion: 0.45,
        jitter: 30,
        mill: 0,
        verticalDrag: 1.4
    },
    {
        name: "silverside",
        cruise: 40,
        maxSpeed: 70,
        minSpeed: 20,
        weight: 3,
        schoolSize: [
            12,
            20
        ],
        spacing: [
            2,
            1.1
        ],
        align: 2.4,
        cohesion: 1.1,
        jitter: 35,
        mill: 0,
        verticalDrag: 1.6
    },
    {
        name: "mackerel",
        cruise: 32,
        maxSpeed: 60,
        minSpeed: 16,
        weight: 2,
        schoolSize: [
            5,
            9
        ],
        spacing: [
            2.6,
            1.3
        ],
        align: 2,
        cohesion: 0.9,
        jitter: 25,
        mill: 0,
        verticalDrag: 2
    },
    {
        name: "goby",
        cruise: 26,
        maxSpeed: 56,
        minSpeed: 10,
        weight: 1,
        schoolSize: [
            8,
            12
        ],
        spacing: [
            1.4,
            1.1
        ],
        align: 0.35,
        cohesion: 1.4,
        jitter: 110,
        mill: 0,
        verticalDrag: 0.3
    }
];
const TOTAL_WEIGHT = SPECIES.reduce((sum, s)=>sum + s.weight, 0);
function pickSpecies() {
    let r = rng() * TOTAL_WEIGHT;
    for(let i = 0; i < SPECIES.length; i++){
        r -= SPECIES[i].weight;
        if (r <= 0) return i;
    }
    return 0;
}


// --- life.ts ---
const GLIDER = [
    ".O.",
    "..O",
    "OOO"
];
const LWSS = [
    ".O..O",
    "O....",
    "O...O",
    "OOOO."
];
const flipH = (p)=>p.map((row)=>[
            ...row
        ].reverse().join(""));
const flipV = (p)=>[
        ...p
    ].reverse();
class Life {
    cols = 0;
    rows = 0;
    cells = new Uint8Array(0);
    age = new Uint8Array(0);
    next = new Uint8Array(0);
    rate = 12;
    sowing = false;
    sowAbove = 0.6;
    sowChance = 0.05;
    generation = 0;
    acc = 0;
    seed;
    constructor(seed = ()=>{}){
        this.seed = seed;
    }
    resize(cols, rows) {
        this.cols = cols;
        this.rows = rows;
        this.cells = new Uint8Array(cols * rows);
        this.age = new Uint8Array(cols * rows);
        this.next = new Uint8Array(cols * rows);
        this.reset();
    }
    reset() {
        this.cells.fill(0);
        this.age.fill(0);
        this.generation = 0;
        this.acc = 0;
        this.seed(this);
    }
    set(c, r) {
        if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return;
        this.cells[r * this.cols + c] = 1;
        this.age[r * this.cols + c] = 0;
    }
    put(pattern, col, row) {
        for(let r = 0; r < pattern.length; r++){
            for(let c = 0; c < pattern[r].length; c++){
                if (pattern[r][c] === "O") this.set(col + c, row + r);
            }
        }
    }
    soup(c0, r0, c1, r1, density) {
        for(let r = Math.floor(r0); r < r1; r++){
            for(let c = Math.floor(c0); c < c1; c++){
                if (rng() < density) this.set(c, r);
            }
        }
    }
    population() {
        let n = 0;
        for(let i = 0; i < this.cells.length; i++)n += this.cells[i];
        return n;
    }
    step(dt, occupied, field) {
        this.acc += dt;
        const period = 1 / this.rate;
        if (this.acc < period) return;
        this.acc = Math.min(this.acc - period, period);
        const { cols, rows, cells, next, age } = this;
        for(let r = 0; r < rows; r++){
            const up = r > 0;
            const down = r < rows - 1;
            for(let c = 0; c < cols; c++){
                const i = r * cols + c;
                const left = c > 0;
                const right = c < cols - 1;
                let n = 0;
                if (up) {
                    n += cells[i - cols];
                    if (left) n += cells[i - cols - 1];
                    if (right) n += cells[i - cols + 1];
                }
                if (left) n += cells[i - 1];
                if (right) n += cells[i + 1];
                if (down) {
                    n += cells[i + cols];
                    if (left) n += cells[i + cols - 1];
                    if (right) n += cells[i + cols + 1];
                }
                next[i] = n === 3 || n === 2 && cells[i] === 1 ? 1 : 0;
            }
        }
        if (occupied) {
            for(let i = 0; i < next.length; i++)if (occupied[i]) next[i] = 0;
        }
        if (this.sowing && field) {
            for(let i = 0; i < next.length; i++){
                if (!next[i] && field[i] > this.sowAbove && !(occupied && occupied[i]) && rng() < this.sowChance) {
                    next[i] = 1;
                    cells[i] = 0;
                }
            }
        }
        for(let i = 0; i < next.length; i++)age[i] = next[i] ? cells[i] ? Math.min(255, age[i] + 1) : 0 : 0;
        this.cells = next;
        this.next = cells;
        this.generation++;
    }
}


// --- world.ts ---


const SHARK_NODES = 20;
const DEFAULT_SHARKS = [
    {
        kind: "classic",
        size: 1
    },
    {
        kind: "classic",
        size: 0.7
    },
    {
        kind: "classic",
        size: 0.84
    },
    {
        kind: "classic",
        size: 0.77
    }
];
const FISH_SEPARATION_K = 420;
const FISH_ALIGN_K = 1.4;
const FISH_COHESION_K = 1;
const FISH_FLEE_K = 1100;
const BLIND_COS = -0.6;
class World {
    sharkSpecs;
    fishCount;
    clearCentre;
    contain;
    width = 0;
    height = 0;
    time = 0;
    fish = [];
    sharks = [];
    events = [];
    pointer = {
        x: 0,
        y: 0,
        active: false
    };
    perception = 60;
    sepX = [];
    sepY = [];
    foreignSep = 40;
    bucketCols = 0;
    bucketRows = 0;
    bucketHead = new Int32Array(0);
    bucketCount = new Uint16Array(0);
    bucketNext = new Int32Array(0);
    lastSpawn = 0;
    tmp = {
        x: 0,
        y: 0
    };
    constructor(sharkSpecs = DEFAULT_SHARKS, fishCount, clearCentre = true, contain = false){
        this.sharkSpecs = sharkSpecs;
        this.fishCount = fishCount;
        this.clearCentre = clearCentre;
        this.contain = contain;
    }
    insetFor(length) {
        return length * 0.3;
    }
    fitInFrame(nodes, inset) {
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        for(let k = 0; k < SHARK_NODES; k++){
            const x = nodes[k * 2];
            const y = nodes[k * 2 + 1];
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
        }
        const sx = minX < inset ? inset - minX : maxX > this.width - inset ? this.width - inset - maxX : 0;
        const sy = minY < inset ? inset - minY : maxY > this.height - inset ? this.height - inset - maxY : 0;
        if (sx === 0 && sy === 0) return;
        for(let k = 0; k < SHARK_NODES; k++){
            nodes[k * 2] += sx;
            nodes[k * 2 + 1] += sy;
        }
    }
    resize(width, height, cellW, cellH) {
        const first = this.width === 0;
        this.width = width;
        this.height = height;
        this.sepX = SPECIES.map((sp)=>sp.spacing[0] * cellW);
        this.sepY = SPECIES.map((sp)=>sp.spacing[1] * cellH);
        this.perception = Math.max(cellH * 3, cellW * 5.5);
        this.foreignSep = cellW * 3;
        if (first || this.fish.length === 0) {
            this.seed();
            return;
        }
        for (const f of this.fish){
            f.x = clamp(f.x, 0, width);
            f.y = clamp(f.y, 0, height);
        }
    }
    seed() {
        const { width: W, height: H } = this;
        const minSide = Math.min(W, H);
        const baseLength = clamp(minSide * 0.44, 170, 430);
        const sharkCount = this.sharkSpecs.length;
        this.sharks = [];
        for(let i = 0; i < sharkCount; i++){
            const { kind, size } = this.sharkSpecs[i];
            const length = baseLength * size;
            const inset = this.insetFor(length);
            const orbitRadius = this.contain ? Math.max(minSide * 0.1, Math.min(minSide * rand(0.28, 0.4), H / 2 - inset - length * 0.1, (W / 2 - inset) / (W / minSide * 0.9))) : minSide * rand(0.28, 0.4);
            const a = i / sharkCount * TAU + rand(-0.4, 0.4);
            const orbitDir = i % 2 === 0 ? 1 : -1;
            const x = W / 2 + Math.cos(a) * orbitRadius * (W / minSide) * 0.9;
            const y = H / 2 + Math.sin(a) * orbitRadius;
            const heading = a + orbitDir * Math.PI / 2;
            const nodes = new Float32Array(SHARK_NODES * 2);
            const seg = length / (SHARK_NODES - 1);
            for(let n = 0; n < SHARK_NODES; n++){
                nodes[n * 2] = x - Math.cos(heading) * seg * n;
                nodes[n * 2 + 1] = y - Math.sin(heading) * seg * n;
            }
            if (this.contain) this.fitInFrame(nodes, inset);
            this.sharks.push({
                id: i + 1,
                kind,
                length,
                nodes,
                heading,
                speed: 30,
                phase: rand(0, TAU),
                turn: 0,
                hunger: rand(0.25, 0.75),
                wander: 0,
                orbitDir,
                orbitRadius,
                target: null,
                retargetAt: 0,
                depth: clamp(size, 0, 1)
            });
        }
        this.sharks.sort((a, b)=>a.length - b.length);
        const total = this.fishCount ?? clamp(Math.round(W * H / 4400), 85, 340);
        this.fish = [];
        while(this.fish.length < total){
            const species = pickSpecies();
            const sp = SPECIES[species];
            const size = Math.min(randInt(sp.schoolSize[0], sp.schoolSize[1]), total - this.fish.length);
            const millDir = rng() < 0.5 ? 1 : -1;
            const cx = rand(W * 0.06, W * 0.94);
            const cy = rand(H * 0.08, H * 0.92);
            const dir = (rng() < 0.5 ? 0 : Math.PI) + rand(-0.5, 0.5);
            for(let k = 0; k < size; k++){
                this.fish.push({
                    x: cx + rand(-1, 1) * this.sepX[species] * Math.sqrt(size),
                    y: cy + rand(-1, 1) * this.sepY[species] * Math.sqrt(size) * 0.6,
                    vx: Math.cos(dir) * sp.cruise,
                    vy: Math.sin(dir) * sp.cruise,
                    species,
                    alarm: 0,
                    alive: true,
                    respawnAt: 0,
                    phase: rand(0, TAU),
                    turn: 0,
                    depth: rand(0.55, 1),
                    millDir
                });
            }
        }
        this.bucketNext = new Int32Array(this.fish.length);
    }
    splash(x, y) {
        this.events.push({
            kind: "splash",
            x,
            y
        });
        const r = 240;
        for (const f of this.fish){
            if (!f.alive) continue;
            const dx = f.x - x;
            const dy = f.y - y;
            const d = Math.hypot(dx, dy);
            if (d > r || d < 1e-3) continue;
            const k = (1 - d / r) * 260;
            f.vx += dx / d * k;
            f.vy += dy / d * k;
            f.alarm = 1;
        }
    }
    step(dt) {
        this.time += dt;
        this.rebuildHash();
        this.stepFish(dt);
        this.stepSharks(dt);
        this.respawn();
    }
    rebuildHash() {
        const size = this.perception;
        const pad = 2;
        this.bucketCols = Math.ceil(this.width / size) + pad * 2;
        this.bucketRows = Math.ceil(this.height / size) + pad * 2;
        const n = this.bucketCols * this.bucketRows;
        if (this.bucketHead.length !== n) {
            this.bucketHead = new Int32Array(n);
            this.bucketCount = new Uint16Array(n);
        }
        this.bucketHead.fill(-1);
        this.bucketCount.fill(0);
        if (this.bucketNext.length !== this.fish.length) {
            this.bucketNext = new Int32Array(this.fish.length);
        }
        for(let i = 0; i < this.fish.length; i++){
            const f = this.fish[i];
            if (!f.alive) continue;
            const b = this.bucketOf(f.x, f.y);
            this.bucketNext[i] = this.bucketHead[b];
            this.bucketHead[b] = i;
            this.bucketCount[b]++;
        }
    }
    bucketOf(x, y) {
        const size = this.perception;
        const c = clamp(Math.floor(x / size) + 2, 0, this.bucketCols - 1);
        const r = clamp(Math.floor(y / size) + 2, 0, this.bucketRows - 1);
        return r * this.bucketCols + c;
    }
    stepFish(dt) {
        const { fish, sharks, pointer, width: W, height: H, time } = this;
        const R = this.perception;
        const R2 = R * R;
        const foreignSep = this.foreignSep;
        const size = this.perception;
        const cols = this.bucketCols;
        const rows = this.bucketRows;
        const head = this.bucketHead;
        const next = this.bucketNext;
        const cur = this.tmp;
        const calmDecay = Math.exp(-dt * 0.7);
        const contagion = Math.min(1, dt * 6);
        for(let i = 0; i < fish.length; i++){
            const f = fish[i];
            if (!f.alive) continue;
            const sp = SPECIES[f.species];
            const spread = 1 + 1.8 * f.alarm;
            const sepX = this.sepX[f.species] * spread;
            const sepY = this.sepY[f.species] * spread;
            const speed = Math.hypot(f.vx, f.vy) || 1;
            const hx = f.vx / speed;
            const hy = f.vy / speed;
            let ax = 0;
            let ay = 0;
            let sx = 0;
            let sy = 0;
            let avx = 0;
            let avy = 0;
            let cx = 0;
            let cy = 0;
            let n = 0;
            let neighbourAlarm = 0;
            const bc = clamp(Math.floor(f.x / size) + 2, 0, cols - 1);
            const br = clamp(Math.floor(f.y / size) + 2, 0, rows - 1);
            for(let r = Math.max(0, br - 1); r <= Math.min(rows - 1, br + 1); r++){
                for(let c = Math.max(0, bc - 1); c <= Math.min(cols - 1, bc + 1); c++){
                    let j = head[r * cols + c];
                    while(j !== -1){
                        if (j !== i) {
                            const o = fish[j];
                            const dx = o.x - f.x;
                            const dy = o.y - f.y;
                            const d2 = dx * dx + dy * dy;
                            if (d2 < R2 && d2 > 1e-6) {
                                const d = Math.sqrt(d2);
                                if ((dx * hx + dy * hy) / d > BLIND_COS) {
                                    const qx = dx / sepX;
                                    const qy = dy / sepY;
                                    const q2 = qx * qx + qy * qy;
                                    if (q2 < 1) {
                                        const q = Math.sqrt(q2) || 1e-3;
                                        const k = (1 - q) / q;
                                        sx -= qx * k;
                                        sy -= qy * k;
                                    }
                                    if (o.species === f.species) {
                                        avx += o.vx;
                                        avy += o.vy;
                                        cx += dx;
                                        cy += dy;
                                        n++;
                                    } else if (d < foreignSep) {
                                        const k = (1 - d / foreignSep) / d * 0.6;
                                        sx -= dx * k;
                                        sy -= dy * k;
                                    }
                                    if (o.alarm > neighbourAlarm) neighbourAlarm = o.alarm;
                                }
                            }
                        }
                        j = next[j];
                    }
                }
            }
            ax += sx * FISH_SEPARATION_K;
            ay += sy * FISH_SEPARATION_K;
            if (n > 0) {
                const alignK = FISH_ALIGN_K * sp.align;
                const cohesionK = FISH_COHESION_K * sp.cohesion * (1 - 0.8 * f.alarm);
                ax += (avx / n - f.vx) * alignK + cx / n * cohesionK;
                ay += (avy / n - f.vy) * alignK + cy / n * cohesionK;
                if (sp.mill > 0) {
                    const cl = Math.hypot(cx, cy) || 1;
                    ax += -cy / cl * f.millDir * sp.mill * (1 - f.alarm);
                    ay += cx / cl * f.millDir * sp.mill * (1 - f.alarm);
                }
            }
            let fear = 0;
            for (const sh of sharks){
                const fearR = sh.length * 0.6 + 60;
                let best = Infinity;
                let bx = 0;
                let by = 0;
                for(let k = 0; k <= 12; k += 3){
                    const nx = sh.nodes[k * 2];
                    const ny = sh.nodes[k * 2 + 1];
                    const d2 = (f.x - nx) ** 2 + (f.y - ny) ** 2;
                    if (d2 < best) {
                        best = d2;
                        bx = nx;
                        by = ny;
                    }
                }
                const d = Math.sqrt(best);
                if (d >= fearR || d < 1e-3) continue;
                let w = 1 - d / fearR;
                w *= w;
                const awayX = (f.x - bx) / d;
                const awayY = (f.y - by) / d;
                const shx = Math.cos(sh.heading);
                const shy = Math.sin(sh.heading);
                const side = shx * (f.y - sh.nodes[1]) - shy * (f.x - sh.nodes[0]) >= 0 ? 1 : -1;
                ax += (awayX * 0.7 - shy * side * 0.9) * FISH_FLEE_K * w;
                ay += (awayY * 0.7 + shx * side * 0.9) * FISH_FLEE_K * w;
                fear = Math.max(fear, Math.sqrt(w));
            }
            if (pointer.active) {
                const pr = 130;
                const dx = f.x - pointer.x;
                const dy = f.y - pointer.y;
                const d = Math.hypot(dx, dy);
                if (d < pr && d > 1e-3) {
                    const w = (1 - d / pr) ** 2;
                    ax += dx / d * FISH_FLEE_K * w;
                    ay += dy / d * FISH_FLEE_K * w;
                    fear = Math.max(fear, Math.sqrt(w) * 0.8);
                }
            }
            let alarm = Math.max(f.alarm * calmDecay, fear);
            const relayed = neighbourAlarm * 0.86;
            if (relayed > alarm) alarm += (relayed - alarm) * contagion;
            f.alarm = alarm;
            const m = 36;
            if (f.x < m) ax += (m - f.x) * 7;
            else if (f.x > W - m) ax -= (f.x - (W - m)) * 7;
            if (f.y < m) ay += (m - f.y) * 7;
            else if (f.y > H - m) ay -= (f.y - (H - m)) * 7;
            current(f.x, f.y, time, cur);
            ax += cur.x * 0.5 + (rng() - 0.5) * sp.jitter;
            ay += cur.y * 0.5 + (rng() - 0.5) * sp.jitter;
            ay -= f.vy * sp.verticalDrag * (1 - 0.7 * f.alarm);
            const preferred = sp.cruise * (1 + 1.3 * f.alarm);
            ax += (preferred - speed) * hx * 1.6;
            ay += (preferred - speed) * hy * 1.6;
            const before = Math.atan2(f.vy, f.vx);
            f.vx += ax * dt;
            f.vy += ay * dt;
            const maxSpeed = sp.maxSpeed * (1 + 1.8 * f.alarm);
            const s = Math.hypot(f.vx, f.vy);
            if (s > maxSpeed) {
                f.vx *= maxSpeed / s;
                f.vy *= maxSpeed / s;
            } else if (s < sp.minSpeed && s > 1e-3) {
                f.vx *= sp.minSpeed / s;
                f.vy *= sp.minSpeed / s;
            }
            f.turn += (angleDiff(before, Math.atan2(f.vy, f.vx)) / dt - f.turn) * Math.min(1, dt * 8);
            f.phase += dt * (7 + Math.hypot(f.vx, f.vy) * 0.12);
            f.x = clamp(f.x + f.vx * dt, -60, W + 60);
            f.y = clamp(f.y + f.vy * dt, -60, H + 60);
        }
    }
    stepSharks(dt) {
        const { sharks, width: W, height: H, time } = this;
        const minSide = Math.min(W, H);
        const cxW = W / 2;
        const cyW = H / 2;
        for (const sh of sharks){
            const L = sh.length;
            const nodes = sh.nodes;
            const hx = nodes[0];
            const hy = nodes[1];
            sh.hunger = Math.min(1, sh.hunger + dt * 0.03);
            let dx = Math.cos(sh.heading);
            let dy = Math.sin(sh.heading);
            sh.wander = clamp(sh.wander + (rng() - 0.5) * dt * 3.2, -1.1, 1.1);
            dx += Math.cos(sh.heading + sh.wander) * 0.45;
            dy += Math.sin(sh.heading + sh.wander) * 0.45;
            if (time >= sh.retargetAt) {
                sh.target = this.findPrey(sh);
                sh.retargetAt = time + 0.45;
            }
            const t = sh.target;
            let hunting = false;
            let closing = 0;
            if (t && t.alive && sh.hunger > 0.3) {
                const tx = t.x + t.vx * 0.35 - hx;
                const ty = t.y + t.vy * 0.35 - hy;
                const d = Math.hypot(tx, ty) || 1;
                const w = 1.4 + 2.6 * sh.hunger;
                dx += tx / d * w;
                dy += ty / d * w;
                hunting = true;
                closing = clamp(1 - d / (L * 0.9), 0, 1);
            } else {
                const rx = (hx - cxW) / (W / minSide);
                const ry = hy - cyW;
                const r = Math.hypot(rx, ry) || 1;
                const radius = sh.orbitRadius * (1 + 0.15 * Math.sin(time * 0.05 + sh.id));
                const radial = clamp((radius - r) / radius, -1, 1);
                dx += (-ry / r * sh.orbitDir + rx / r * radial * 0.9) * 0.55;
                dy += (rx / r * sh.orbitDir + ry / r * radial * 0.9) * 0.55;
            }
            for (const other of sharks){
                if (other === sh) continue;
                for(let k = 0; k < SHARK_NODES; k += 4){
                    const ox = hx - other.nodes[k * 2];
                    const oy = hy - other.nodes[k * 2 + 1];
                    const d = Math.hypot(ox, oy);
                    const range = (L + other.length) * 0.45;
                    if (d < range && d > 1e-3) {
                        const w = (1 - d / range) * 3;
                        dx += ox / d * w;
                        dy += oy / d * w;
                    }
                }
            }
            const ex = (hx - cxW) / (W * 0.3);
            const ey = (hy - cyW) / (H * 0.16);
            const e2 = ex * ex + ey * ey;
            if (this.clearCentre && e2 < 1) {
                const e = Math.sqrt(e2) || 1e-3;
                const w = (1 - e) * (hunting ? 1 : 2.5);
                dx += ex / e * w;
                dy += ey / e * w;
            }
            const inset = this.insetFor(L);
            if (this.contain) {
                const band = L * 0.65;
                let minX = hx;
                let maxX = hx;
                let minY = hy;
                let maxY = hy;
                for(let k = 1; k < SHARK_NODES; k++){
                    const x = nodes[k * 2];
                    const y = nodes[k * 2 + 1];
                    if (x < minX) minX = x;
                    else if (x > maxX) maxX = x;
                    if (y < minY) minY = y;
                    else if (y > maxY) maxY = y;
                }
                let px = 0;
                let py = 0;
                if (minX - inset < band) px += 1 - (minX - inset) / band;
                if (W - inset - maxX < band) px -= 1 - (W - inset - maxX) / band;
                if (minY - inset < band) py += 1 - (minY - inset) / band;
                if (H - inset - maxY < band) py -= 1 - (H - inset - maxY) / band;
                const m = Math.hypot(px, py);
                if (m > 1e-3) {
                    const w = Math.sqrt(Math.min(1, m)) * 8;
                    dx += px / m * w;
                    dy += py / m * w;
                }
            } else {
                const over = Math.max(-hx, hx - W, -hy, hy - H);
                if (over > -L * 0.05) {
                    const w = clamp((over + L * 0.05) / (L * 0.35), 0, 1) * 3.5;
                    const toX = cxW - hx;
                    const toY = cyW - hy;
                    const d = Math.hypot(toX, toY) || 1;
                    dx += toX / d * w;
                    dy += toY / d * w;
                }
            }
            const desired = Math.atan2(dy, dx);
            const agility = Math.min(hunting ? 1.7 + closing : 0.8, sh.speed / (L * 0.22));
            const maxTurn = agility * dt;
            const turned = clamp(angleDiff(sh.heading, desired), -maxTurn, maxTurn);
            sh.heading += turned;
            sh.turn += (turned / dt - sh.turn) * Math.min(1, dt * 3);
            const cruise = 30 + L * 0.04;
            const targetSpeed = hunting ? cruise * (1.45 + closing * 1.5) : cruise;
            sh.speed += (targetSpeed - sh.speed) * Math.min(1, dt * 1.1);
            sh.phase += dt * (2 + sh.speed / 24);
            nodes[0] += Math.cos(sh.heading) * sh.speed * dt;
            nodes[1] += Math.sin(sh.heading) * sh.speed * dt;
            if (this.contain) {
                nodes[0] = clamp(nodes[0], inset, W - inset);
                nodes[1] = clamp(nodes[1], inset, H - inset);
            }
            const seg = L / (SHARK_NODES - 1);
            const maxBend = 0.16;
            let prevAngle = sh.heading + Math.PI;
            for(let k = 1; k < SHARK_NODES; k++){
                const px = nodes[(k - 1) * 2];
                const py = nodes[(k - 1) * 2 + 1];
                let angle = Math.atan2(nodes[k * 2 + 1] - py, nodes[k * 2] - px);
                angle = prevAngle + clamp(angleDiff(prevAngle, angle), -maxBend, maxBend);
                nodes[k * 2] = px + Math.cos(angle) * seg;
                nodes[k * 2 + 1] = py + Math.sin(angle) * seg;
                prevAngle = angle;
            }
            if (this.contain) this.fitInFrame(nodes, inset);
            if (sh.hunger > 0.15) {
                const mouthR = L * 0.05 + 8;
                const mx = nodes[0];
                const my = nodes[1];
                for (const f of this.fish){
                    if (!f.alive) continue;
                    if ((f.x - mx) ** 2 + (f.y - my) ** 2 < mouthR * mouthR) {
                        f.alive = false;
                        f.respawnAt = time + rand(3, 8);
                        sh.hunger = Math.max(0, sh.hunger - 0.16);
                        this.events.push({
                            kind: "eat",
                            x: f.x,
                            y: f.y
                        });
                    }
                }
            }
        }
    }
    findPrey(sh) {
        const range = sh.length * 0.9 + 160;
        const hx = sh.nodes[0];
        const hy = sh.nodes[1];
        const fx = Math.cos(sh.heading);
        const fy = Math.sin(sh.heading);
        const inset = this.contain ? this.insetFor(sh.length) : 0;
        let best = null;
        let bestScore = Infinity;
        let currentScore = Infinity;
        for (const f of this.fish){
            if (!f.alive) continue;
            if (inset && (f.x < inset || f.x > this.width - inset || f.y < inset || f.y > this.height - inset)) continue;
            const dx = f.x - hx;
            const dy = f.y - hy;
            const d = Math.hypot(dx, dy);
            if (d > range || d < 1e-3) continue;
            const cos = (dx * fx + dy * fy) / d;
            if (cos < 0.2) continue;
            const crowd = this.bucketCount[this.bucketOf(f.x, f.y)];
            const score = d * (1 + (1 - cos) * 0.8) * (1 + crowd * 0.07);
            if (score < bestScore) {
                bestScore = score;
                best = f;
            }
            if (f === sh.target) currentScore = score;
        }
        if (sh.target && currentScore < bestScore * 1.3) return sh.target;
        return best;
    }
    respawn() {
        const { time, width: W, height: H } = this;
        const due = [];
        for (const f of this.fish)if (!f.alive && f.respawnAt <= time) due.push(f);
        if (due.length === 0) return;
        if (due.length < 6 && time - this.lastSpawn < 9) return;
        this.lastSpawn = time;
        const side = randInt(0, 3);
        const along = rand(0.15, 0.85);
        const x = side === 0 ? -20 : side === 1 ? W + 20 : along * W;
        const y = side === 2 ? -20 : side === 3 ? H + 20 : along * H;
        const inward = Math.atan2(H / 2 - y, W / 2 - x) + rand(-0.5, 0.5);
        const species = pickSpecies();
        const sp = SPECIES[species];
        const millDir = rng() < 0.5 ? 1 : -1;
        for (const f of due.slice(0, sp.schoolSize[1])){
            f.alive = true;
            f.species = species;
            f.alarm = 0;
            f.turn = 0;
            f.millDir = millDir;
            f.x = x + rand(-1, 1) * this.perception;
            f.y = y + rand(-1, 1) * this.perception;
            f.vx = Math.cos(inward) * sp.cruise * 1.4;
            f.vy = Math.sin(inward) * sp.cruise * 1.4;
        }
    }
}


// --- renderer.ts ---


const ALPHA_LEVELS = 6;
const FISH_ALPHAS = [
    0.28,
    0.42,
    0.58,
    0.74,
    0.9
];
const DOT_RGB = [
    [
        48,
        52,
        235
    ],
    [
        52,
        205,
        60
    ],
    [
        228,
        50,
        44
    ],
    [
        190,
        212,
        255
    ],
    [
        110,
        230,
        255
    ]
];
const DOT_BASE_ALPHA = [
    1,
    1,
    1,
    1,
    1
];
const WAKE = DOT_RGB.length - 1;
const ACCENTS = [
    "#e0892c",
    "#e03a32",
    "#b44ae0",
    "#33c8cc",
    "#3cb54a",
    "#3150e8",
    "#d9c14a"
];
const PAPER = [
    247,
    246,
    243
];
const INK = [
    35,
    35,
    35
];
const PALETTES = {
    dark: {
        bg: "#000",
        grid: "rgba(255,255,255,0.055)",
        fish: [
            230,
            238,
            255
        ],
        wake: [
            110,
            230,
            255
        ],
        wakeAlpha: 1,
        heatHot: [
            255,
            120,
            60
        ],
        heatCool: [
            220,
            40,
            40
        ],
        glyphLit: "#0e0f13",
        glyphShadow: "#1b1d24",
        eye: "#9aa0ad",
        fleck: "#ffffff",
        spot: "#f2f6ff",
        mouth: "#c9d2e6",
        accents: ACCENTS,
        tone: (level, tr, tg, tb)=>`rgb(${Math.min(255, Math.round(level * tr))},${Math.min(255, Math.round(level * tg))},${Math.min(255, Math.round(level * tb + 4))})`,
        line: "rgba(235,230,219,0.75)"
    },
    light: {
        bg: "#fafafa",
        grid: "rgba(35,35,35,0.042)",
        fish: [
            92,
            98,
            108
        ],
        wake: [
            106,
            122,
            138
        ],
        wakeAlpha: 0.28,
        heatHot: [
            190,
            115,
            82
        ],
        heatCool: [
            132,
            136,
            146
        ],
        glyphLit: "#ffffff",
        glyphShadow: "#f3f4f6",
        eye: "#475569",
        fleck: "#ffffff",
        spot: "#ffffff",
        mouth: "#ffffff",
        accents: [
            "#d98c3f",
            "#d45b55",
            "#a764c9",
            "#41adb3",
            "#54a65e",
            "#5270cc",
            "#c9b24e"
        ],
        tone: (level, tr, tg, tb)=>{
            const k = clamp(level / 255, 0, 1);
            const ch = (i, t)=>Math.max(82, Math.min(242, Math.round((98 + (220 - 98) * k) * (1 + (t - 1) * 0.55))));
            return `rgb(${ch(0, tr)},${ch(1, tg)},${ch(2, tb)})`;
        },
        line: "rgba(71,85,105,0.65)"
    }
};
const SKIN_RAMP = ":;t%SX8#@";
const FIN_GLYPHS = "%;tS:";
const RIDGE_GLYPHS = "@8%";
const EDGE_HEAVY = ":;";
const EDGE_LIGHT = ".',`";
const FLAG_BODY = 1;
const FLAG_EDGE = 2;
const FLAG_FIN = 3;
const FLAG_RIDGE = 4;
const FLAG_EYE = 5;
const FLAG_MARK = 6;
const MARK_GLYPHS = "#%@";
const FLAG_SPOT = 7;
const FLAG_FLECK = 8;
const FLAG_MOUTH = 9;
const SPOT_GLYPHS = "oo°";
const FLECK_GLYPHS = "·°·";
const SUBSAMPLES = [
    0.25,
    0.3,
    0.75,
    0.3,
    0.25,
    0.72,
    0.75,
    0.72
];
function classicHalfWidth(s) {
    if (s < 0.13) return 0.09 * Math.pow(Math.sin(s / 0.13 * Math.PI / 2), 0.95);
    if (s < 0.3) return 0.09 + 0.016 * smoothstep(0.13, 0.3, s);
    if (s < 0.84) return 0.019 + 0.087 * Math.pow(1 - (s - 0.3) / 0.54, 1.25);
    const k = (s - 0.84) / 0.16;
    return 0.019 * (1 - k) + 0.012 * Math.sin(k * Math.PI);
}
const WHALE_OUTLINE = [
    [
        0,
        0.074
    ],
    [
        0.025,
        0.1
    ],
    [
        0.06,
        0.115
    ],
    [
        0.12,
        0.125
    ],
    [
        0.22,
        0.128
    ],
    [
        0.35,
        0.118
    ],
    [
        0.5,
        0.096
    ],
    [
        0.62,
        0.074
    ],
    [
        0.74,
        0.05
    ],
    [
        0.82,
        0.032
    ],
    [
        0.88,
        0.024
    ],
    [
        1,
        0.012
    ]
];
function whaleHalfWidth(s) {
    for(let i = 1; i < WHALE_OUTLINE.length; i++){
        const [s1, w1] = WHALE_OUTLINE[i];
        if (s > s1) continue;
        const [s0, w0] = WHALE_OUTLINE[i - 1];
        return w0 + (w1 - w0) * smoothstep(s0, s1, s);
    }
    return WHALE_OUTLINE[WHALE_OUTLINE.length - 1][1];
}
function inLobe(s, r, lobe) {
    if (r < 0 || r > lobe.tipR) return false;
    const k = r / lobe.tipR;
    const lead = lobe.lead + (lobe.tipS - lobe.lead) * k;
    const trail = lobe.trail + (lobe.tipS - lobe.trail) * k * k;
    return s >= lead && s <= trail;
}
const SHAPES = {
    classic: {
        halfWidth: classicHalfWidth,
        pectoral: [
            0.15,
            0.43,
            0.55,
            0.26
        ],
        falcate: true,
        pelvic: [
            0.57,
            0.65,
            0.69,
            0.085
        ],
        caudal: 0.085,
        dorsal: [
            0.33,
            0.47
        ],
        secondDorsal: [
            0.71,
            0.76
        ],
        eye: [
            0.1,
            0.14
        ],
        gills: [
            0.19,
            0.29
        ],
        tint: [
            0.92,
            0.97,
            1.05
        ]
    },
    hammerhead: {
        halfWidth: (s)=>{
            if (s < 0.06) return 0.045;
            if (s < 0.3) return 0.045 + 0.061 * smoothstep(0.06, 0.3, s);
            return classicHalfWidth(s) * 0.92;
        },
        head: {
            span: 0.17,
            sweep: 0.035,
            depth: 0.09,
            notch: 0
        },
        pectoral: [
            0.17,
            0.4,
            0.5,
            0.22
        ],
        falcate: true,
        pelvic: [
            0.56,
            0.63,
            0.67,
            0.075
        ],
        caudal: 0.11,
        dorsal: [
            0.28,
            0.44
        ],
        secondDorsal: [
            0.7,
            0.74
        ],
        eye: null,
        gills: [
            0.16,
            0.26
        ],
        tint: [
            0.8,
            0.9,
            1.16
        ]
    },
    tiger: {
        halfWidth: (s)=>{
            if (s < 0.13) return 0.1 * Math.pow(Math.sin(s / 0.13 * Math.PI / 2), 0.45);
            if (s < 0.3) return 0.1 + 0.014 * smoothstep(0.13, 0.3, s);
            if (s < 0.84) return 0.019 + 0.095 * Math.pow(1 - (s - 0.3) / 0.54, 1.2);
            const k = (s - 0.84) / 0.16;
            return 0.019 * (1 - k) + 0.012 * Math.sin(k * Math.PI);
        },
        pectoral: [
            0.15,
            0.42,
            0.53,
            0.25
        ],
        falcate: true,
        pelvic: [
            0.57,
            0.65,
            0.69,
            0.085
        ],
        caudal: 0.095,
        dorsal: [
            0.33,
            0.46
        ],
        secondDorsal: [
            0.71,
            0.75
        ],
        eye: [
            0.08,
            0.12
        ],
        gills: [
            0.19,
            0.28
        ],
        tint: [
            1.02,
            0.95,
            0.84
        ]
    },
    zebra: {
        halfWidth: (s)=>{
            if (s < 0.1) return 0.075 * Math.pow(Math.sin(s / 0.1 * Math.PI / 2), 0.7);
            if (s < 0.28) return 0.075 + 0.025 * smoothstep(0.1, 0.28, s);
            if (s < 0.55) return 0.022 + 0.078 * Math.pow(1 - (s - 0.28) / 0.27, 1.1);
            const k = (s - 0.55) / 0.45;
            return 0.022 * (1 - k * k) + 0.012 * Math.sin(k * Math.PI);
        },
        pectoral: [
            0.12,
            0.3,
            0.36,
            0.19
        ],
        falcate: false,
        pelvic: [
            0.42,
            0.48,
            0.51,
            0.065
        ],
        caudal: 0,
        dorsal: [
            0.36,
            0.44
        ],
        secondDorsal: [
            0.49,
            0.53
        ],
        eye: [
            0.06,
            0.09
        ],
        gills: [
            0.13,
            0.2
        ],
        tint: [
            1.08,
            0.97,
            0.74
        ]
    },
    greathammer: {
        halfWidth: (s)=>{
            if (s < 0.05) return 0.04;
            if (s < 0.3) return 0.04 + 0.07 * smoothstep(0.05, 0.3, s);
            return classicHalfWidth(s) * 0.95;
        },
        head: {
            span: 0.21,
            sweep: 0.006,
            depth: 0.085,
            notch: 0.014
        },
        pectoral: [
            0.16,
            0.38,
            0.49,
            0.24
        ],
        falcate: true,
        pelvic: [
            0.55,
            0.62,
            0.67,
            0.085
        ],
        caudal: 0.13,
        dorsal: [
            0.24,
            0.45
        ],
        secondDorsal: [
            0.68,
            0.74
        ],
        eye: null,
        gills: [
            0.15,
            0.25
        ],
        tint: [
            0.86,
            0.93,
            1.02
        ]
    },
    mako: {
        halfWidth: (s)=>{
            if (s < 0.17) return 0.088 * Math.pow(Math.sin(s / 0.17 * Math.PI / 2), 1.5);
            if (s < 0.32) return 0.088 + 0.012 * smoothstep(0.17, 0.32, s);
            if (s < 0.86) return 0.014 + 0.086 * Math.pow(1 - (s - 0.32) / 0.54, 1.45);
            const k = (s - 0.86) / 0.14;
            return 0.014 * (1 - k) + 0.01 * Math.sin(k * Math.PI);
        },
        pectoral: [
            0.18,
            0.4,
            0.5,
            0.21
        ],
        falcate: true,
        pelvic: [
            0.58,
            0.64,
            0.68,
            0.06
        ],
        caudal: 0.13,
        dorsal: [
            0.34,
            0.45
        ],
        secondDorsal: [
            0.76,
            0.79
        ],
        eye: [
            0.11,
            0.15
        ],
        gills: [
            0.2,
            0.3
        ],
        tint: [
            0.78,
            0.9,
            1.2
        ]
    },
    thresher: {
        halfWidth: (s)=>{
            if (s < 0.08) return 0.07 * Math.pow(Math.sin(s / 0.08 * Math.PI / 2), 0.75);
            if (s < 0.2) return 0.07 + 0.02 * smoothstep(0.08, 0.2, s);
            if (s < 0.48) return 0.012 + 0.078 * Math.pow(1 - (s - 0.2) / 0.28, 1.3);
            const k = (s - 0.48) / 0.52;
            return 0.012 * (1 - k) + 0.006 * Math.sin(k * Math.PI * 0.9) + 0.002;
        },
        pectoral: [
            0.12,
            0.27,
            0.36,
            0.2
        ],
        falcate: true,
        pelvic: [
            0.37,
            0.41,
            0.44,
            0.045
        ],
        caudal: 0,
        dorsal: [
            0.24,
            0.32
        ],
        secondDorsal: [
            0.45,
            0.47
        ],
        eye: [
            0.05,
            0.1
        ],
        gills: [
            0.11,
            0.18
        ],
        tint: [
            1.0,
            0.9,
            1.08
        ]
    },
    nurse: {
        halfWidth: (s)=>{
            if (s < 0.08) return 0.085 * Math.pow(Math.sin(s / 0.08 * Math.PI / 2), 0.4);
            if (s < 0.3) return 0.085 + 0.02 * smoothstep(0.08, 0.3, s);
            if (s < 0.72) return 0.022 + 0.083 * Math.pow(1 - (s - 0.3) / 0.42, 1.1);
            const k = (s - 0.72) / 0.28;
            return 0.022 * (1 - k * k) + 0.014 * Math.sin(k * Math.PI);
        },
        pectoral: [
            0.16,
            0.34,
            0.4,
            0.17
        ],
        falcate: false,
        pelvic: [
            0.45,
            0.52,
            0.55,
            0.075
        ],
        caudal: 0,
        dorsal: [
            0.5,
            0.58
        ],
        secondDorsal: [
            0.63,
            0.69
        ],
        eye: [
            0.05,
            0.075
        ],
        gills: [
            0.14,
            0.22
        ],
        tint: [
            1.1,
            0.96,
            0.76
        ]
    },
    whale: {
        halfWidth: whaleHalfWidth,
        flatHead: true,
        mouth: 0.024,
        pectoral: [
            0.17,
            0.36,
            0.52,
            0.3
        ],
        falcate: false,
        pelvic: [
            0.6,
            0.68,
            0.74,
            0.07
        ],
        caudal: 0,
        lobes: {
            upper: {
                tipS: 0.99,
                tipR: 0.27,
                lead: 0.85,
                trail: 0.965
            },
            lower: {
                tipS: 0.985,
                tipR: 0.17,
                lead: 0.865,
                trail: 0.96
            }
        },
        dorsal: [
            0.47,
            0.57
        ],
        dorsalAcross: 0.16,
        secondDorsal: [
            0.74,
            0.77
        ],
        eye: [
            0.035,
            0.062
        ],
        eyeAcross: 0.8,
        gills: [
            0.11,
            0.2
        ],
        ridges: true,
        spots: true,
        tint: [
            0.8,
            0.92,
            1.12
        ]
    }
};
const KINDS = Object.keys(SHAPES);
function inTriangle(px, py, ax, ay, bx, by, cx, cy) {
    const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
    const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
    const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
    const neg = d1 < 0 || d2 < 0 || d3 < 0;
    const pos = d1 > 0 || d2 > 0 || d3 > 0;
    return !(neg && pos);
}
function paintGrid(g, W, H, cw, ch, dpr, stroke = "rgba(255,255,255,0.055)") {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.strokeStyle = stroke;
    g.lineWidth = 1;
    g.beginPath();
    for(let c = 0; c <= Math.ceil(W / cw); c++){
        const x = Math.round(c * cw * dpr) + 0.5;
        g.moveTo(x, 0);
        g.lineTo(x, H * dpr);
    }
    for(let r = 0; r <= Math.ceil(H / ch); r++){
        const y = Math.round(r * ch * dpr) + 0.5;
        g.moveTo(0, y);
        g.lineTo(W * dpr, y);
    }
    g.stroke();
}
class AsciiRenderer {
    canvas;
    ctx;
    bg;
    dpr = 1;
    width = 0;
    height = 0;
    cw = 12;
    ch = 18;
    cols = 0;
    rows = 0;
    fontFamily = "ui-monospace, Menlo, monospace";
    palette = PALETTES.dark;
    stage = "full";
    sharkOpacity = 1;
    life = null;
    lifeOpacity = 1;
    dotKind = new Uint8Array(0);
    dotPhase = new Float32Array(0);
    dotFreq = new Float32Array(0);
    energy = new Float32Array(0);
    energyTmp = new Float32Array(0);
    heat = new Float32Array(0);
    bucketOf = new Uint8Array(0);
    bucketOrder = new Int32Array(0);
    bucketCounts = new Int32Array(DOT_RGB.length * ALPHA_LEVELS + 1);
    dotStyles = [];
    sharkFlag = new Uint8Array(0);
    sharkShade = new Float32Array(0);
    sharkKey = new Uint32Array(0);
    sharkDepth = new Float32Array(0);
    sharkKind = new Uint8Array(0);
    sharkShadow = new Uint8Array(0);
    spine = new Float32Array(SHARK_NODES * 2);
    arc = new Float32Array(SHARK_NODES);
    arcTotal = 1;
    shape = SHAPES.classic;
    sharkId = 0;
    finTipLeft = 0;
    finTipRight = 0;
    hitFlag = 0;
    hitShade = 0;
    hitS = 0;
    hitV = 0;
    hitDist = 0;
    fishStamp = new Uint32Array(0);
    frameId = 0;
    fishBuckets = FISH_ALPHAS.map(()=>[]);
    fishStyles = [];
    constructor(canvas){
        this.canvas = canvas;
        const ctx = canvas.getContext("2d", {
            alpha: false
        });
        if (!ctx) throw new Error("2D canvas unavailable");
        this.ctx = ctx;
        this.bg = document.createElement("canvas");
        this.viewX = 0;
        this.viewY = 0;
        this.setTheme("dark");
    }
    setTheme(theme) {
        const p = this.palette = PALETTES[theme];
        this.dotStyles = [];
        for(let c = 0; c < DOT_RGB.length; c++){
            const [r, g, b] = c === WAKE ? p.wake : DOT_RGB[c];
            const base = c === WAKE ? p.wakeAlpha : DOT_BASE_ALPHA[c];
            for(let l = 0; l < ALPHA_LEVELS; l++){
                const a = base * (l + 1) / ALPHA_LEVELS;
                this.dotStyles.push(`rgba(${r},${g},${b},${a.toFixed(3)})`);
            }
        }
        const [fr, fg, fb] = p.fish;
        this.fishStyles = FISH_ALPHAS.map((a)=>`rgba(${fr},${fg},${fb},${a})`);
        if (this.cols > 0) this.paintBackground();
    }
    get cellWidth() {
        return this.cw;
    }
    get cellHeight() {
        return this.ch;
    }
    setFontFamily(family) {
        if (family) this.fontFamily = family;
    }
    resize(width, height, dpr) {
        const prevCols = this.cols;
        const prevRows = this.rows;
        this.width = width;
        this.height = height;
        this.dpr = dpr;
        this.cw = this.fixedCellWidth > 0 ? this.fixedCellWidth : clamp(Math.round(width / 230), 7, 9);
        this.ch = Math.round(this.cw * 1.42);
        this.cols = Math.ceil(width / this.cw);
        this.rows = Math.ceil(height / this.ch);
        this.canvas.width = Math.round(width * dpr);
        this.canvas.height = Math.round(height * dpr);
        this.bg.width = this.canvas.width;
        this.bg.height = this.canvas.height;
        const n = this.cols * this.rows;
        if (this.cols !== prevCols || this.rows !== prevRows) {
            this.dotKind = new Uint8Array(n);
            this.dotPhase = new Float32Array(n);
            this.dotFreq = new Float32Array(n);
            this.energy = new Float32Array(n);
            this.energyTmp = new Float32Array(n);
            this.heat = new Float32Array(n);
            this.bucketOf = new Uint8Array(n);
            this.bucketOrder = new Int32Array(n);
            this.sharkFlag = new Uint8Array(n);
            this.sharkShade = new Float32Array(n);
            this.sharkKey = new Uint32Array(n);
            this.sharkDepth = new Float32Array(n);
            this.sharkKind = new Uint8Array(n);
            this.sharkShadow = new Uint8Array(n);
            this.fishStamp = new Uint32Array(n);
        }
        if (this.life && (this.cols !== prevCols || this.rows !== prevRows)) this.life.resize(this.cols, this.rows);
        for(let i = 0; i < n; i++){
            const col = i % this.cols;
            const row = i / this.cols | 0;
            this.dotKind[i] = 0;
            this.dotPhase[i] = hash3(col, row, 23) * Math.PI * 2;
            this.dotFreq[i] = 0.3 + hash3(col, row, 37) * 1.1;
        }
        this.paintBackground();
    }
    paintBackground() {
        const g = this.bg.getContext("2d");
        if (!g) return;
        const { width: W, height: H, dpr, cw, ch } = this;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.fillStyle = this.palette.bg;
        g.fillRect(0, 0, W, H);
        paintGrid(g, W, H, cw, ch, dpr, this.palette.grid);
    }
    render(world, dt) {
        const { ctx, dpr, cols, ch } = this;
        if (cols === 0) return;
        const t = world.time;
        this.consumeEvents(world);
        if (this.stage === "spine" || this.sharkOpacity <= 0) {
            this.sharkFlag.fill(0);
            this.sharkShadow.fill(0);
        } else {
            this.rasterizeSharks(world.sharks, t);
        }
        this.depositWake(world);
        this.diffuse(dt);
        this.life?.step(dt, this.sharkOpacity > 0.5 ? this.sharkFlag : null, this.energy);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(this.bg, 0, 0);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.markFish(world);
        this.drawDots(t);
        ctx.font = `600 ${Math.round(ch * 0.74)}px ${this.fontFamily}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        this.drawLife();
        this.drawHeat();
        this.drawFish();
        if (this.sharkOpacity > 0) {
            ctx.globalAlpha = this.sharkOpacity;
            if (this.stage === "spine") this.drawSpines(world);
            else this.drawSharks(t);
            ctx.globalAlpha = 1;
        }
    }
    drawLife() {
        const { ctx, life, cols, cw, ch, palette } = this;
        if (!life || this.lifeOpacity <= 0) return;
        const { cells, age } = life;
        ctx.globalAlpha = this.lifeOpacity;
        for(let i = 0; i < cells.length; i++){
            if (!cells[i]) continue;
            const a = age[i];
            const level = a < 2 ? 228 : 228 - 128 * Math.min(1, (a - 2) / 36);
            ctx.fillStyle = palette.tone(level, 1, 1, 1);
            ctx.fillRect(i % cols * cw + 1, (i / cols | 0) * ch + 1, cw - 1, ch - 1);
        }
        ctx.globalAlpha = 1;
    }
    cellIndex(x, y) {
        const c = Math.floor((x - this.viewX) / this.cw);
        const r = Math.floor((y - this.viewY) / this.ch);
        if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return -1;
        return r * this.cols + c;
    }
    stamp(field, x, y, radius, amount) {
        const c0 = Math.floor((x - this.viewX) / this.cw);
        const r0 = Math.floor((y - this.viewY) / this.ch);
        for(let r = r0 - radius; r <= r0 + radius; r++){
            for(let c = c0 - radius; c <= c0 + radius; c++){
                if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) continue;
                const d = Math.hypot(c - c0, (r - r0) * 1.4);
                if (d > radius + 0.5) continue;
                const i = r * this.cols + c;
                field[i] = Math.min(1.6, field[i] + amount * (1 - d / (radius + 1)));
            }
        }
    }
    consumeEvents(world) {
        for (const e of world.events){
            if (e.kind === "eat") {
                this.stamp(this.heat, e.x, e.y, 2, 1);
                this.stamp(this.energy, e.x, e.y, 3, 0.9);
            } else {
                this.stamp(this.energy, e.x, e.y, 6, 1.4);
            }
        }
        world.events.length = 0;
    }
    depositWake(world) {
        const { energy } = this;
        for (const f of world.fish){
            if (!f.alive) continue;
            const i = this.cellIndex(f.x, f.y);
            if (i >= 0) energy[i] = Math.min(1.6, energy[i] + 0.012 + f.alarm * 0.03);
        }
        for (const sh of world.sharks){
            for(let k = SHARK_NODES - 6; k < SHARK_NODES; k++){
                const i = this.cellIndex(sh.nodes[k * 2], sh.nodes[k * 2 + 1]);
                if (i >= 0) energy[i] = Math.min(1.6, energy[i] + 0.05 + sh.speed * 0.0012);
            }
        }
        if (world.pointer.active) {
            this.stamp(energy, world.pointer.x, world.pointer.y, 1, 0.08);
        }
    }
    diffuse(dt) {
        const { cols, rows, energy, energyTmp: tmp, heat } = this;
        const decay = Math.exp(-dt * 1.5);
        for(let r = 0; r < rows; r++){
            for(let c = 0; c < cols; c++){
                const i = r * cols + c;
                const l = c > 0 ? energy[i - 1] : energy[i];
                const rt = c < cols - 1 ? energy[i + 1] : energy[i];
                const u = r > 0 ? energy[i - cols] : energy[i];
                const d = r < rows - 1 ? energy[i + cols] : energy[i];
                tmp[i] = (energy[i] * 4 + l + rt + u + d) * 0.125 * decay;
            }
        }
        this.energy = tmp;
        this.energyTmp = energy;
        const heatDecay = Math.exp(-dt * 2.2);
        for(let i = 0; i < heat.length; i++)heat[i] *= heatDecay;
    }
    sampleShark(px, py, L) {
        const { spine, arc } = this;
        const N = SHARK_NODES;
        let best = Infinity;
        let bestS = 0;
        let bestSign = 1;
        let bestNx = 0;
        let bestNy = 0;
        let ahead = false;
        for(let k = 0; k < N - 1; k++){
            const ax = spine[k * 2];
            const ay = spine[k * 2 + 1];
            const sx = spine[(k + 1) * 2] - ax;
            const sy = spine[(k + 1) * 2 + 1] - ay;
            const len2 = sx * sx + sy * sy || 1;
            const raw = ((px - ax) * sx + (py - ay) * sy) / len2;
            const u = clamp(raw, 0, 1);
            const qx = ax + sx * u;
            const qy = ay + sy * u;
            const d2 = (px - qx) ** 2 + (py - qy) ** 2;
            if (d2 < best) {
                best = d2;
                const len = Math.sqrt(len2);
                bestS = (arc[k] + u * len) / this.arcTotal;
                bestSign = sx * (py - ay) - sy * (px - ax) >= 0 ? 1 : -1;
                bestNx = -sy / len * bestSign;
                bestNy = sx / len * bestSign;
                ahead = k === 0 && raw < 0;
            }
        }
        const a = Math.sqrt(best);
        const s = bestS;
        const u = s * L;
        const shape = this.shape;
        const w = shape.halfWidth(s) * L;
        this.hitDist = a;
        this.hitS = s;
        this.hitV = a * bestSign;
        if (shape.flatHead && ahead) return false;
        const head = this.shape.head;
        if (head && u < L * (head.sweep + head.depth + head.notch)) {
            const span = L * head.span;
            const r = a / span;
            const front = L * head.sweep * r * r + L * head.notch * Math.max(0, 1 - r / 0.14);
            const depth = L * head.depth * (1 - 0.2 * r * r * r * r);
            if (r <= 1 && u >= front && u <= front + depth) {
                this.hitFlag = r > 0.84 ? FLAG_EYE : FLAG_BODY;
                this.hitShade = r > 0.84 ? 0 : 0.62 - 0.2 * r + (u < front + L * 0.012 ? 0.1 : 0);
                return true;
            }
        }
        if (a <= w) {
            const across = a / (w || 1);
            const facing = (bestNx * -0.6 + bestNy * -0.8) * across;
            let shade = 0.58 - across * across * 0.42 + facing * 0.26;
            let flag = FLAG_BODY;
            const spot = shape.spots ? this.spotted(s, a * bestSign, L) : 0;
            if (shape.mouth && s < shape.mouth && across < 0.86) {
                flag = FLAG_MOUTH;
                shade = 0;
            } else if (s > shape.dorsal[0] && s < shape.dorsal[1] && across < (shape.dorsalAcross ?? 0.3)) {
                flag = FLAG_RIDGE;
                shade = 1;
            } else if (s > shape.secondDorsal[0] && s < shape.secondDorsal[1] && across < 0.4) {
                shade = Math.max(shade, 0.82);
            } else if (shape.eye && s > shape.eye[0] && s < shape.eye[1] && across > (shape.eyeAcross ?? 0.6)) {
                flag = FLAG_EYE;
                shade = 0;
            } else if (s > shape.gills[0] && s < shape.gills[1] && across > 0.58) {
                if (Math.floor((s - shape.gills[0]) / (shape.gills[1] - shape.gills[0]) * 5) % 2 === 0) shade *= 0.45;
            } else if (spot) {
                flag = spot;
            } else if (!shape.flatHead && s < 0.05) {
                shade = Math.max(shade, 0.7);
            } else if (shape === SHAPES.zebra && s > 0.08 && s < 0.55 && (across < 0.1 || Math.abs(across - 0.6) < 0.08)) {
                shade = Math.max(shade, 0.8);
            } else if (shape.ridges && s > 0.2 && s < 0.8 && (across < 0.09 || Math.abs(across - 0.5) < 0.07)) {
                shade = Math.min(1, shade + 0.14);
            } else if (this.marked(s, a * bestSign, L, across)) {
                flag = FLAG_MARK;
            }
            this.hitFlag = flag;
            this.hitShade = shade;
            return true;
        }
        const tip = bestSign > 0 ? this.finTipRight : this.finTipLeft;
        const [p0, p1, p2] = shape.pectoral;
        if (inTriangle(u, a, L * p0, 0, L * p1, 0, L * p2, tip) && !(shape.falcate && inTriangle(u, a, L * p1, 0, L * (p1 + (p2 - p1) * 0.33), tip * 0.55, L * p2, tip))) {
            this.hitFlag = shape.spots ? this.spotted(s, a * bestSign, L) || FLAG_FIN : this.marked(s, a * bestSign, L, 0) ? FLAG_MARK : FLAG_FIN;
            this.hitShade = 0.38 + 0.22 * (1 - clamp(a / tip, 0, 1));
            return true;
        }
        const [v0, v1, v2, vr] = shape.pelvic;
        if (inTriangle(u, a, L * v0, 0, L * v1, 0, L * v2, L * vr) || shape.caudal > 0 && inTriangle(u, a, L * 0.86, 0, L * 0.95, 0, L, L * shape.caudal)) {
            this.hitFlag = FLAG_FIN;
            this.hitShade = 0.36;
            return true;
        }
        if (shape.lobes) {
            const lobe = bestSign > 0 ? shape.lobes.upper : shape.lobes.lower;
            if (inLobe(s, a / L, lobe)) {
                this.hitFlag = FLAG_FIN;
                this.hitShade = 0.3 + 0.2 * (1 - a / (L * lobe.tipR));
                return true;
            }
        }
        return false;
    }
    spotted(s, v, L) {
        if (s < 0.03 || s > 0.84) return 0;
        const head = s < 0.2;
        const pu = this.cw * (head ? 1.5 : 1.9);
        const pv = this.ch * (head ? 1.15 : 1.45);
        const gu = s * L / pu;
        const gv = v / pv;
        const cu = Math.floor(gu);
        const cv = Math.floor(gv);
        if (hash3(cu, cv, 29) < 0.14) return 0;
        const du = (gu - cu - 0.25 - 0.5 * hash3(cu, cv, 5)) * pu;
        const dv = (gv - cv - 0.25 - 0.5 * hash3(cu, cv, 17)) * pv;
        const r = head ? 3.2 : 4.1;
        if (du * du + dv * dv >= r * r) return 0;
        return head ? FLAG_FLECK : FLAG_SPOT;
    }
    marked(s, v, L, across) {
        if (this.shape === SHAPES.tiger) {
            if (s < 0.2 || s > 0.9 || across > 0.85) return false;
            const wobble = 0.35 * Math.sin(v / L * 25 + s * 5);
            const bar = Math.sin(s * Math.PI * 2 * 9 + wobble);
            return bar > 0.65 - 0.5 * smoothstep(0.2, 0.42, s) + 0.4 * smoothstep(0.8, 0.9, s);
        }
        if (this.shape === SHAPES.zebra) {
            if (s < 0.07) return false;
            const gu = s * L / (L * 0.06);
            const gv = v / (L * 0.045);
            const cu = Math.floor(gu);
            const cv = Math.floor(gv);
            const jx = hash3(cu, cv, this.sharkId) * 0.5 + 0.25;
            const jy = hash3(cu, cv, this.sharkId + 11) * 0.5 + 0.25;
            return (gu - cu - jx) ** 2 + (gv - cv - jy) ** 2 < 0.08;
        }
        return false;
    }
    rasterizeSharks(sharks, t) {
        const { sharkFlag, sharkShade, sharkKey, sharkDepth, sharkKind, sharkShadow, spine, arc, cw, ch, cols, rows } = this;
        sharkFlag.fill(0);
        sharkShadow.fill(0);
        for (const sh of sharks){
            const L = sh.length;
            const N = SHARK_NODES;
            const n = sh.nodes;
            const swim = clamp(sh.speed / 60, 0.4, 1.4);
            this.shape = SHAPES[sh.kind];
            this.sharkId = sh.id;
            const kindIndex = KINDS.indexOf(sh.kind);
            for(let k = 0; k < N; k++){
                const s = k / (N - 1);
                const a = Math.max(0, k - 1);
                const b = Math.min(N - 1, k + 1);
                let tx = n[a * 2] - n[b * 2];
                let ty = n[a * 2 + 1] - n[b * 2 + 1];
                const tl = Math.hypot(tx, ty) || 1;
                tx /= tl;
                ty /= tl;
                const amp = L * 0.05 * (0.1 + 0.9 * Math.pow(s, 1.8)) * swim;
                const off = amp * Math.sin(sh.phase - s * 5.2);
                spine[k * 2] = n[k * 2] - ty * off;
                spine[k * 2 + 1] = n[k * 2 + 1] + tx * off;
            }
            arc[0] = 0;
            for(let k = 1; k < N; k++){
                arc[k] = arc[k - 1] + Math.hypot(spine[k * 2] - spine[(k - 1) * 2], spine[k * 2 + 1] - spine[(k - 1) * 2 + 1]);
            }
            this.arcTotal = arc[N - 1] || 1;
            const bank = clamp(sh.turn * 0.45, -0.35, 0.35);
            const flex = 1 + 0.06 * Math.sin(sh.phase * 0.5);
            const reachFin = this.shape.pectoral[3];
            this.finTipRight = L * reachFin * flex * (1 - bank);
            this.finTipLeft = L * reachFin * flex * (1 + bank);
            let minX = Infinity;
            let minY = Infinity;
            let maxX = -Infinity;
            let maxY = -Infinity;
            for(let k = 0; k < N; k++){
                minX = Math.min(minX, spine[k * 2]);
                maxX = Math.max(maxX, spine[k * 2]);
                minY = Math.min(minY, spine[k * 2 + 1]);
                maxY = Math.max(maxY, spine[k * 2 + 1]);
            }
            const reach = L * 0.36;
            const vx = this.viewX || 0;
            const vy = this.viewY || 0;
            const c0 = Math.max(0, Math.floor((minX - vx - reach) / cw));
            const c1 = Math.min(cols - 1, Math.floor((maxX - vx + reach) / cw));
            const r0 = Math.max(0, Math.floor((minY - vy - reach) / ch));
            const r1 = Math.min(rows - 1, Math.floor((maxY - vy + reach) / ch));
            if (c0 > c1 || r0 > r1) continue;
            const skipBeyond = reach + Math.hypot(cw, ch);
            const shadowDc = Math.round(L * 0.035 / cw) + 1;
            const shadowDr = Math.round(L * 0.02 / ch) + 1;
            for(let r = r0; r <= r1; r++){
                for(let c = c0; c <= c1; c++){
                    const x = vx + c * cw;
                    const y = vy + r * ch;
                    const centerHit = this.sampleShark(x + cw / 2, y + ch / 2, L);
                    if (!centerHit && this.hitDist > skipBeyond) continue;
                    const flag = this.hitFlag;
                    const shade = this.hitShade;
                    const s = this.hitS;
                    const v = this.hitV;
                    let hits = centerHit ? 1 : 0;
                    for(let k = 0; k < SUBSAMPLES.length; k += 2){
                        if (this.sampleShark(x + SUBSAMPLES[k] * cw, y + SUBSAMPLES[k + 1] * ch, L)) hits++;
                    }
                    if (hits === 0) continue;
                    const coverage = hits / 5;
                    const i = r * cols + c;
                    const key = hash3(Math.round(s * 52), Math.round(v / (cw * 0.9)), sh.id) * 4294967295 >>> 0;
                    sharkKey[i] = key;
                    sharkDepth[i] = sh.depth;
                    sharkKind[i] = kindIndex;
                    if (centerHit && coverage >= 0.6) {
                        sharkFlag[i] = flag;
                        const flicker = (hash3(c, r, Math.floor(t * 6)) - 0.5) * 0.06;
                        sharkShade[i] = clamp(shade + flicker, 0, 1);
                        const sc = c + shadowDc;
                        const sr = r + shadowDr;
                        if (sc < cols && sr < rows) sharkShadow[sr * cols + sc] = 1;
                    } else {
                        sharkFlag[i] = FLAG_EDGE;
                        sharkShade[i] = coverage;
                    }
                }
            }
        }
    }
    drawSharks(t) {
        const { ctx, cols, rows, cw, ch, sharkFlag, sharkShade, sharkKey, sharkDepth, sharkKind, palette, stage } = this;
        const n = cols * rows;
        for(let i = 0; i < n; i++){
            const flag = sharkFlag[i];
            if (!flag) continue;
            const col = i % cols;
            const row = i / cols | 0;
            const x = col * cw;
            const y = row * ch;
            const key = sharkKey[i];
            const shade = sharkShade[i];
            const dim = 0.7 + 0.3 * sharkDepth[i];
            const [tr, tg, tb] = SHAPES[KINDS[sharkKind[i]]].tint;
            const tick = Math.floor(t * 2.4 + key % 997 / 97);
            const roll = hash3(key, tick, 7);
            if (flag === FLAG_EDGE) {
                const set = shade >= 0.5 ? EDGE_HEAVY : EDGE_LIGHT;
                const g = (70 + shade * 80) * dim;
                ctx.fillStyle = stage === "full" && palette.accents.length && roll < 0.07 ? palette.accents[key % palette.accents.length] : palette.tone(g, tr, tg, tb);
                ctx.fillText(set[(key >>> 8) % set.length], x + cw / 2, y + ch / 2 + 1);
                continue;
            }
            let level;
            let glyph;
            if (flag === FLAG_RIDGE) {
                level = 226;
                glyph = RIDGE_GLYPHS[(key >>> 8) % RIDGE_GLYPHS.length];
            } else if (flag === FLAG_EYE) {
                level = 12;
                glyph = "o";
            } else if (flag === FLAG_MARK) {
                level = 24 + shade * 22;
                glyph = MARK_GLYPHS[(key >>> 8) % MARK_GLYPHS.length];
            } else if (flag === FLAG_SPOT || flag === FLAG_FLECK) {
                level = 40 + shade * 130;
                glyph = flag === FLAG_SPOT ? SPOT_GLYPHS[(key >>> 8) % SPOT_GLYPHS.length] : FLECK_GLYPHS[(key >>> 8) % FLECK_GLYPHS.length];
            } else if (flag === FLAG_MOUTH) {
                level = 72;
                glyph = "=";
            } else if (flag === FLAG_FIN) {
                level = 40 + shade * 120;
                glyph = FIN_GLYPHS[(key >>> 8) % FIN_GLYPHS.length];
            } else {
                level = 46 + shade * 160;
                const jitter = (key >>> 4) % 3 - 1;
                glyph = SKIN_RAMP[clamp(Math.floor((1 - shade) * 8.99) + jitter, 0, SKIN_RAMP.length - 1)];
            }
            if (stage === "silhouette") level = 150;
            level *= dim;
            ctx.fillStyle = palette.tone(level, tr, tg, tb);
            ctx.fillRect(x + 1, y + 1, cw - 1, ch - 1);
            if (stage !== "full") continue;
            let color;
            if (flag === FLAG_EYE) color = palette.eye;
            else if (flag === FLAG_MARK) color = palette.tone(70, tr, tg, tb);
            else if (flag === FLAG_SPOT || flag === FLAG_FLECK) color = palette.spot;
            else if (flag === FLAG_MOUTH) color = palette.mouth;
            else if (palette.accents.length && roll < 0.09) color = palette.accents[key % palette.accents.length];
            else if (roll < 0.13) color = palette.fleck;
            else color = shade > 0.55 ? palette.glyphLit : palette.glyphShadow;
            ctx.fillStyle = color;
            ctx.fillText(glyph, x + cw / 2, y + ch / 2 + 1);
        }
    }
    drawSpines(world) {
        const { ctx, palette } = this;
        ctx.strokeStyle = palette.line;
        ctx.fillStyle = palette.line;
        ctx.lineWidth = 1;
        for (const sh of world.sharks){
            const n = sh.nodes;
            ctx.beginPath();
            ctx.moveTo(n[0], n[1]);
            for(let k = 1; k < SHARK_NODES; k++)ctx.lineTo(n[k * 2], n[k * 2 + 1]);
            ctx.stroke();
            for(let k = 0; k < SHARK_NODES; k++)ctx.fillText(k === 0 ? "o" : "+", n[k * 2], n[k * 2 + 1]);
        }
    }
    markFish(world) {
        const { fishStamp, fishBuckets, sharkFlag } = this;
        const frame = ++this.frameId;
        for (const bucket of fishBuckets)bucket.length = 0;
        for(let pass = 0; pass < 2; pass++){
            for (const f of world.fish){
                if (!f.alive || (f.depth > 0.78 ? 0 : 1) !== pass) continue;
                const i = this.cellIndex(f.x, f.y);
                if (i < 0 || fishStamp[i] === frame || sharkFlag[i]) continue;
                fishStamp[i] = frame;
                const glint = clamp(Math.abs(f.turn) / 3.5, 0, 1);
                const v = 0.3 + 0.4 * (f.depth - 0.55) / 0.45 + 0.3 * Math.max(glint, f.alarm);
                fishBuckets[clamp(Math.floor(v * FISH_ALPHAS.length), 0, FISH_ALPHAS.length - 1)].push(i);
            }
        }
    }
    drawFish() {
        const { ctx, cw, ch, cols, fishBuckets } = this;
        for(let b = 0; b < fishBuckets.length; b++){
            const bucket = fishBuckets[b];
            if (!bucket.length) continue;
            ctx.fillStyle = this.fishStyles[b];
            for (const i of bucket){
                ctx.fillText("-", i % cols * cw + cw / 2, (i / cols | 0) * ch + ch / 2 + 1);
            }
        }
    }
    drawHeat() {
        const { ctx, heat, cols, cw, ch, palette } = this;
        for(let i = 0; i < heat.length; i++){
            const h = heat[i];
            if (h < 0.08) continue;
            const col = i % cols;
            const row = i / cols | 0;
            const [r, g, b] = h > 0.5 ? palette.heatHot : palette.heatCool;
            ctx.fillStyle = `rgba(${r},${g},${b},${(h > 0.5 ? h : h * 1.6).toFixed(2)})`;
            ctx.fillText(h > 0.6 ? "*" : "·", col * cw + cw / 2, row * ch + ch / 2 + 1);
        }
    }
    drawDots(t) {
        const { ctx, cols, rows, cw, ch, dotKind, dotPhase, dotFreq, energy, sharkFlag, sharkShadow, fishStamp, frameId } = this;
        const { bucketOf, bucketOrder, bucketCounts } = this;
        const n = cols * rows;
        const SKIP = bucketCounts.length - 1;
        bucketCounts.fill(0);
        for(let i = 0; i < n; i++){
            const e = energy[i];
            const kind = dotKind[i];
            if (sharkFlag[i] || fishStamp[i] === frameId || kind === 0 && e < 0.45) {
                bucketOf[i] = SKIP;
                continue;
            }
            let bucket;
            if (e > 0.45) {
                const level = clamp(Math.floor((e - 0.45) * 5), 0, ALPHA_LEVELS - 1);
                bucket = WAKE * ALPHA_LEVELS + level;
            } else {
                const col = i % cols;
                const row = i / cols | 0;
                const twinkle = 0.5 + 0.5 * Math.sin(t * dotFreq[i] + dotPhase[i]);
                const caustic = 0.85 + 0.15 * Math.sin(col * 0.11 + t * 0.35) * Math.sin(row * 0.17 - t * 0.27);
                let v = clamp((0.55 + 0.45 * twinkle) * caustic + e * 2, 0, 1);
                if (sharkShadow[i]) v *= 0.2;
                bucket = (kind - 1) * ALPHA_LEVELS + clamp(Math.floor(v * ALPHA_LEVELS), 0, ALPHA_LEVELS - 1);
            }
            bucketOf[i] = bucket;
            bucketCounts[bucket]++;
        }
        const starts = new Int32Array(bucketCounts.length);
        for(let b = 1; b < bucketCounts.length; b++)starts[b] = starts[b - 1] + bucketCounts[b - 1];
        const cursor = starts.slice();
        for(let i = 0; i < n; i++){
            const b = bucketOf[i];
            if (b !== SKIP) bucketOrder[cursor[b]++] = i;
        }
        const small = Math.max(2, Math.round(cw * 0.19));
        const large = small + 1;
        for(let b = 0; b < SKIP; b++){
            const count = bucketCounts[b];
            if (!count) continue;
            ctx.fillStyle = this.dotStyles[b];
            const size = b >= WAKE * ALPHA_LEVELS ? large : small;
            const start = starts[b];
            for(let k = start; k < start + count; k++){
                const i = bucketOrder[k];
                const col = i % cols;
                const row = i / cols | 0;
                ctx.fillRect(Math.round(col * cw + cw * 0.66 - size / 2), Math.round(row * ch + ch * 0.64 - size / 2), size, size);
            }
        }
    }
}


// --- engine.ts ---



const STEP = 1 / 60;
const MAX_STEPS = 8;
class OceanEngine {
    canvas;
    world;
    renderer;
    raf = 0;
    last = 0;
    acc = 0;
    visible = true;
    still;
    pointer;
    reducedMotion;
    resizeObserver;
    intersectionObserver;
    disposed = false;
    maxDpr = 1;
    maxFps = 28;
    idleFps = 6;
    windowFocused = typeof document !== "undefined" ? document.hasFocus() : true;
    docHidden = typeof document !== "undefined" ? Boolean(document.hidden) : false;
    lastDraw = 0;
    syncMode = false;
    syncSeed = 0;
    syncEpoch = 0;
    syncStep = 0;
    originX = 0;
    originY = 0;
    fixedViewX = null;
    fixedViewY = null;
    worldWidth = 0;
    worldHeight = 0;
    sharkSpecs = null;
    fishOpt = undefined;
    clearCentreOpt = true;
    containOpt = false;
    constructor(canvas, sharks, options = {}){
        this.canvas = canvas;
        this.sharkSpecs = sharks;
        this.fishOpt = options.fish;
        this.clearCentreOpt = options.clearCentre ?? true;
        this.containOpt = options.contain ?? false;
        this.syncMode = Boolean(options.syncMode && Number.isFinite(options.syncSeed) && Number.isFinite(options.syncEpoch));
        this.syncSeed = options.syncSeed || 0;
        this.syncEpoch = options.syncEpoch || 0;
        this.syncStep = 0;
        this.originX = Number.isFinite(options.originX) ? options.originX : 0;
        this.originY = Number.isFinite(options.originY) ? options.originY : 0;
        this.fixedViewX = typeof options.fixedViewX === "number" && Number.isFinite(options.fixedViewX) ? options.fixedViewX : null;
        this.fixedViewY = typeof options.fixedViewY === "number" && Number.isFinite(options.fixedViewY) ? options.fixedViewY : null;
        this.worldWidth = options.worldWidth || 0;
        this.worldHeight = options.worldHeight || 0;
        if (this.syncMode) setSeededRng(this.syncSeed);
        else setSeededRng(null);
        this.world = new World(sharks, options.fish, this.clearCentreOpt, this.containOpt);
        this.renderer = new AsciiRenderer(canvas);
        this.renderer.setFontFamily(getComputedStyle(canvas).fontFamily);
        this.renderer.setTheme(options.theme ?? "dark");
        this.renderer.stage = options.stage ?? "full";
        if (options.life) this.renderer.life = new Life(options.life);
        this.still = options.still ?? false;
        this.pointer = this.syncMode ? false : (options.pointer ?? true);
        this.maxDpr = options.maxDpr ?? 1.5;
        this.maxFps = options.maxFps ?? 60;
        this.idleFps = options.idleFps ?? 60;
        this.renderer.fixedCellWidth = options.cellWidth ?? 8;
        this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
        this.resizeObserver = new ResizeObserver(()=>this.resize());
        this.resizeObserver.observe(canvas);
        this.intersectionObserver = new IntersectionObserver(([entry])=>{
            this.visible = entry.isIntersecting;
            this.schedule();
        });
        this.intersectionObserver.observe(canvas);
        this.reducedMotion.addEventListener("change", this.onMotionPreference);
        document.addEventListener("visibilitychange", this.onVisibilityChange);
        window.addEventListener("focus", this.onWindowFocus);
        window.addEventListener("blur", this.onWindowBlur);
        if (this.pointer) {
            window.addEventListener("pointermove", this.onPointerMove, {
                passive: true
            });
            window.addEventListener("pointerdown", this.onPointerDown, {
                passive: true
            });
            document.documentElement.addEventListener("pointerleave", this.onPointerLeave);
            window.addEventListener("blur", this.onPointerLeave);
        }
        this.resize();
        document.fonts?.load(`600 16px ${getComputedStyle(canvas).fontFamily}`).then(()=>{
            if (!this.disposed && this.frozen) this.drawStill();
        });
        this.schedule();
    }
    resync(syncSeed, syncEpoch, worldWidth, worldHeight, originX, originY, fixedViewX, fixedViewY) {
        if (!Number.isFinite(syncSeed) || !Number.isFinite(syncEpoch)) return;
        this.syncMode = true;
        this.syncSeed = syncSeed;
        this.syncEpoch = syncEpoch;
        this.syncStep = 0;
        if (Number.isFinite(originX)) this.originX = originX;
        if (Number.isFinite(originY)) this.originY = originY;
        this.fixedViewX = typeof fixedViewX === "number" && Number.isFinite(fixedViewX) ? fixedViewX : null;
        this.fixedViewY = typeof fixedViewY === "number" && Number.isFinite(fixedViewY) ? fixedViewY : null;
        if (worldWidth > 0) this.worldWidth = worldWidth;
        if (worldHeight > 0) this.worldHeight = worldHeight;
        setSeededRng(this.syncSeed);
        this.world = new World(this.sharkSpecs, this.fishOpt, this.clearCentreOpt, this.containOpt);
        const wW = this.worldWidth || (window.screen && window.screen.width) || this.renderer.width || 1920;
        const wH = this.worldHeight || (window.screen && window.screen.height) || this.renderer.height || 1080;
        this.world.resize(wW, wH, this.renderer.cellWidth, this.renderer.cellHeight);
        this.updateViewportOffset();
    }
    updateViewportOffset() {
        if (!this.syncMode) {
            this.renderer.viewX = 0;
            this.renderer.viewY = 0;
            return;
        }
        const maxVx = Math.max(0, (this.world.width || 0) - (this.renderer.width || 0));
        const maxVy = Math.max(0, (this.world.height || 0) - (this.renderer.height || 0));
        if (this.fixedViewX !== null) {
            this.renderer.viewX = clamp(Math.round(this.fixedViewX), 0, maxVx);
            this.renderer.viewY = clamp(Math.round(this.fixedViewY || 0), 0, maxVy);
            return;
        }
        const rect = this.canvas.getBoundingClientRect();
        const sx = (typeof window.screenX === "number" ? window.screenX : 0) - this.originX + rect.left;
        const sy = (typeof window.screenY === "number" ? window.screenY : 0) - this.originY + rect.top;
        this.renderer.viewX = clamp(Math.round(sx), 0, maxVx);
        this.renderer.viewY = clamp(Math.round(sy), 0, maxVy);
    }
    destroy() {
        this.disposed = true;
        cancelAnimationFrame(this.raf);
        this.resizeObserver.disconnect();
        this.intersectionObserver.disconnect();
        this.reducedMotion.removeEventListener("change", this.onMotionPreference);
        document.removeEventListener("visibilitychange", this.onVisibilityChange);
        window.removeEventListener("focus", this.onWindowFocus);
        window.removeEventListener("blur", this.onWindowBlur);
        window.removeEventListener("pointermove", this.onPointerMove);
        window.removeEventListener("pointerdown", this.onPointerDown);
        document.documentElement.removeEventListener("pointerleave", this.onPointerLeave);
        window.removeEventListener("blur", this.onPointerLeave);
    }
    get frozen() {
        return this.still || this.reducedMotion.matches;
    }
    resize() {
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width < 1 || rect.height < 1) return;
        const dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr);
        this.renderer.resize(rect.width, rect.height, dpr);
        if (this.syncMode) {
            const wW = this.worldWidth || (window.screen && window.screen.width) || rect.width;
            const wH = this.worldHeight || (window.screen && window.screen.height) || rect.height;
            if (this.world.width !== wW || this.world.height !== wH || this.world.fish.length === 0) {
                setSeededRng(this.syncSeed);
                this.syncStep = 0;
                this.world = new World(this.sharkSpecs, this.fishOpt, this.clearCentreOpt, this.containOpt);
                this.world.resize(wW, wH, this.renderer.cellWidth, this.renderer.cellHeight);
            }
            this.updateViewportOffset();
        } else {
            this.world.resize(rect.width, rect.height, this.renderer.cellWidth, this.renderer.cellHeight);
        }
        if (this.frozen) this.drawStill();
    }
    schedule() {
        cancelAnimationFrame(this.raf);
        if (this.disposed || !this.visible || this.docHidden || this.frozen) return;
        const now = performance.now();
        this.last = now;
        this.lastDraw = 0;
        this.raf = requestAnimationFrame(this.frame);
    }
    frame = (now)=>{
        if (this.disposed || !this.visible || this.docHidden || this.frozen) return;
        const targetFps = this.windowFocused ? this.maxFps : this.idleFps;
        const minInterval = targetFps > 0 ? 1000 / targetFps : 0;
        if (this.lastDraw > 0 && now - this.lastDraw < minInterval - 1) {
            this.raf = requestAnimationFrame(this.frame);
            return;
        }
        const dt = Math.min(0.1, (now - this.last) / 1000);
        this.last = now;
        this.lastDraw = now;
        if (this.syncMode) {
            this.updateViewportOffset();
            const targetStep = Math.max(0, Math.floor((Date.now() - this.syncEpoch) / (STEP * 1000)));
            const diff = targetStep - this.syncStep;
            if (diff > 0) {
                if (diff <= 60) {
                    for (let s = 0; s < diff; s++) {
                        this.world.step(STEP);
                    }
                } else {
                    // Never fast-forward on screen after startup/sleep; step calmly at 1x speed
                    this.world.step(STEP);
                }
                this.syncStep = targetStep;
            }
        } else {
            this.acc += dt;
            let steps = 0;
            while(this.acc >= STEP && steps < MAX_STEPS){
                this.world.step(STEP);
                this.acc -= STEP;
                steps++;
            }
            if (steps === MAX_STEPS) this.acc = 0;
        }
        this.renderer.render(this.world, dt);
        this.raf = requestAnimationFrame(this.frame);
    };
    onVisibilityChange = ()=>{
        this.docHidden = Boolean(document.hidden);
        this.schedule();
    };
    onWindowFocus = ()=>{
        this.windowFocused = true;
    };
    onWindowBlur = ()=>{
        this.windowFocused = false;
    };
    drawStill() {
        if (this.world.time < 4) {
            for(let i = 0; i < 240; i++)this.world.step(STEP);
        }
        this.renderer.render(this.world, STEP);
    }
    onMotionPreference = ()=>{
        if (this.frozen) {
            cancelAnimationFrame(this.raf);
            this.drawStill();
        } else {
            this.schedule();
        }
    };
    toLocal(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const inside = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;
        return {
            x,
            y,
            inside
        };
    }
    onPointerMove = (e)=>{
        const { x, y, inside } = this.toLocal(e);
        const p = this.world.pointer;
        p.x = x;
        p.y = y;
        p.active = inside && e.pointerType !== "touch";
    };
    onPointerDown = (e)=>{
        const { x, y, inside } = this.toLocal(e);
        if (inside && !this.frozen) this.world.splash(x, y);
    };
    onPointerLeave = ()=>{
        this.world.pointer.active = false;
    };
}


  const HERO_SHARKS = [
    { kind: "whale", size: 1.0 },
    { kind: "greathammer", size: 0.9 },
    { kind: "thresher", size: 0.84 },
    { kind: "tiger", size: 0.78 },
    { kind: "hammerhead", size: 0.74 },
  ];
  window.__AGY_ASCII_SHARKS_ENGINE__ = { OceanEngine, AsciiRenderer, World, HERO_SHARKS };
})();

/*
 * Pure settings model shared by the SiYuan plugin and its tests.
 * Appearance values and sync preferences deliberately normalize independently.
 */
(function (root) {
  const SYNC_DEFAULT_PORT = 47621;
  const SYNC_DEFAULT_URL = 'http://127.0.0.1:47621/sync';
  const SYNC_ROLES = ['auto', 'client', 'server'];
  const APPEARANCE_KEYS = ['sharkCount', 'fishCount', 'cellWidth', 'fps', 'opacity', 'paperOpacity'];
  const DEFAULT_APPEARANCE = Object.freeze({
    sharkCount: 5,
    fishCount: 95,
    cellWidth: 8,
    fps: 60,
    opacity: 94,
    paperOpacity: 84,
  });
  const DEFAULT_SYNC = Object.freeze({
    syncEnabled: false,
    syncRole: 'auto',
    syncUrl: SYNC_DEFAULT_URL,
    syncListenPort: SYNC_DEFAULT_PORT,
  });
  const DEFAULT_CONFIG = Object.freeze({ ...DEFAULT_APPEARANCE, ...DEFAULT_SYNC });

  function clampNumber(value, lo, hi, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, n));
  }

  function normalizeAppearanceConfig(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      sharkCount: Math.round(clampNumber(src.sharkCount, 1, 8, DEFAULT_APPEARANCE.sharkCount)),
      fishCount: Math.round(clampNumber(src.fishCount, 0, 200, DEFAULT_APPEARANCE.fishCount)),
      cellWidth: Math.round(clampNumber(src.cellWidth, 6, 14, DEFAULT_APPEARANCE.cellWidth)),
      fps: [15, 30, 60].includes(Number(src.fps)) ? Number(src.fps) : DEFAULT_APPEARANCE.fps,
      opacity: Math.round(clampNumber(src.opacity, 30, 100, DEFAULT_APPEARANCE.opacity)),
      paperOpacity: Math.round(clampNumber(src.paperOpacity, 40, 98, DEFAULT_APPEARANCE.paperOpacity)),
    };
  }

  /** Accept only a plain loopback HTTP endpoint ending in /sync. */
  function normalizeSyncUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return null;
    let url;
    try {
      url = new URL(value.trim());
    } catch (_) {
      return null;
    }
    if (url.protocol !== 'http:' || url.username || url.password || url.search || url.hash) return null;
    const host = url.hostname.toLowerCase();
    const loopbackIpv4 = /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)
      && host.split('.').every(part => Number(part) <= 255);
    if (host !== 'localhost' && host !== '[::1]' && !loopbackIpv4) return null;
    if (url.pathname !== '/sync' && url.pathname !== '/sync/') return null;
    url.pathname = '/sync';
    return url.href;
  }

  function normalizeSyncPort(value) {
    if (value === '' || value === null || value === undefined) return SYNC_DEFAULT_PORT;
    const number = Number(value);
    if (!Number.isFinite(number)) return SYNC_DEFAULT_PORT;
    return Math.round(clampNumber(number, 1024, 65535, SYNC_DEFAULT_PORT));
  }

  function syncUrlForPort(port) {
    return `http://127.0.0.1:${port}/sync`;
  }

  /*
   * v1.1 used syncEnabled=true to join the theme daemon. v1.2 used
   * syncMode=off/client/server. The current model remembers the chosen role
   * independently of the on/off switch, like the DSH implementation.
   */
  function normalizeSyncPreferences(src) {
    const value = src && typeof src === 'object' ? src : {};
    const legacyRole = value.syncMode === 'client' || value.syncMode === 'server' ? value.syncMode : null;
    const enabled = value.syncEnabled === true || legacyRole !== null;
    let role = SYNC_ROLES.includes(value.syncRole) ? value.syncRole : 'auto';
    if (value.syncEnabled !== true && legacyRole !== null) role = legacyRole;
    return {
      syncEnabled: enabled,
      syncRole: role,
      syncUrl: normalizeSyncUrl(value.syncUrl) || SYNC_DEFAULT_URL,
      syncListenPort: normalizeSyncPort(value.syncListenPort),
    };
  }

  function normalizeConfig(raw) {
    return { ...normalizeAppearanceConfig(raw), ...normalizeSyncPreferences(raw) };
  }

  function validateSyncSettings(config) {
    if (!config.syncEnabled) return null;
    if (config.syncRole === 'client' && !normalizeSyncUrl(config.syncUrl)) return 'invalidUrl';
    if (config.syncRole === 'server') {
      const port = Number(config.syncListenPort);
      if (!Number.isInteger(port) || port < 1024 || port > 65535) return 'invalidPort';
    }
    return null;
  }

  function pickAppearance(config) {
    return normalizeAppearanceConfig(config);
  }

  function pickSync(config) {
    return normalizeSyncPreferences(config);
  }

  const api = {
    SYNC_DEFAULT_PORT,
    SYNC_DEFAULT_URL,
    SYNC_ROLES,
    APPEARANCE_KEYS,
    DEFAULT_APPEARANCE,
    DEFAULT_SYNC,
    DEFAULT_CONFIG,
    normalizeAppearanceConfig,
    normalizeSyncUrl,
    normalizeSyncPort,
    syncUrlForPort,
    normalizeSyncPreferences,
    normalizeConfig,
    validateSyncSettings,
    pickAppearance,
    pickSync,
  };

  root.__SIYUAN_ASCII_SHARKS_SETTINGS__ = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);

/*
 * Local-only shared-ocean protocol, compatible with DSH ASCII Sharks,
 * Antigravity's theme daemon, and the original SiYuan bridge client.
 * This module has no top-level Node imports so browser builds can parse it.
 */
(function (root) {
  const SYNC_DEFAULT_PORT = 47621;
  const SYNC_DEFAULT_URL = 'http://127.0.0.1:47621/sync';
  const SYNC_SERVER_ID = 'dsh-ascii-shark-ocean';
  const SYNC_PROTOCOL_VERSION = 1;
  const SYNC_HEALTH_PATH = '/sync/health';
  const SYNC_CLIENT_TTL_MS = 10000;
  const SYNC_EPOCH_STALE_MS = 15000;
  const SYNC_MAX_CLIENTS = 8;
  const SYNC_MAX_DIMENSION_PX = 12000;
  const SYNC_MAX_COORDINATE_PX = 1000000;
  const SYNC_MAX_BODY_BYTES = 4096;
  const SYNC_PATH = '/sync';
  const LOOPBACK_HOST = '127.0.0.1';

  class SyncProtocolError extends Error {
    constructor(message, status = 400) {
      super(message);
      this.name = 'SyncProtocolError';
      this.status = status;
    }
  }

  function integerInRange(value, fallback, min, max, name) {
    if (value === undefined) return fallback;
    if (!Number.isFinite(value)) throw new SyncProtocolError(`${name} must be a finite number`);
    const number = Math.round(value);
    if (number < min || number > max) throw new SyncProtocolError(`${name} is outside ${min}..${max}`);
    return number;
  }

  class SyncCoordinator {
    constructor({ now = () => Date.now(), seed } = {}) {
      this.now = now;
      this.clients = new Map();
      this.lastStitchSig = '';
      const started = now();
      const initialSeed = seed ?? (((started ^ 0x5f3759df) >>> 0) || 1337);
      this.world = {
        seed: initialSeed,
        epoch: started,
        originX: 0,
        originY: 0,
        worldWidth: 1920,
        worldHeight: 1080,
      };
    }

    get clientCount() {
      return this.clients.size;
    }

    prune(now = this.now()) {
      let removed = false;
      for (const [id, client] of this.clients) {
        if (now - client.lastSeen > SYNC_CLIENT_TTL_MS) {
          this.clients.delete(id);
          removed = true;
        }
      }
      return removed;
    }

    register(payload, now = this.now()) {
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw new SyncProtocolError('request body must be an object');
      }
      if (typeof payload.id !== 'string') throw new SyncProtocolError('id is required');
      const id = payload.id.trim();
      if (!id) throw new SyncProtocolError('id is required');
      if (id.length > 128) throw new SyncProtocolError('id is too long');

      this.prune(now);
      const previous = this.clients.get(id);
      if (!previous && this.clients.size >= SYNC_MAX_CLIENTS) {
        throw new SyncProtocolError('too many sync clients', 429);
      }

      const client = {
        id,
        appName: String(payload.appName ?? 'plugin').slice(0, 32),
        sx: integerInRange(payload.sx ?? 0, 0, -SYNC_MAX_COORDINATE_PX, SYNC_MAX_COORDINATE_PX, 'sx'),
        sy: integerInRange(payload.sy ?? 0, 0, -SYNC_MAX_COORDINATE_PX, SYNC_MAX_COORDINATE_PX, 'sy'),
        iw: integerInRange(payload.iw ?? 1280, 1280, 101, SYNC_MAX_DIMENSION_PX, 'iw'),
        ih: integerInRange(payload.ih ?? 800, 800, 101, SYNC_MAX_DIMENSION_PX, 'ih'),
        lastSeen: now,
        lastSync: previous?.lastSync ?? null,
        appliedStitchSig: previous?.appliedStitchSig ?? '',
      };
      this.clients.set(id, client);
      this.recompute(now, false);
      const latest = this.clients.get(id);
      return {
        ...(latest?.lastSync ?? this.world),
        server: SYNC_SERVER_ID,
        protocol: SYNC_PROTOCOL_VERSION,
        clients: this.clients.size,
      };
    }

    remove(id, now = this.now()) {
      const removed = typeof id === 'string' && this.clients.delete(id);
      if (removed) this.recompute(now, false);
      return { ok: true, removed };
    }

    recompute(now = this.now(), forceResetEpoch = false) {
      this.prune(now);
      const entries = [...this.clients.values()];
      if (entries.length === 0) return;

      entries.sort((a, b) => a.sx - b.sx || a.id.localeCompare(b.id));
      let cursorX = 0;
      const worldHeight = Math.max(600, ...entries.map(entry => entry.ih));
      const plan = entries.map(entry => {
        const fixedViewX = cursorX;
        const fixedViewY = Math.max(0, Math.round((worldHeight - entry.ih) / 2));
        cursorX += entry.iw;
        return { entry, fixedViewX, fixedViewY };
      });
      const worldWidth = Math.max(800, cursorX);
      const stitchSig = `${worldWidth}x${worldHeight}|`
        + plan.map(item => `${item.entry.id}@${item.fixedViewX},${item.fixedViewY}`).join(';');
      const anyUnsynced = plan.some(item => item.entry.appliedStitchSig !== stitchSig);
      if (stitchSig === this.lastStitchSig && !anyUnsynced && !forceResetEpoch) return;
      this.lastStitchSig = stitchSig;

      const epochStale = now - this.world.epoch > SYNC_EPOCH_STALE_MS;
      const shouldResetEpoch = forceResetEpoch
        || (anyUnsynced && epochStale)
        || this.world.worldWidth !== worldWidth
        || this.world.worldHeight !== worldHeight;
      if (shouldResetEpoch) {
        this.world = {
          seed: this.world.seed,
          epoch: now,
          originX: 0,
          originY: 0,
          worldWidth,
          worldHeight,
        };
      }

      for (const { entry, fixedViewX, fixedViewY } of plan) {
        entry.lastSync = {
          ...this.world,
          fixedViewX,
          fixedViewY,
          stitchSig,
        };
        entry.appliedStitchSig = stitchSig;
      }
    }
  }

  function corsHeaders() {
    return {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };
  }

  function sendJson(res, status, value) {
    const body = JSON.stringify(value);
    res.writeHead(status, {
      ...corsHeaders(),
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(body),
      'Cache-Control': 'no-store',
    });
    res.end(body);
  }

  function readJson(req) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      let size = 0;
      let tooLarge = false;
      req.on('data', chunk => {
        if (tooLarge) return;
        size += chunk.length;
        if (size > SYNC_MAX_BODY_BYTES) {
          tooLarge = true;
          chunks.length = 0;
        } else {
          chunks.push(chunk);
        }
      });
      req.on('end', () => {
        if (tooLarge) {
          reject(new SyncProtocolError('request body is too large', 413));
          return;
        }
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
        } catch (_) {
          reject(new SyncProtocolError('invalid JSON'));
        }
      });
      req.on('error', reject);
    });
  }

  async function handleRequest(req, res, coordinator, server) {
    const url = new URL(req.url || '/', `http://${LOOPBACK_HOST}`);
    if (url.pathname !== SYNC_PATH && url.pathname !== SYNC_HEALTH_PATH) {
      sendJson(res, 404, { error: 'not found' });
      return;
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204, corsHeaders());
      res.end();
      return;
    }
    if (url.pathname === SYNC_HEALTH_PATH) {
      if (req.method !== 'GET') {
        sendJson(res, 405, { error: 'method not allowed' });
        return;
      }
      coordinator.prune();
      sendJson(res, 200, {
        ok: true,
        server: SYNC_SERVER_ID,
        protocol: SYNC_PROTOCOL_VERSION,
        port: server.address()?.port ?? null,
        clients: coordinator.clientCount,
      });
      return;
    }
    if (req.method === 'POST') {
      try {
        const payload = await readJson(req);
        const sync = coordinator.register(payload);
        sendJson(res, 200, sync);
      } catch (error) {
        if (error instanceof SyncProtocolError) sendJson(res, error.status, { error: error.message });
        else throw error;
      }
      return;
    }
    if (req.method === 'DELETE') {
      sendJson(res, 200, coordinator.remove(url.searchParams.get('id')));
      return;
    }
    sendJson(res, 405, { error: 'method not allowed' });
  }

  function createSyncHttpServer({ http, coordinator = new SyncCoordinator() } = {}) {
    if (!http || typeof http.createServer !== 'function') throw new Error('Node http module is required');
    const server = http.createServer((req, res) => {
      handleRequest(req, res, coordinator, server).catch(() => {
        if (!res.headersSent) sendJson(res, 500, { error: 'internal sync error' });
        else res.destroy();
      });
    });
    server.requestTimeout = 5000;
    server.headersTimeout = 5000;
    return server;
  }

  async function startSyncHttpServer({ http, port = SYNC_DEFAULT_PORT, host = LOOPBACK_HOST, coordinator = new SyncCoordinator() } = {}) {
    if (host !== LOOPBACK_HOST) throw new Error('the local sync service must bind 127.0.0.1');
    const server = createSyncHttpServer({ http, coordinator });
    await new Promise((resolve, reject) => {
      const onError = error => {
        server.off('listening', onListening);
        reject(error);
      };
      const onListening = () => {
        server.off('error', onError);
        resolve();
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(port, host);
    });
    const address = server.address();
    return {
      server,
      port: address.port,
      host,
      coordinator,
      async close() {
        await new Promise(resolve => {
          if (!server.listening) {
            resolve();
            return;
          }
          server.close(() => resolve());
          server.closeAllConnections?.();
        });
      },
    };
  }

  const api = {
    SYNC_DEFAULT_PORT,
    SYNC_DEFAULT_URL,
    SYNC_SERVER_ID,
    SYNC_PROTOCOL_VERSION,
    SYNC_HEALTH_PATH,
    SYNC_CLIENT_TTL_MS,
    SYNC_MAX_CLIENTS,
    SYNC_MAX_DIMENSION_PX,
    SYNC_MAX_COORDINATE_PX,
    SYNC_MAX_BODY_BYTES,
    SyncProtocolError,
    SyncCoordinator,
    createSyncHttpServer,
    startSyncHttpServer,
  };
  root.__SIYUAN_ASCII_SHARKS_PROTOCOL__ = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);

/*
 * Per-window synchronization controller. It consumes only accepted sync
 * preferences, owns the optional loopback service, and reports real state.
 */
(function (root) {
  const core = root.__SIYUAN_ASCII_SHARKS_SETTINGS__ || (typeof require === 'function' ? require('./settings-core.js') : null);
  const protocol = root.__SIYUAN_ASCII_SHARKS_PROTOCOL__ || (typeof require === 'function' ? require('./sync-protocol.js') : null);
  const {
    SYNC_DEFAULT_URL,
    SYNC_ROLES,
    syncUrlForPort,
    normalizeSyncPreferences,
  } = core;
  const {
    SYNC_SERVER_ID,
    SYNC_PROTOCOL_VERSION,
    startSyncHttpServer,
  } = protocol;

  const SYNC_INTERVAL_MS = 2000;
  const SYNC_TIMEOUT_MS = 1500;
  const SYNC_BACKOFF_MAX_MS = 30000;
  const SYNC_MAX_WORLD_PX = 100000;
  const SYNC_MAX_ORIGIN_PX = 1000000;

  function detectHttp() {
    try {
      if (typeof require === 'function') {
        try { return require('node:http'); } catch (_) { return require('http'); }
      }
    } catch (_) {}
    return null;
  }

  function noop() {}

  function bounded(value, fallback, min, max) {
    return Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
  }

  class SyncSession {
    constructor(owner, config, token) {
      this.owner = owner;
      this.config = config;
      this.token = token;
      this.clientId = 'siyuan:' + Math.random().toString(36).slice(2, 10);
      this.stopped = false;
      this.busy = false;
      this.timer = 0;
      this.controller = null;
      this.serverHandle = null;
      this.delayMs = owner.intervalMs;
      this.failures = 0;
      this.everConnected = false;
      this.lastStitchSig = '';
      this.forceResync = false;
      this.onVisibility = () => {
        if (!this.stopped && !this.isHidden() && !this.busy) this.schedule(0);
      };
    }

    get deps() { return this.owner.deps; }

    get role() { return this.config.syncRole; }

    isHidden() {
      const doc = this.deps.getDocument?.();
      return Boolean(doc && doc.hidden);
    }

    start() {
      const doc = this.deps.getDocument?.();
      try { doc?.addEventListener('visibilitychange', this.onVisibility); } catch (_) {}
      this.schedule(0);
      return Promise.resolve();
    }

    schedule(delay) {
      if (this.stopped) return;
      if (this.timer) this.deps.clearTimeout(this.timer);
      this.timer = this.deps.setTimeout(() => {
        this.timer = 0;
        this.tick().catch(() => {});
      }, delay);
    }

    forceNextSync() {
      this.forceResync = true;
      this.lastStitchSig = '';
    }

    async tick() {
      if (this.stopped || this.busy) return;
      if (this.isHidden()) {
        this.schedule(this.owner.intervalMs);
        return;
      }
      this.busy = true;
      let received = false;
      let failureReason = 'unavailable';
      try {
        if (this.role === 'server') {
          if (!this.serverHandle) {
            const acquired = await this.acquireServer(this.config.syncListenPort);
            if (!acquired) {
              failureReason = this.acquireFailureReason;
              return;
            }
            if (this.stopped) return;
          }
          const result = await this.requestSync(this.ownUrl(), true);
          if (this.stopped) return;
          if (result.ok) {
            received = true;
            this.onConnected(result.sync);
          } else {
            failureReason = result.reason;
          }
          return;
        }

        if (this.role === 'auto' && !this.serverHandle) {
          const probe = await this.requestSync(this.owner.defaultUrl, false);
          if (this.stopped) return;
          if (probe.ok) {
            received = true;
            this.onConnected(probe.sync);
            return;
          }
          const acquired = await this.acquireServer(this.owner.defaultPort);
          if (this.stopped) return;
          if (!acquired) {
            failureReason = this.acquireFailureReason;
            return;
          }
          const own = await this.requestSync(this.ownUrl(), true);
          if (this.stopped) return;
          if (own.ok) {
            received = true;
            this.onConnected(own.sync);
          } else {
            failureReason = own.reason;
          }
          return;
        }

        const url = this.serverHandle ? this.ownUrl() : this.config.syncUrl;
        const result = await this.requestSync(url, Boolean(this.serverHandle));
        if (this.stopped) return;
        if (result.ok) {
          received = true;
          this.onConnected(result.sync);
        } else {
          failureReason = result.reason;
        }
      } catch (_) {
        failureReason = 'generic';
      } finally {
        this.busy = false;
        if (!this.stopped) {
          if (received) {
            this.failures = 0;
            this.delayMs = this.owner.intervalMs;
            this.schedule(this.owner.intervalMs);
          } else {
            this.failures += 1;
            if (this.everConnected || this.failures >= 2 || failureReason === 'port-conflict' || failureReason === 'unsupported') {
              this.owner.setState({ state: 'disconnected', reason: failureReason, count: null });
            }
            this.delayMs = Math.min(this.owner.maxBackoffMs, Math.max(this.owner.intervalMs, this.delayMs * 2));
            this.schedule(this.delayMs);
          }
        }
      }
    }

    ownUrl() {
      return syncUrlForPort(this.serverHandle ? this.serverHandle.port : this.config.syncListenPort);
    }

    async acquireServer(port) {
      if (!this.owner.http) {
        this.acquireFailureReason = 'unsupported';
        return false;
      }
      try {
        const handle = await startSyncHttpServer({ http: this.owner.http, port });
        if (this.stopped) {
          await handle.close().catch(noop);
          return false;
        }
        this.serverHandle = handle;
        this.acquireFailureReason = null;
        return true;
      } catch (error) {
        this.acquireFailureReason = error && error.code === 'EADDRINUSE' ? 'port-conflict' : 'unavailable';
        return false;
      }
    }

    async requestSync(url, requireOwnServer) {
      const fetchImpl = this.deps.fetchImpl;
      if (typeof fetchImpl !== 'function') return { ok: false, reason: 'unsupported' };
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      this.controller = controller;
      const abortTimer = this.deps.setTimeout(() => controller?.abort(), this.owner.timeoutMs);
      let received = false;
      try {
        const res = await fetchImpl(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller ? controller.signal : undefined,
          body: JSON.stringify({
            id: this.clientId,
            appName: 'siyuan',
            sx: typeof window !== 'undefined' && typeof window.screenX === 'number' ? window.screenX : 0,
            sy: typeof window !== 'undefined' && typeof window.screenY === 'number' ? window.screenY : 0,
            iw: typeof window !== 'undefined' && window.innerWidth ? window.innerWidth : 1280,
            ih: typeof window !== 'undefined' && window.innerHeight ? window.innerHeight : 800,
          }),
        });
        if (!res.ok) {
          return { ok: false, reason: res.status === 404 || res.status === 405 ? 'unavailable' : 'generic' };
        }
        const sync = await res.json();
        if (!sync || !Number.isFinite(sync.seed) || !Number.isFinite(sync.epoch)) {
          return { ok: false, reason: 'generic' };
        }
        if (requireOwnServer && sync.server !== SYNC_SERVER_ID) {
          return { ok: false, reason: 'port-conflict' };
        }
        if (sync.protocol !== undefined && sync.protocol !== SYNC_PROTOCOL_VERSION) {
          return { ok: false, reason: 'generic' };
        }
        received = true;
        return { ok: true, sync };
      } catch (_) {
        return { ok: false, reason: 'unavailable' };
      } finally {
        this.deps.clearTimeout(abortTimer);
        if (this.controller === controller) this.controller = null;
        if (!received && this.stopped) return { ok: false, reason: 'unavailable' };
      }
    }

    onConnected(sync) {
      if (this.stopped) return;
      this.everConnected = true;
      this.owner.setState({
        state: 'connected',
        reason: null,
        count: Number.isInteger(sync.clients) ? sync.clients : null,
      });
      const sig = `${sync.stitchSig || ''}|${sync.epoch}`;
      if (!this.forceResync && sig === this.lastStitchSig) return;
      this.forceResync = false;
      this.lastStitchSig = sig;
      const engine = this.deps.getEngine?.();
      if (engine && typeof engine.resync === 'function') {
        engine.resync(
          sync.seed,
          sync.epoch,
          bounded(sync.worldWidth, 0, 0, SYNC_MAX_WORLD_PX),
          bounded(sync.worldHeight, 0, 0, SYNC_MAX_WORLD_PX),
          bounded(sync.originX, 0, -SYNC_MAX_ORIGIN_PX, SYNC_MAX_ORIGIN_PX),
          bounded(sync.originY, 0, -SYNC_MAX_ORIGIN_PX, SYNC_MAX_ORIGIN_PX),
          Number.isFinite(sync.fixedViewX) ? bounded(sync.fixedViewX, 0, 0, SYNC_MAX_WORLD_PX) : null,
          Number.isFinite(sync.fixedViewY) ? bounded(sync.fixedViewY, 0, 0, SYNC_MAX_WORLD_PX) : null,
        );
      }
    }

    async stop() {
      if (this.stopped) return;
      this.stopped = true;
      if (this.timer) this.deps.clearTimeout(this.timer);
      this.timer = 0;
      try { this.deps.getDocument?.()?.removeEventListener('visibilitychange', this.onVisibility); } catch (_) {}
      try { this.controller?.abort(); } catch (_) {}
      this.controller = null;
      const fetchImpl = this.deps.fetchImpl;
      const target = this.serverHandle ? this.ownUrl() : this.config.syncUrl;
      if (this.everConnected && typeof fetchImpl === 'function') {
        try {
          const cleanup = fetchImpl(`${target}?id=${encodeURIComponent(this.clientId)}`, { method: 'DELETE', keepalive: true });
          cleanup?.catch?.(noop);
        } catch (_) {}
      }
      const handle = this.serverHandle;
      this.serverHandle = null;
      if (handle) {
        try { await handle.close(); } catch (_) {}
      }
    }
  }

  class SyncRuntime {
    constructor(options = {}) {
      this.deps = {
        fetchImpl: options.fetchImpl || (typeof fetch === 'function' ? fetch.bind(globalThis) : null),
        getEngine: options.getEngine || (() => null),
        getDocument: options.getDocument || (() => (typeof document !== 'undefined' ? document : null)),
        setTimeout: options.setTimeout || ((callback, delay) => globalThis.setTimeout(callback, delay)),
        clearTimeout: options.clearTimeout || (handle => globalThis.clearTimeout(handle)),
      };
      this.http = Object.prototype.hasOwnProperty.call(options, 'http') ? options.http : detectHttp();
      this.intervalMs = options.intervalMs || SYNC_INTERVAL_MS;
      this.defaultPort = options.defaultPort || 47621;
      this.defaultUrl = options.defaultUrl || syncUrlForPort(this.defaultPort);
      this.timeoutMs = options.timeoutMs || SYNC_TIMEOUT_MS;
      this.maxBackoffMs = options.maxBackoffMs || SYNC_BACKOFF_MAX_MS;
      this.listeners = new Set();
      this.session = null;
      this.generation = 0;
      this.configKey = '';
      this.state = { state: 'disabled', reason: null, count: null };
    }

    get supportsServer() { return Boolean(this.http); }

    subscribe(listener) {
      this.listeners.add(listener);
      return () => this.listeners.delete(listener);
    }

    setState(next) {
      if (this.state.state === next.state && this.state.reason === next.reason && this.state.count === next.count) return;
      this.state = next;
      for (const listener of [...this.listeners]) {
        try { listener(this.state); } catch (_) {}
      }
    }

    getState() { return this.state; }

    setConfig(raw) {
      const config = normalizeSyncPreferences(raw);
      const key = JSON.stringify(config);
      if (key === this.configKey) return Promise.resolve();
      this.configKey = key;
      const token = ++this.generation;
      const previous = this.session;
      if (previous) this.session = null;
      if (!config.syncEnabled) {
        this.setState({ state: 'disabled', reason: null, count: null });
        return previous ? previous.stop() : Promise.resolve();
      }
      this.setState({ state: 'starting', reason: null, count: null });
      const next = new SyncSession(this, config, token);
      const start = () => {
        if (this.generation !== token) return Promise.resolve();
        this.session = next;
        return next.start();
      };
      return (previous ? previous.stop() : Promise.resolve()).then(start, start);
    }

    forceResync() {
      this.session?.forceNextSync();
    }

    stop() {
      ++this.generation;
      const previous = this.session;
      this.session = null;
      this.configKey = '';
      this.setState({ state: 'disabled', reason: null, count: null });
      return previous ? previous.stop() : Promise.resolve();
    }
  }

  const api = { SyncRuntime, SyncSession, SYNC_INTERVAL_MS, SYNC_TIMEOUT_MS, SYNC_BACKOFF_MAX_MS };
  root.__SIYUAN_ASCII_SHARKS_RUNTIME__ = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);

/*
 * Settings dialog UI. Scene values are a draft until Save; sync controls use
 * their own immediate save path and subscribe to the real runtime state.
 */
(function (root) {
  const core = root.__SIYUAN_ASCII_SHARKS_SETTINGS__ || (typeof require === 'function' ? require('./settings-core.js') : null);
  const {
    DEFAULT_APPEARANCE,
    normalizeAppearanceConfig,
    normalizeSyncPreferences,
    normalizeSyncUrl,
    validateSyncSettings,
    pickSync,
  } = core;

  const PREFIX = 'siyuan-ascii-sharks-';
  const RANGE_FIELDS = [
    { key: 'sharkCount', label: '鲨鱼数量', min: 1, max: 8, step: 1, unit: ' 条', hint: '同时游动的鲨鱼条数。' },
    { key: 'fishCount', label: '小鱼数量', min: 0, max: 200, step: 5, unit: ' 条', hint: '设置为 0 只保留鲨鱼。' },
    { key: 'cellWidth', label: '像素块密度', min: 6, max: 14, step: 1, unit: ' px', hint: '数值越小字符越细密。' },
    { key: 'opacity', label: '鲨鱼背景不透明度', min: 30, max: 100, step: 2, unit: '%', hint: 'Canvas 透明度。' },
    { key: 'paperOpacity', label: '正文阅读区遮罩不透明度', min: 40, max: 98, step: 2, unit: '%', hint: '越高越便于阅读，越低越能看见背景。' },
  ];

  const STYLE = `
    .siyuan-ascii-sharks-settings { width: 100%; max-width: 760px; margin: 8px 0; display: flex; flex-direction: column; gap: 12px; color: var(--b3-theme-on-background); }
    .siyuan-ascii-sharks-settings * { box-sizing: border-box; }
    .siyuan-ascii-sharks-settings [hidden] { display: none !important; }
    .siyuan-ascii-sharks-card { border: 1px solid var(--b3-border-color); border-radius: 10px; background: var(--b3-theme-surface); overflow: hidden; }
    .siyuan-ascii-sharks-sync-head { padding: 14px 16px; display: flex; align-items: center; justify-content: space-between; gap: 16px; }
    .siyuan-ascii-sharks-sync-copy { min-width: 0; }
    .siyuan-ascii-sharks-sync-title { font-weight: 600; font-size: 14px; }
    .siyuan-ascii-sharks-sync-desc { margin-top: 4px; color: var(--b3-theme-on-surface-light); font-size: 12px; line-height: 18px; }
    .siyuan-ascii-sharks-switch { position: relative; flex: 0 0 auto; width: 40px; height: 24px; border-radius: 12px; border: 0; padding: 0; cursor: pointer; background: var(--b3-border-color); }
    .siyuan-ascii-sharks-switch[aria-checked="true"] { background: var(--b3-theme-primary); }
    .siyuan-ascii-sharks-switch:disabled { opacity: .55; cursor: default; }
    .siyuan-ascii-sharks-switch-thumb { position: absolute; width: 18px; height: 18px; top: 3px; left: 3px; border-radius: 50%; background: var(--b3-theme-background); transition: transform .15s ease; }
    .siyuan-ascii-sharks-switch[aria-checked="true"] .siyuan-ascii-sharks-switch-thumb { transform: translateX(16px); }
    .siyuan-ascii-sharks-sync-meta { padding: 0 16px 14px; display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
    .siyuan-ascii-sharks-sync-status { display: flex; align-items: center; gap: 7px; font-size: 12px; color: var(--b3-theme-on-surface-light); }
    .siyuan-ascii-sharks-sync-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--b3-theme-on-surface-light); }
    .siyuan-ascii-sharks-sync-status[data-state="connected"] .siyuan-ascii-sharks-sync-dot { background: var(--b3-theme-primary); }
    .siyuan-ascii-sharks-sync-status[data-state="error"] .siyuan-ascii-sharks-sync-dot { background: var(--b3-theme-error); }
    .siyuan-ascii-sharks-link { border: 0; padding: 0; background: transparent; color: var(--b3-theme-primary); cursor: pointer; font-size: 12px; }
    .siyuan-ascii-sharks-link:disabled { cursor: default; opacity: .55; }
    .siyuan-ascii-sharks-error { margin: 0 16px 12px; padding: 8px 10px; border-radius: 6px; color: var(--b3-theme-error); background: color-mix(in srgb, var(--b3-theme-error) 10%, transparent); font-size: 12px; }
    .siyuan-ascii-sharks-advanced { border-top: 1px solid var(--b3-border-color); padding: 14px 16px; display: flex; flex-direction: column; gap: 12px; }
    .siyuan-ascii-sharks-field { display: flex; flex-direction: column; gap: 5px; }
    .siyuan-ascii-sharks-field-label { font-size: 13px; font-weight: 600; }
    .siyuan-ascii-sharks-select, .siyuan-ascii-sharks-input { width: 100%; min-height: 32px; padding: 5px 8px; border: 1px solid var(--b3-border-color); border-radius: 6px; background: var(--b3-theme-background); color: var(--b3-theme-on-background); }
    .siyuan-ascii-sharks-input { min-width: 0; }
    .siyuan-ascii-sharks-input-port { width: 110px; }
    .siyuan-ascii-sharks-inline { display: flex; align-items: center; gap: 8px; }
    .siyuan-ascii-sharks-hint, .siyuan-ascii-sharks-privacy, .siyuan-ascii-sharks-address { margin: 0; font-size: 12px; line-height: 18px; color: var(--b3-theme-on-surface-light); }
    .siyuan-ascii-sharks-buttons { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .siyuan-ascii-sharks-button { min-height: 30px; padding: 4px 12px; border: 1px solid var(--b3-border-color); border-radius: 6px; background: transparent; color: var(--b3-theme-on-background); cursor: pointer; }
    .siyuan-ascii-sharks-button[data-primary] { border-color: var(--b3-theme-primary); background: var(--b3-theme-primary); color: var(--b3-theme-on-primary); }
    .siyuan-ascii-sharks-button:disabled { opacity: .5; cursor: default; }
    .siyuan-ascii-sharks-button-compact { flex: 0 0 auto; min-height: 32px; }
    .siyuan-ascii-sharks-rows { display: flex; flex-direction: column; }
    .siyuan-ascii-sharks-row { padding: 12px 16px; border-top: 1px solid var(--b3-border-color); display: flex; flex-direction: column; gap: 6px; }
    .siyuan-ascii-sharks-row:first-child { border-top: 0; }
    .siyuan-ascii-sharks-row-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
    .siyuan-ascii-sharks-row-label { font-size: 13px; font-weight: 600; }
    .siyuan-ascii-sharks-row-value { font-size: 12px; color: var(--b3-theme-on-surface-light); font-variant-numeric: tabular-nums; }
    .siyuan-ascii-sharks-range { width: 100%; }
    .siyuan-ascii-sharks-scene-footer { padding: 12px 16px; border-top: 1px solid var(--b3-border-color); display: flex; flex-direction: column; gap: 8px; }
    .siyuan-ascii-sharks-message { margin: 0; min-height: 18px; font-size: 12px; color: var(--b3-theme-on-surface-light); }
    .siyuan-ascii-sharks-message[data-kind="error"] { color: var(--b3-theme-error); }
  `;

  function h(doc, tag, attrs, ...children) {
    const el = doc.createElement(tag);
    if (attrs) {
      for (const [key, value] of Object.entries(attrs)) {
        if (value === undefined || value === null || value === false) continue;
        if (key === 'className') el.className = value;
        else if (key === 'text') el.textContent = value;
        else if (key === 'dataset') Object.assign(el.dataset, value);
        else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2).toLowerCase(), value);
        else if (value === true) el.setAttribute(key, '');
        else el.setAttribute(key, String(value));
      }
    }
    for (const child of children.flat()) {
      if (child === null || child === undefined || child === false) continue;
      el.append(child);
    }
    return el;
  }

  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

  function createSettingsView(adapter, doc = document) {
    const accepted = normalizeAppearanceConfig(adapter.getAppearance());
    let savedScene = accepted;
    let draft = { ...savedScene };
    let savedSync = normalizeSyncPreferences(adapter.getSync());
    let urlDraft = savedSync.syncUrl;
    let portDraft = String(savedSync.syncListenPort);
    let advanced = savedSync.syncEnabled && savedSync.syncRole !== 'auto';
    let sceneSaving = false;
    let sceneMessage = null;
    let syncPending = false;
    let syncError = null;
    let runtimeState = adapter.getSyncStatus ? adapter.getSyncStatus() : { state: 'disabled', reason: null, count: null };

    const style = h(doc, 'style', { text: STYLE });

    const nameEl = h(doc, 'span', { className: 'siyuan-ascii-sharks-sync-title', text: '共享这片海' });
    const switchBtn = h(doc, 'button', {
      type: 'button', role: 'switch', className: 'siyuan-ascii-sharks-switch',
      'aria-label': '共享这片海', 'aria-describedby': PREFIX + 'sync-description',
      onClick: toggleSync,
    }, h(doc, 'span', { className: 'siyuan-ascii-sharks-switch-thumb', 'aria-hidden': 'true' }));
    const statusEl = h(doc, 'div', { className: 'siyuan-ascii-sharks-sync-status', role: 'status' });
    const statusDot = h(doc, 'span', { className: 'siyuan-ascii-sharks-sync-dot', 'aria-hidden': 'true' });
    const statusText = h(doc, 'span');
    const statusCount = h(doc, 'span');
    const statusDetail = h(doc, 'span');
    statusEl.append(statusDot, statusText, statusCount, statusDetail);
    const advancedBtn = h(doc, 'button', {
      type: 'button', className: 'siyuan-ascii-sharks-link', 'aria-expanded': 'false',
      'aria-controls': PREFIX + 'sync-advanced', onClick: () => { advanced = !advanced; renderSync(); },
    });
    const errorEl = h(doc, 'p', { className: 'siyuan-ascii-sharks-error', role: 'alert', hidden: true });

    const syncRoot = h(doc, 'div', { className: 'siyuan-ascii-sharks-settings siyuan-ascii-sharks-sync-card' },
      style,
      h(doc, 'div', { className: 'siyuan-ascii-sharks-sync-head' },
        h(doc, 'div', { className: 'siyuan-ascii-sharks-sync-copy' },
          nameEl,
          h(doc, 'div', { id: PREFIX + 'sync-description', className: 'siyuan-ascii-sharks-sync-desc', text: '让同一台电脑上的思源窗口，以及接入同一服务的 DSH 窗口，拼成一片连续的海。' }),
        ), switchBtn),
      h(doc, 'div', { className: 'siyuan-ascii-sharks-sync-meta' }, statusEl, advancedBtn),
      errorEl,
    );

    const syncRole = h(doc, 'select', { id: PREFIX + 'sync-role', className: 'siyuan-ascii-sharks-select' });
    for (const [value, label] of [['auto', '自动（推荐）'], ['client', '连接已有服务'], ['server', '由本机提供']]) {
      syncRole.append(h(doc, 'option', { value, text: label }));
    }
    syncRole.addEventListener('change', () => applySync({ syncRole: syncRole.value }));
    const roleHint = h(doc, 'p', { className: 'siyuan-ascii-sharks-hint' });
    const roleField = h(doc, 'div', { className: 'siyuan-ascii-sharks-field' },
      h(doc, 'label', { className: 'siyuan-ascii-sharks-field-label', htmlFor: PREFIX + 'sync-role', text: '共享方式' }),
      syncRole, roleHint,
    );

    const syncUrl = h(doc, 'input', {
      id: PREFIX + 'sync-url', className: 'siyuan-ascii-sharks-input', type: 'url', inputMode: 'url',
      spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off',
    });
    const urlApply = h(doc, 'button', { type: 'button', className: 'siyuan-ascii-sharks-button siyuan-ascii-sharks-button-compact', onClick: applyUrl });
    syncUrl.addEventListener('input', () => { urlDraft = syncUrl.value; syncError = null; renderSync(); });
    syncUrl.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); applyUrl(); } });
    const urlField = h(doc, 'div', { className: 'siyuan-ascii-sharks-field' },
      h(doc, 'label', { className: 'siyuan-ascii-sharks-field-label', htmlFor: PREFIX + 'sync-url', text: '同步地址' }),
      h(doc, 'div', { className: 'siyuan-ascii-sharks-inline' }, syncUrl, urlApply),
      h(doc, 'p', { className: 'siyuan-ascii-sharks-hint', text: '以 /sync 结尾的回环 http 地址。' }),
    );

    const syncPort = h(doc, 'input', {
      id: PREFIX + 'sync-port', className: 'siyuan-ascii-sharks-input siyuan-ascii-sharks-input-port', type: 'number',
      inputMode: 'numeric', min: '1024', max: '65535', step: '1',
    });
    const portApply = h(doc, 'button', { type: 'button', className: 'siyuan-ascii-sharks-button siyuan-ascii-sharks-button-compact', onClick: applyPort });
    syncPort.addEventListener('input', () => { portDraft = syncPort.value; syncError = null; renderSync(); });
    syncPort.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); applyPort(); } });
    const portField = h(doc, 'div', { className: 'siyuan-ascii-sharks-field' },
      h(doc, 'label', { className: 'siyuan-ascii-sharks-field-label', htmlFor: PREFIX + 'sync-port', text: '本机端口' }),
      h(doc, 'div', { className: 'siyuan-ascii-sharks-inline' }, syncPort, portApply),
      h(doc, 'p', { className: 'siyuan-ascii-sharks-hint', text: '回环端口，1024–65535。' }),
    );

    const joinAddress = h(doc, 'p', { className: 'siyuan-ascii-sharks-address' });
    const advancedEl = h(doc, 'div', { id: PREFIX + 'sync-advanced', className: 'siyuan-ascii-sharks-advanced' },
      roleField, urlField, portField, joinAddress,
      h(doc, 'p', { className: 'siyuan-ascii-sharks-privacy', text: '只在 127.0.0.1 本机回环地址共享，不发送到网络，也不读取笔记、文件或账号信息。' }),
    );
    syncRoot.append(advancedEl);

    const rows = h(doc, 'div', { className: 'siyuan-ascii-sharks-rows' });
    const rangeControls = {};
    for (const field of RANGE_FIELDS) {
      const id = PREFIX + field.key;
      const valueEl = h(doc, 'output', { className: 'siyuan-ascii-sharks-row-value', htmlFor: id });
      const input = h(doc, 'input', { id, className: 'siyuan-ascii-sharks-range b3-slider', type: 'range', min: field.min, max: field.max, step: field.step });
      input.addEventListener('input', () => {
        draft = normalizeAppearanceConfig({ ...draft, [field.key]: Number(input.value) });
        sceneMessage = null;
        renderScene();
      });
      rangeControls[field.key] = { input, valueEl, unit: field.unit };
      rows.append(h(doc, 'div', { className: 'siyuan-ascii-sharks-row' },
        h(doc, 'div', { className: 'siyuan-ascii-sharks-row-head' },
          h(doc, 'label', { className: 'siyuan-ascii-sharks-row-label', htmlFor: id, text: field.label }),
          valueEl,
        ), input,
        h(doc, 'p', { className: 'siyuan-ascii-sharks-hint', text: field.hint }),
      ));
    }

    const fps = h(doc, 'select', { id: PREFIX + 'fps', className: 'siyuan-ascii-sharks-select' });
    for (const value of [60, 30, 15]) fps.append(h(doc, 'option', { value: String(value), text: `${value} FPS` }));
    fps.addEventListener('change', () => {
      draft = normalizeAppearanceConfig({ ...draft, fps: Number(fps.value) });
      sceneMessage = null;
      renderScene();
    });
    rows.append(h(doc, 'div', { className: 'siyuan-ascii-sharks-row' },
      h(doc, 'label', { className: 'siyuan-ascii-sharks-row-label', htmlFor: PREFIX + 'fps', text: '刷新帧率' }),
      fps,
      h(doc, 'p', { className: 'siyuan-ascii-sharks-hint', text: '仅影响前台活跃窗口的目标帧率。' }),
    ));

    const saveBtn = h(doc, 'button', { type: 'button', className: 'siyuan-ascii-sharks-button', 'data-primary': '', onClick: saveScene });
    const discardBtn = h(doc, 'button', { type: 'button', className: 'siyuan-ascii-sharks-button', onClick: () => { draft = { ...savedScene }; sceneMessage = null; renderScene(); } });
    const resetBtn = h(doc, 'button', { type: 'button', className: 'siyuan-ascii-sharks-button', onClick: () => {
      draft = normalizeAppearanceConfig(DEFAULT_APPEARANCE);
      sceneMessage = 'resetStaged';
      renderScene();
    } });
    const sceneMessageEl = h(doc, 'p', { className: 'siyuan-ascii-sharks-message', role: 'status' });
    const sceneRoot = h(doc, 'div', { className: 'siyuan-ascii-sharks-settings siyuan-ascii-sharks-scene-card' },
      h(doc, 'div', { className: 'siyuan-ascii-sharks-card' }, rows),
      h(doc, 'div', { className: 'siyuan-ascii-sharks-scene-footer' },
        sceneMessageEl,
        h(doc, 'div', { className: 'siyuan-ascii-sharks-buttons' }, saveBtn, discardBtn, resetBtn),
      ),
    );

    function findStatusView() {
      if (!savedSync.syncEnabled) return null;
      if (runtimeState.state === 'connected') {
        return {
          state: 'connected', label: '已连接',
          count: Number.isInteger(runtimeState.count) && runtimeState.count > 1 ? ` · ${runtimeState.count} 个窗口` : '',
          detail: '',
        };
      }
      if (runtimeState.state === 'disconnected') {
        let detail = '连接没有成功。';
        if (runtimeState.reason === 'port-conflict') detail = `${savedSync.syncRole === 'server' ? savedSync.syncListenPort : 47621} 端口被占用。`;
        else if (runtimeState.reason === 'unsupported') detail = '当前思源环境不能由本机提供同步，请选择“连接已有服务”。';
        else if (runtimeState.reason === 'unavailable') detail = '没有可用的本机同步服务。';
        return { state: 'error', label: '未连接', count: '', detail };
      }
      return { state: 'connecting', label: '正在连接…', count: '', detail: '' };
    }

    function renderSync() {
      switchBtn.setAttribute('aria-checked', String(savedSync.syncEnabled));
      switchBtn.disabled = syncPending;
      const status = findStatusView();
      statusEl.hidden = !status;
      if (status) {
        statusEl.dataset.state = status.state;
        statusText.textContent = status.label;
        statusCount.textContent = status.count;
        statusDetail.textContent = status.detail;
      }
      advancedBtn.textContent = advanced ? '收起高级设置' : '高级设置';
      advancedBtn.setAttribute('aria-expanded', String(advanced));
      advancedBtn.disabled = syncPending;
      advancedEl.hidden = !advanced;
      syncRole.value = savedSync.syncRole;
      syncRole.disabled = syncPending || !savedSync.syncEnabled;
      const supportsServer = !adapter.supportsSyncServer || adapter.supportsSyncServer();
      const serverOption = syncRole.querySelector('option[value="server"]');
      if (serverOption) serverOption.disabled = !supportsServer;
      roleHint.textContent = savedSync.syncRole === 'client'
        ? '只连接本机已运行的服务，不开放端口。'
        : savedSync.syncRole === 'server'
          ? '在本机开放回环端口，当前窗口也一起加入。'
          : supportsServer ? '有同步服务就加入，没有就由本机提供一个。' : '当前环境只能加入已有服务，不能由本机提供。';
      urlField.hidden = savedSync.syncRole !== 'client';
      portField.hidden = savedSync.syncRole !== 'server';
      syncUrl.value = urlDraft;
      syncUrl.disabled = syncPending || !savedSync.syncEnabled;
      syncPort.value = portDraft;
      syncPort.disabled = syncPending || !savedSync.syncEnabled;
      urlApply.textContent = syncPending ? '正在应用…' : '应用';
      portApply.textContent = syncPending ? '正在应用…' : '应用';
      urlApply.disabled = syncPending || !savedSync.syncEnabled || urlDraft === savedSync.syncUrl;
      portApply.disabled = syncPending || !savedSync.syncEnabled || Number(portDraft) === savedSync.syncListenPort;
      const join = savedSync.syncRole === 'server' ? `http://127.0.0.1:${savedSync.syncListenPort}/sync`
        : savedSync.syncRole === 'auto' ? 'http://127.0.0.1:47621/sync' : null;
      joinAddress.hidden = !join || !savedSync.syncEnabled;
      if (join) joinAddress.textContent = `其他窗口可填写 ${join}`;
      errorEl.hidden = !syncError;
      if (syncError) errorEl.textContent = syncError;
    }

    function renderScene() {
      for (const field of RANGE_FIELDS) {
        const control = rangeControls[field.key];
        control.input.value = String(draft[field.key]);
        control.valueEl.textContent = `${draft[field.key]}${control.unit}`;
        control.input.disabled = sceneSaving;
      }
      fps.value = String(draft.fps);
      fps.disabled = sceneSaving;
      const dirty = !same(draft, savedScene);
      const atDefaults = same(draft, normalizeAppearanceConfig(DEFAULT_APPEARANCE));
      saveBtn.disabled = sceneSaving || !dirty;
      saveBtn.textContent = sceneSaving ? '正在保存…' : '保存';
      discardBtn.disabled = sceneSaving || !dirty;
      resetBtn.disabled = sceneSaving || atDefaults;
      discardBtn.textContent = '放弃';
      resetBtn.textContent = '恢复画面默认值';
      let message = '';
      let kind = '';
      if (sceneMessage === 'saved') message = '已保存。';
      else if (sceneMessage === 'saveFailed') { message = '保存失败，请检查数值后重试。'; kind = 'error'; }
      else if (sceneMessage === 'resetStaged') message = '已填入画面默认值，点击「保存」后生效。';
      else message = dirty ? '有未保存的更改' : '没有未保存的更改';
      sceneMessageEl.textContent = message;
      sceneMessageEl.dataset.kind = kind;
    }

    function renderAll() { renderSync(); renderScene(); }

    async function applySync(changes) {
      if (syncPending) return false;
      const candidate = normalizeSyncPreferences({ ...savedSync, ...changes });
      if (candidate.syncRole === 'server' && adapter.supportsSyncServer && !adapter.supportsSyncServer()) {
        syncError = '当前思源环境不能由本机提供同步，请选择“连接已有服务”。';
        renderSync();
        return false;
      }
      const problem = validateSyncSettings(candidate);
      if (problem === 'invalidUrl') {
        syncError = '请填写以 /sync 结尾的回环 http 地址。';
        renderSync();
        return false;
      }
      if (problem === 'invalidPort') {
        syncError = '请输入 1024 到 65535 的整数端口。';
        renderSync();
        return false;
      }
      syncPending = true;
      syncError = null;
      renderSync();
      let ok = false;
      try { ok = Boolean(await adapter.saveSync(pickSync(candidate))); } catch (_) { ok = false; }
      syncPending = false;
      if (ok) {
        savedSync = normalizeSyncPreferences(adapter.getSync());
        urlDraft = savedSync.syncUrl;
        portDraft = String(savedSync.syncListenPort);
        syncError = null;
      } else {
        syncError = '保存失败，请重试。';
      }
      renderSync();
      return ok;
    }

    function toggleSync() { void applySync({ syncEnabled: !savedSync.syncEnabled }); }

    function applyUrl() {
      if (urlDraft === savedSync.syncUrl) return;
      const normalized = normalizeSyncUrl(urlDraft);
      if (!normalized) {
        syncError = '请填写以 /sync 结尾的回环 http 地址。';
        renderSync();
        return;
      }
      urlDraft = normalized;
      void applySync({ syncUrl: normalized });
    }

    function applyPort() {
      if (Number(portDraft) === savedSync.syncListenPort && /^\d+$/.test(portDraft)) return;
      const value = Number(portDraft);
      if (!/^\d+$/.test(portDraft) || !Number.isInteger(value) || value < 1024 || value > 65535) {
        syncError = '请输入 1024 到 65535 的整数端口。';
        renderSync();
        return;
      }
      void applySync({ syncListenPort: value });
    }

    async function saveScene() {
      if (sceneSaving || same(draft, savedScene)) return;
      sceneSaving = true;
      sceneMessage = null;
      renderScene();
      let ok = false;
      try { ok = Boolean(await adapter.saveAppearance(normalizeAppearanceConfig(draft))); } catch (_) { ok = false; }
      sceneSaving = false;
      if (ok) {
        savedScene = normalizeAppearanceConfig(adapter.getAppearance());
        draft = { ...savedScene };
        sceneMessage = 'saved';
      } else {
        sceneMessage = 'saveFailed';
      }
      renderScene();
    }

    function onClose() {
      if (!sceneSaving) {
        draft = { ...savedScene };
        sceneMessage = null;
      }
      urlDraft = savedSync.syncUrl;
      portDraft = String(savedSync.syncListenPort);
      syncError = null;
      renderAll();
    }

    const unsubscribe = adapter.subscribeSync ? adapter.subscribeSync(state => {
      runtimeState = state;
      renderSync();
    }) : () => {};

    renderAll();
    return {
      syncElement: syncRoot,
      sceneElement: sceneRoot,
      onClose,
      dispose: () => { if (typeof unsubscribe === 'function') unsubscribe(); },
    };
  }

  const api = { createSettingsView };
  root.__SIYUAN_ASCII_SHARKS_SETTINGS_VIEW__ = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);

/*
 * SiYuan Note Plugin: ASCII Sharks Backdrop
 * Uses window.__AGY_ASCII_SHARKS_ENGINE__ and optional localhost sync bridge (127.0.0.1:47621).
 */
const { Plugin, Setting } = require('siyuan');
const {
  DEFAULT_APPEARANCE,
  DEFAULT_SYNC,
  normalizeAppearanceConfig,
  normalizeSyncPreferences,
  pickAppearance,
  pickSync,
} = globalThis.__SIYUAN_ASCII_SHARKS_SETTINGS__;
const { SyncRuntime } = globalThis.__SIYUAN_ASCII_SHARKS_RUNTIME__;
const { createSettingsView } = globalThis.__SIYUAN_ASCII_SHARKS_SETTINGS_VIEW__;

const CANVAS_ID = 'siyuan-ascii-sharks-canvas';
const STYLE_ID = 'siyuan-ascii-sharks-style';
const APPEARANCE_FILE = 'appearance.json';
const SYNC_FILE = 'sync.json';
const LEGACY_FILE = 'config.json';

const SHARK_POOL = [
  { kind: 'whale', size: 1.0 },
  { kind: 'greathammer', size: 0.9 },
  { kind: 'thresher', size: 0.84 },
  { kind: 'tiger', size: 0.78 },
  { kind: 'hammerhead', size: 0.74 },
  { kind: 'zebra', size: 0.72 },
  { kind: 'tiger', size: 0.68 },
  { kind: 'hammerhead', size: 0.64 },
];

function detectLightMode() {
  try {
    const mode = document.documentElement.getAttribute('data-theme-mode');
    if (mode === 'light') return true;
    if (mode === 'dark') return false;
    const bg = getComputedStyle(document.body).backgroundColor || '';
    const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (m) {
      const lum = (Number(m[1]) * 299 + Number(m[2]) * 587 + Number(m[3]) * 114) / 1000;
      return lum > 128;
    }
  } catch (_) {}
  return true;
}

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

class AsciiSharksPlugin extends Plugin {
  engine = null;
  canvas = null;
  styleEl = null;
  themeObs = null;
  isLight = true;
  cfg = { ...DEFAULT_APPEARANCE, ...DEFAULT_SYNC };
  acceptedAppearance = { ...DEFAULT_APPEARANCE };
  acceptedSync = { ...DEFAULT_SYNC };
  writeQueues = new Map();

  async onload() {
    const legacy = await this.loadSection(LEGACY_FILE, null);
    const storedAppearance = await this.loadSection(APPEARANCE_FILE, legacy);
    const storedSync = await this.loadSection(SYNC_FILE, legacy);
    this.acceptedAppearance = normalizeAppearanceConfig(storedAppearance);
    this.acceptedSync = normalizeSyncPreferences(storedSync);
    this.cfg = { ...this.acceptedAppearance, ...this.acceptedSync };
    this.isLight = detectLightMode();

    this.runtime = new SyncRuntime({
      getEngine: () => this.engine,
    });
    this.initSetting();
    this.applyStyle(this.isLight);
    this.mountEngine();
    this.watchThemeMode();
    void this.runtime.setConfig(this.acceptedSync).catch(() => {});
  }

  async onunload() {
    if (this.settingsView) {
      this.settingsView.dispose();
      this.settingsView = null;
    }
    if (this.runtime) {
      try { void this.runtime.stop(); } catch (_) {}
      this.runtime = null;
    }
    if (this.themeObs) {
      try { this.themeObs.disconnect(); } catch (_) {}
      this.themeObs = null;
    }
    this.destroyEngine();
    if (this.styleEl) {
      this.styleEl.remove();
      this.styleEl = null;
    }
    const staleStyle = document.getElementById(STYLE_ID);
    if (staleStyle) staleStyle.remove();
  }

  async loadSection(name, fallback) {
    try {
      const stored = await this.loadData(name);
      if (isRecord(stored) && Object.keys(stored).length > 0) return stored;
    } catch (_) {}
    return isRecord(fallback) ? fallback : {};
  }

  persistSection(file, value) {
    const prior = this.writeQueues.get(file) || Promise.resolve();
    const write = prior.catch(() => {}).then(() => this.saveData(file, value));
    this.writeQueues.set(file, write.catch(() => {}));
    return write;
  }

  async saveAppearance(raw) {
    const next = pickAppearance(raw);
    try {
      await this.persistSection(APPEARANCE_FILE, next);
    } catch (_) {
      return false;
    }
    this.acceptedAppearance = next;
    this.cfg = { ...this.acceptedAppearance, ...this.acceptedSync };
    this.applyStyle(this.isLight);
    this.mountEngine();
    if (this.runtime) this.runtime.forceResync();
    return true;
  }

  async saveSync(raw) {
    const next = pickSync(raw);
    const enabledChanged = next.syncEnabled !== this.acceptedSync.syncEnabled;
    try {
      await this.persistSection(SYNC_FILE, next);
    } catch (_) {
      return false;
    }
    this.acceptedSync = next;
    this.cfg = { ...this.acceptedAppearance, ...this.acceptedSync };
    if (this.runtime) {
      try { await this.runtime.setConfig(next); } catch (_) {}
    }
    if (enabledChanged) this.mountEngine();
    if (enabledChanged && this.runtime) this.runtime.forceResync();
    return true;
  }

  destroyEngine() {
    if (this.engine && typeof this.engine.destroy === 'function') {
      try { this.engine.destroy(); } catch (_) {}
    }
    this.engine = null;
    if (this.canvas) {
      this.canvas.remove();
      this.canvas = null;
    }
    const staleCanvas = document.getElementById(CANVAS_ID);
    if (staleCanvas) staleCanvas.remove();
  }

  initSetting() {
    const adapter = {
      getAppearance: () => this.acceptedAppearance,
      getSync: () => this.acceptedSync,
      getSyncStatus: () => this.runtime.getState(),
      subscribeSync: listener => this.runtime.subscribe(listener),
      supportsSyncServer: () => this.runtime.supportsServer,
      saveAppearance: next => this.saveAppearance(next),
      saveSync: next => this.saveSync(next),
    };
    this.settingsView = createSettingsView(adapter, document);
    this.setting = new Setting({
      destroyCallback: () => this.settingsView?.onClose(),
    });
    this.setting.addItem({
      title: '跨屏同步',
      direction: 'row',
      createActionElement: () => this.settingsView.syncElement,
    });
    this.setting.addItem({
      title: '画面',
      description: '画面参数修改形成草稿，点击「保存」后生效；放弃只会丢弃草稿。',
      direction: 'row',
      createActionElement: () => this.settingsView.sceneElement,
    });
  }

  applyStyle(isLight) {
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      (document.head || document.documentElement).appendChild(style);
    }
    this.styleEl = style;

    const stageBg = isLight ? '#fafafa' : '#111114';
    const sharkOpacity = (this.cfg.opacity / 100).toFixed(2);
    const paperAlpha = (this.cfg.paperOpacity / 100).toFixed(2);
    const sidebarBg = isLight ? 'rgba(255, 255, 255, 0.62)' : 'rgba(20, 20, 24, 0.58)';
    const barBg = isLight ? 'rgba(255, 255, 255, 0.78)' : 'rgba(22, 22, 26, 0.76)';
    const paperBg = isLight ? `rgba(255, 255, 255, ${paperAlpha})` : `rgba(22, 22, 26, ${paperAlpha})`;

    style.textContent = `
      html, body {
        background: ${stageBg} !important;
        background-color: ${stageBg} !important;
      }
      #${CANVAS_ID} {
        position: fixed !important;
        inset: 0 !important;
        width: 100vw !important;
        height: 100vh !important;
        z-index: 0 !important;
        pointer-events: none !important;
        display: block !important;
        opacity: ${sharkOpacity} !important;
        font-family: ui-monospace, "SF Mono", Menlo, Monaco, Consolas, monospace !important;
      }
      #layouts,
      .toolbar,
      .status,
      .dock {
        position: relative !important;
        z-index: 1 !important;
      }
      .toolbar,
      .status,
      .dock {
        background-color: ${barBg} !important;
      }
      #layouts,
      .layout__center,
      .layout-tab-container,
      .protyle,
      .protyle-content,
      .protyle-background {
        background: transparent !important;
        background-color: transparent !important;
      }
      .protyle-wysiwyg {
        background-color: ${paperBg} !important;
        border-radius: 12px !important;
      }
      .layout__dockl,
      .layout__dockr,
      .layout__dockb,
      .sy__file,
      .sy__outline,
      .sy__backlink,
      .sy__bookmark,
      .sy__tag,
      .sy__graph {
        background-color: ${sidebarBg} !important;
      }
      .layout-tab-bar {
        background-color: ${barBg} !important;
      }
    `;
  }

  mountEngine() {
    const api = window.__AGY_ASCII_SHARKS_ENGINE__;
    if (!api || !document.body) return;
    this.destroyEngine();

    const canvas = document.createElement('canvas');
    canvas.id = CANVAS_ID;
    canvas.setAttribute('aria-hidden', 'true');
    document.body.prepend(canvas);
    this.canvas = canvas;

    const sharks = SHARK_POOL.slice(0, this.cfg.sharkCount);
    this.engine = new api.OceanEngine(canvas, sharks, {
      theme: this.isLight ? 'light' : 'dark',
      fish: this.cfg.fishCount,
      pointer: !this.cfg.syncEnabled,
      clearCentre: false,
      contain: true,
      maxDpr: 1.5,
      maxFps: this.cfg.fps,
      idleFps: this.cfg.fps,
      cellWidth: this.cfg.cellWidth,
    });
  }

  watchThemeMode() {
    try {
      this.themeObs = new MutationObserver(() => {
        const nextLight = detectLightMode();
        if (nextLight !== this.isLight) {
          this.isLight = nextLight;
          this.applyStyle(this.isLight);
          if (this.engine && this.engine.renderer) {
            this.engine.renderer.setTheme(this.isLight ? 'light' : 'dark');
          }
        }
      });
      this.themeObs.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme-mode', 'data-light-theme', 'data-dark-theme'],
      });
    } catch (_) {}
  }
}

module.exports = AsciiSharksPlugin;
