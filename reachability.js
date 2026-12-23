/* ============================================================================
 * RONIN 360 — Shared Physics Constants, Seeded PRNG & Reachability Spawner
 * Works in both Browser (window.RoninReachability) and Node.js (module.exports)
 * ============================================================================ */
(function (root) {
  'use strict';

  const PHYSICS = {
    WIDTH: 960,
    HEIGHT: 540,
    GROUND_Y: 456,            // Floor surface where player's feet stand
    CEIL_Y: 46,
    PLAYER_X: 210,
    PLAYER_CENTER_OFFSET: 26, // Center of player relative to feet (y - 26)
    PLAYER_HIT_RADIUS: 18,

    // Variable-height jump + double jump physics
    GRAVITY: 2150,            // Normal fall & post-hold gravity (px/s^2)
    HOLD_GRAVITY: 640,        // Reduced gravity while holding Jump during ascent
    RELEASE_GRAVITY: 2950,    // Extra snap when Jump is released early while rising
    JUMP_VEL: -590,           // Ground jump initial velocity (px/s)
    MAX_JUMP_HOLD: 0.21,      // Max seconds Jump hold extends ground jump
    DOUBLE_JUMP_VEL: -575,    // Mid-air double jump velocity (px/s)
    MAX_DJ_HOLD: 0.17,        // Max seconds Jump hold extends double jump
    COYOTE_TIME: 0.08,        // Grace window after stepping off / landing
    JUMP_BUFFER: 0.11,        // Early jump press buffer before touching ground

    // 360-degree Laser Slash & Competitive Timing Windows
    SLASH_RADIUS: 92,         // Generous 360° plasma reach from player center
    PERFECT_RADIUS: 54,       // Inner sweet-spot radius for 2x PERFECT SLASH!
    SLASH_ACTIVE: 0.17,       // Seconds the 360° blade hitbox stays active
    SLASH_COOLDOWN: 0.28,     // Total cycle time before next slash (active + recovery)
    SLASH_HIT_REFRESH: 0.09,  // Remaining cooldown cap after slicing a target
    SLASH_WHIFF_PENALTY: 0.09,// Extra recovery if you slash empty air (stops spamming)
    SLASH_AIR_STALL_VY: 85,   // Slight vertical hang on mid-air slash
  };

  const GROUND_CENTER_Y = PHYSICS.GROUND_Y - PHYSICS.PLAYER_CENTER_OFFSET; // 430

  function computeJumpGain(v0, maxHold, holdG, normalG) {
    const dy1 = -v0 * maxHold - 0.5 * holdG * maxHold * maxHold;
    const v1 = v0 + holdG * maxHold;
    const t2 = v1 < 0 ? (-v1) / normalG : 0;
    const dy2 = v1 < 0 ? (v1 * v1) / (2 * normalG) : 0;
    return {
      height: dy1 + dy2,
      timeToPeak: maxHold + t2,
    };
  }

  const SINGLE_JUMP_STATS = computeJumpGain(
    PHYSICS.JUMP_VEL,
    PHYSICS.MAX_JUMP_HOLD,
    PHYSICS.HOLD_GRAVITY,
    PHYSICS.GRAVITY
  );

  const DOUBLE_JUMP_STATS = computeJumpGain(
    PHYSICS.DOUBLE_JUMP_VEL,
    PHYSICS.MAX_DJ_HOLD,
    PHYSICS.HOLD_GRAVITY,
    PHYSICS.GRAVITY
  );

  const SINGLE_APEX_CENTER_Y = GROUND_CENTER_Y - SINGLE_JUMP_STATS.height;
  const DOUBLE_APEX_CENTER_Y = SINGLE_APEX_CENTER_Y - DOUBLE_JUMP_STATS.height;

  const SAFE_BOUNDS = {
    GROUND_CENTER_Y,
    SINGLE_APEX_CENTER_Y,
    DOUBLE_APEX_CENTER_Y,
    MIN_TARGET_Y: 112,
    MAX_TARGET_Y: 422,
    GROUND_SLASH_TOP_Y: GROUND_CENTER_Y - (PHYSICS.SLASH_RADIUS - 22),
    SINGLE_SLASH_TOP_Y: SINGLE_APEX_CENTER_Y - (PHYSICS.SLASH_RADIUS - 30),
    DOUBLE_SLASH_TOP_Y: DOUBLE_APEX_CENTER_Y - (PHYSICS.SLASH_RADIUS - 34),
  };

  // Deterministic string -> seeded Mulberry32 PRNG (for Daily Dojo & League Seed runs!)
  function hashSeedString(str) {
    let h = 2166136261 >>> 0;
    const s = String(str || 'ronin360');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function createSeededRng(seedStr) {
    let a = hashSeedString(seedStr);
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function getTodaySeedKey() {
    const now = new Date();
    const y = now.getUTCFullYear();
    const m = String(now.getUTCMonth() + 1).padStart(2, '0');
    const d = String(now.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function requiredJumpsForY(targetY) {
    if (targetY >= SAFE_BOUNDS.GROUND_SLASH_TOP_Y) return 0;
    if (targetY >= SAFE_BOUNDS.SINGLE_SLASH_TOP_Y) return 1;
    return 2;
  }

  function ascendTimeToY(targetY) {
    const jumps = requiredJumpsForY(targetY);
    if (jumps === 0) return 0;
    const neededCenterY = Math.min(GROUND_CENTER_Y, targetY + (PHYSICS.SLASH_RADIUS - 32));
    const neededGain = Math.max(0, GROUND_CENTER_Y - neededCenterY);

    if (jumps === 1) {
      const ratio = Math.min(1, neededGain / Math.max(1, SINGLE_JUMP_STATS.height));
      return SINGLE_JUMP_STATS.timeToPeak * (1 - Math.sqrt(Math.max(0, 1 - ratio))) + 0.04;
    }
    const remGain = Math.max(0, neededGain - SINGLE_JUMP_STATS.height * 0.92);
    const ratio2 = Math.min(1, remGain / Math.max(1, DOUBLE_JUMP_STATS.height));
    return (
      SINGLE_JUMP_STATS.timeToPeak * 0.92 +
      DOUBLE_JUMP_STATS.timeToPeak * (1 - Math.sqrt(Math.max(0, 1 - ratio2))) +
      0.06
    );
  }

  function fallTimeFromY(prevY) {
    const jumps = requiredJumpsForY(prevY);
    if (jumps === 0) return 0;
    const estCenterY = Math.max(DOUBLE_APEX_CENTER_Y, Math.min(GROUND_CENTER_Y, prevY + 25));
    const dropDist = Math.max(0, GROUND_CENTER_Y - estCenterY);
    return Math.sqrt((2 * dropDist) / PHYSICS.GRAVITY) + 0.05;
  }

  function minGroundResetInterval(prevY, nextY, humanMargin) {
    const margin = humanMargin !== undefined ? humanMargin : 0.22;
    const fallT = fallTimeFromY(prevY);
    const riseT = ascendTimeToY(nextY);
    const slashFloor = PHYSICS.SLASH_COOLDOWN + 0.14;
    return Math.max(slashFloor, fallT + riseT + margin);
  }

  const TARGET_TYPES = [
    { id: 'bamboo',   label: 'BAMBOO DRONE',  radius: 23, points: 1, color: '#45e67a', rim: '#1a7a3c', core: '#caffd8' },
    { id: 'lantern',  label: 'CYBER LANTERN', radius: 24, points: 1, color: '#ffae34', rim: '#b35300', core: '#fff2b2' },
    { id: 'melon',    label: 'PLASMA MELON',  radius: 25, points: 2, color: '#ff4286', rim: '#27d96c', core: '#ffd1e3' },
    { id: 'shuriken', label: 'ARMORED CORE',  radius: 22, points: 2, color: '#78a2ff', rim: '#2f499c', core: '#e3ecff' },
  ];

  const MODES = {
    zen: {
      baseSpeed: 295,
      maxSpeed: 465,
      speedRampPerSec: 2.2,
      lives: 5,
      bombsEnabled: false,
      humanMargin: 0.28,
      scoreMult: 1,
      seeded: false,
    },
    arcade: {
      baseSpeed: 335,
      maxSpeed: 575,
      speedRampPerSec: 3.4,
      lives: 3,
      bombsEnabled: true,
      bombUnlockScore: 8,
      humanMargin: 0.22,
      scoreMult: 1,
      seeded: false,
    },
    daily: {
      baseSpeed: 345,
      maxSpeed: 605,
      speedRampPerSec: 3.7,
      lives: 3,
      bombsEnabled: true,
      bombUnlockScore: 6,
      humanMargin: 0.21,
      scoreMult: 1,
      seeded: true,
    },
    master: {
      baseSpeed: 405,
      maxSpeed: 670,
      speedRampPerSec: 4.5,
      lives: 3,
      bombsEnabled: true,
      bombUnlockScore: 4,
      humanMargin: 0.17,
      scoreMult: 2,
      seeded: false,
    },
  };

  class ReachableSpawner {
    constructor(modeName, rngOrSeed) {
      this.modeName = MODES[modeName] ? modeName : 'arcade';
      this.cfg = MODES[this.modeName];
      if (typeof rngOrSeed === 'function') {
        this.rng = rngOrSeed;
        this.seedKey = null;
      } else if (typeof rngOrSeed === 'string' && rngOrSeed.length > 0) {
        this.seedKey = rngOrSeed;
        this.rng = createSeededRng(rngOrSeed);
      } else if (this.cfg.seeded) {
        this.seedKey = getTodaySeedKey();
        this.rng = createSeededRng(`ronin360-daily-${this.seedKey}`);
      } else {
        this.seedKey = null;
        this.rng = Math.random;
      }
      this.reset();
    }

    reset() {
      this.elapsed = 0;
      this.waveCount = 0;
      this.lastTargetY = GROUND_CENTER_Y - 20;
      this.cooldownTimer = 0.55;
      this.nextEntityId = 1;
    }

    getCurrentSpeed() {
      return Math.min(
        this.cfg.maxSpeed,
        this.cfg.baseSpeed + this.elapsed * this.cfg.speedRampPerSec
      );
    }

    pickTargetType(allowHighValue) {
      const r = this.rng();
      if (allowHighValue && r > 0.78) return TARGET_TYPES[2];
      if (allowHighValue && r > 0.58) return TARGET_TYPES[3];
      if (r > 0.45) return TARGET_TYPES[1];
      return TARGET_TYPES[0];
    }

    randRange(min, max) {
      return min + this.rng() * (max - min);
    }

    clampY(y) {
      return Math.max(SAFE_BOUNDS.MIN_TARGET_Y, Math.min(SAFE_BOUNDS.MAX_TARGET_Y, y));
    }

    generateWave(score) {
      const speed = this.getCurrentSpeed();
      const startX = PHYSICS.WIDTH + 70;
      const entities = [];
      this.waveCount++;

      let patternPool;
      if (this.waveCount <= 2) {
        patternPool = ['single_low', 'single_mid'];
      } else if (this.waveCount <= 5) {
        patternPool = ['single_low', 'single_mid', 'single_high', 'cluster_pair', 'stair_up'];
      } else {
        patternPool = [
          'single_low',
          'single_mid',
          'single_high',
          'cluster_pair',
          'cluster_triple',
          'stair_up',
          'fall_combo',
          'ground_rush',
          'apex_arc',
        ];
      }

      const pattern = patternPool[Math.floor(this.rng() * patternPool.length)];
      let waveEndX = startX;
      let waveEndY = this.lastTargetY;
      let usedHighJump = false;

      const makeTarget = (x, y, typeOverride, groupTag) => {
        const t = typeOverride || this.pickTargetType(this.waveCount > 2);
        const clampedY = this.clampY(y);
        return {
          id: this.nextEntityId++,
          kind: 'target',
          archetype: t.id,
          label: t.label,
          x,
          y: clampedY,
          baseY: clampedY,
          radius: t.radius,
          points: t.points,
          color: t.color,
          rim: t.rim,
          core: t.core,
          groupTag: groupTag || null,
          rot: this.rng() * Math.PI * 2,
          rotSpeed: (this.rng() > 0.5 ? 1 : -1) * this.randRange(1.2, 2.8),
          sliced: false,
          breached: false,
          hitPlayer: false,
        };
      };

      if (pattern === 'single_low') {
        const y = this.randRange(372, 420);
        entities.push(makeTarget(startX, y));
        waveEndX = startX;
        waveEndY = y;
      } else if (pattern === 'single_mid') {
        const y = this.randRange(245, 345);
        entities.push(makeTarget(startX, y));
        waveEndX = startX;
        waveEndY = y;
      } else if (pattern === 'single_high') {
        const y = this.randRange(125, 205);
        entities.push(makeTarget(startX, y, TARGET_TYPES[2]));
        waveEndX = startX;
        waveEndY = y;
        usedHighJump = true;
      } else if (pattern === 'cluster_pair') {
        const cy = this.randRange(165, 395);
        const angle = this.randRange(-0.9, 0.9);
        const sep = 34;
        const groupId = `grp_${this.waveCount}`;
        const tType = this.pickTargetType(true);
        entities.push(makeTarget(startX, cy - Math.sin(angle) * sep, tType, groupId));
        entities.push(makeTarget(startX + Math.cos(angle) * sep * 1.15, cy + Math.sin(angle) * sep, tType, groupId));
        waveEndX = startX + Math.abs(Math.cos(angle) * sep * 1.15);
        waveEndY = cy;
        usedHighJump = cy < SAFE_BOUNDS.SINGLE_SLASH_TOP_Y;
      } else if (pattern === 'cluster_triple') {
        const cy = this.randRange(185, 365);
        const r = 34;
        const cx = startX + r;
        const groupId = `grp_${this.waveCount}`;
        entities.push(makeTarget(cx, cy - r, TARGET_TYPES[1], groupId));
        entities.push(makeTarget(cx + r * 0.9, cy + r * 0.55, TARGET_TYPES[2], groupId));
        entities.push(makeTarget(cx - r * 0.85, cy + r * 0.55, TARGET_TYPES[0], groupId));
        waveEndX = cx + r;
        waveEndY = cy;
        usedHighJump = cy < SAFE_BOUNDS.SINGLE_SLASH_TOP_Y;
      } else if (pattern === 'stair_up') {
        const y1 = this.randRange(265, 310);
        const y2 = this.randRange(135, 185);
        const dtCombo = 0.40;
        const x2 = startX + speed * dtCombo;
        entities.push(makeTarget(startX, y1, TARGET_TYPES[0]));
        entities.push(makeTarget(x2, y2, TARGET_TYPES[2]));
        waveEndX = x2;
        waveEndY = y2;
        usedHighJump = true;
      } else if (pattern === 'fall_combo') {
        const y1 = this.randRange(145, 210);
        const dtFall = 0.40;
        const y2 = this.clampY(y1 + 175);
        const x2 = startX + speed * dtFall;
        entities.push(makeTarget(startX, y1, TARGET_TYPES[3]));
        entities.push(makeTarget(x2, y2, TARGET_TYPES[1]));
        waveEndX = x2;
        waveEndY = y2;
      } else if (pattern === 'ground_rush') {
        const count = this.rng() > 0.45 ? 3 : 2;
        const stepDt = PHYSICS.SLASH_COOLDOWN + 0.16;
        let cx = startX;
        let lastY = 400;
        for (let i = 0; i < count; i++) {
          lastY = this.randRange(375, 418);
          entities.push(makeTarget(cx, lastY));
          if (i < count - 1) cx += speed * stepDt;
        }
        waveEndX = cx;
        waveEndY = lastY;
      } else if (pattern === 'apex_arc') {
        const yLow1 = this.randRange(385, 418);
        const dtUp = 0.46;
        const yMid = this.randRange(245, 290);
        const dtDown = 0.42;
        const yLow2 = this.randRange(380, 418);
        const x2 = startX + speed * dtUp;
        const x3 = x2 + speed * dtDown;
        entities.push(makeTarget(startX, yLow1, TARGET_TYPES[0]));
        entities.push(makeTarget(x2, yMid, TARGET_TYPES[2]));
        entities.push(makeTarget(x3, yLow2, TARGET_TYPES[1]));
        waveEndX = x3;
        waveEndY = yLow2;
      }

      // Deterministic bomb unlock in Daily mode uses waveCount >= 5 so everyone sees identical mines!
      const bombReady = this.cfg.seeded
        ? this.waveCount >= 5
        : score >= (this.cfg.bombUnlockScore || 8);

      const canSpawnBomb =
        this.cfg.bombsEnabled &&
        bombReady &&
        (pattern === 'single_low' || pattern === 'single_high') &&
        this.rng() < 0.34;

      if (canSpawnBomb) {
        const mainTarget = entities[0];
        let bombY = mainTarget.y > 320 ? this.randRange(125, 195) : 415;
        if (Math.abs(bombY - mainTarget.y) >= PHYSICS.SLASH_RADIUS + 95) {
          entities.push({
            id: this.nextEntityId++,
            kind: 'bomb',
            archetype: 'emp_mine',
            label: 'EMP MINE',
            x: mainTarget.x + this.randRange(-12, 12),
            y: bombY,
            baseY: bombY,
            radius: 21,
            rot: 0,
            rotSpeed: 2.2,
            sliced: false,
            breached: false,
            hitPlayer: false,
          });
        }
      }

      const waveSpanSec = (waveEndX - startX) / speed;
      const worstCaseNextY = SAFE_BOUNDS.MIN_TARGET_Y;
      const minGap = minGroundResetInterval(waveEndY, worstCaseNextY, this.cfg.humanMargin);
      const extraBreath = usedHighJump ? this.randRange(0.12, 0.28) : this.randRange(0.08, 0.30);
      const nextDelay = waveSpanSec + minGap + extraBreath;

      this.lastTargetY = waveEndY;
      return {
        pattern,
        entities,
        nextDelay,
      };
    }
  }

  const api = {
    PHYSICS,
    SAFE_BOUNDS,
    SINGLE_JUMP_STATS,
    DOUBLE_JUMP_STATS,
    TARGET_TYPES,
    MODES,
    createSeededRng,
    getTodaySeedKey,
    requiredJumpsForY,
    ascendTimeToY,
    fallTimeFromY,
    minGroundResetInterval,
    ReachableSpawner,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.RoninReachability = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
