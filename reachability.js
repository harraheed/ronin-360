/* ============================================================================
 * RONIN 360 — Shared Physics Constants & Reachability-Verified Spawner
 * Works in both Browser (window.RoninReachability) and Node.js (module.exports)
 * ============================================================================ */
(function (root) {
  'use strict';

  const PHYSICS = {
    WIDTH: 960,
    HEIGHT: 540,
    GROUND_Y: 456,          // Floor surface where player's feet stand
    CEIL_Y: 46,
    PLAYER_X: 210,
    PLAYER_CENTER_OFFSET: 26, // Center of player relative to feet (y - 26)
    PLAYER_HIT_RADIUS: 18,

    // Variable-height jump + double jump physics
    GRAVITY: 2150,          // Normal fall & post-hold gravity (px/s^2)
    HOLD_GRAVITY: 640,      // Reduced gravity while holding Jump during ascent
    RELEASE_GRAVITY: 2950,  // Extra snap when Jump is released early while rising
    JUMP_VEL: -590,         // Ground jump initial velocity (px/s)
    MAX_JUMP_HOLD: 0.21,    // Max seconds Jump hold extends ground jump
    DOUBLE_JUMP_VEL: -575,  // Mid-air double jump velocity (px/s)
    MAX_DJ_HOLD: 0.17,      // Max seconds Jump hold extends double jump
    COYOTE_TIME: 0.08,      // Grace window after stepping off / landing
    JUMP_BUFFER: 0.11,      // Early jump press buffer before touching ground

    // 360-degree Laser Slash
    SLASH_RADIUS: 92,       // Generous 360° plasma reach from player center
    SLASH_ACTIVE: 0.17,     // Seconds the 360° blade hitbox stays active
    SLASH_COOLDOWN: 0.28,   // Total cycle time before next slash (active + recovery)
    SLASH_HIT_REFRESH: 0.09,// Remaining cooldown cap after slicing a target (snappy combos)
    SLASH_AIR_STALL_VY: 85, // Slight vertical hang on mid-air slash for crisp Fruit-Ninja feel
  };

  // Precomputed vertical reference points (all in canvas Y, smaller Y = higher up)
  const GROUND_CENTER_Y = PHYSICS.GROUND_Y - PHYSICS.PLAYER_CENTER_OFFSET; // 430

  // Compute exact apex gain for a full single jump and full double jump
  function computeJumpGain(v0, maxHold, holdG, normalG) {
    // Phase 1: holding jump for maxHold seconds
    const dy1 = -v0 * maxHold - 0.5 * holdG * maxHold * maxHold; // positive height gained
    const v1 = v0 + holdG * maxHold; // still negative (upward)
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

  // Max player center altitude (lowest Y)
  const SINGLE_APEX_CENTER_Y = GROUND_CENTER_Y - SINGLE_JUMP_STATS.height; // ~274
  const DOUBLE_APEX_CENTER_Y = SINGLE_APEX_CENTER_Y - DOUBLE_JUMP_STATS.height; // ~142

  // Safe obstacle Y band (with comfortable margin inside blade reach so NO frame-perfect timing is needed)
  // From ground (center 430), slash radius 92 easily reaches down to 456 and up to 350.
  // From double jump apex (center ~142), slash radius 92 easily reaches up to 50;
  // we cap highest target at Y = 112 so even an imperfect double jump easily slices it!
  const SAFE_BOUNDS = {
    GROUND_CENTER_Y,
    SINGLE_APEX_CENTER_Y,
    DOUBLE_APEX_CENTER_Y,
    MIN_TARGET_Y: 112,
    MAX_TARGET_Y: 422,
    GROUND_SLASH_TOP_Y: GROUND_CENTER_Y - (PHYSICS.SLASH_RADIUS - 22), // 360: hittable standing on ground
    SINGLE_SLASH_TOP_Y: SINGLE_APEX_CENTER_Y - (PHYSICS.SLASH_RADIUS - 30), // ~212: comfy single jump
    DOUBLE_SLASH_TOP_Y: DOUBLE_APEX_CENTER_Y - (PHYSICS.SLASH_RADIUS - 34), // ~84 -> clamped to 112
  };

  /**
   * Returns how many jumps (0 = standing, 1 = single jump, 2 = double jump)
   * are comfortably needed to slice a target at canvas coordinate targetY.
   */
  function requiredJumpsForY(targetY) {
    if (targetY >= SAFE_BOUNDS.GROUND_SLASH_TOP_Y) return 0;
    if (targetY >= SAFE_BOUNDS.SINGLE_SLASH_TOP_Y) return 1;
    return 2;
  }

  /**
   * Conservative time (seconds) to rise from ground to comfortably slice targetY.
   */
  function ascendTimeToY(targetY) {
    const jumps = requiredJumpsForY(targetY);
    if (jumps === 0) return 0;
    const neededCenterY = Math.min(GROUND_CENTER_Y, targetY + (PHYSICS.SLASH_RADIUS - 32));
    const neededGain = Math.max(0, GROUND_CENTER_Y - neededCenterY);

    if (jumps === 1) {
      // Conservative estimate: proportion of single-jump time to peak
      const ratio = Math.min(1, neededGain / Math.max(1, SINGLE_JUMP_STATS.height));
      // Solve roughly via sqrt ease-out (rising is faster initially)
      return SINGLE_JUMP_STATS.timeToPeak * (1 - Math.sqrt(Math.max(0, 1 - ratio))) + 0.04;
    }
    // Double jump: single jump near peak + part of double jump
    const remGain = Math.max(0, neededGain - SINGLE_JUMP_STATS.height * 0.92);
    const ratio2 = Math.min(1, remGain / Math.max(1, DOUBLE_JUMP_STATS.height));
    return (
      SINGLE_JUMP_STATS.timeToPeak * 0.92 +
      DOUBLE_JUMP_STATS.timeToPeak * (1 - Math.sqrt(Math.max(0, 1 - ratio2))) +
      0.06
    );
  }

  /**
   * Conservative time (seconds) to fall from slicing prevY back onto the ground.
   */
  function fallTimeFromY(prevY) {
    const jumps = requiredJumpsForY(prevY);
    if (jumps === 0) return 0;
    // Player center when slicing prevY could be up to prevY (if slashing slightly low)
    const estCenterY = Math.max(DOUBLE_APEX_CENTER_Y, Math.min(GROUND_CENTER_Y, prevY + 25));
    const dropDist = Math.max(0, GROUND_CENTER_Y - estCenterY);
    return Math.sqrt((2 * dropDist) / PHYSICS.GRAVITY) + 0.05;
  }

  /**
   * Computes guaranteed safe minimum time separation (seconds) between two
   * sequential sliceable targets when returning to ground in between.
   */
  function minGroundResetInterval(prevY, nextY, humanMargin) {
    const margin = humanMargin !== undefined ? humanMargin : 0.22;
    const fallT = fallTimeFromY(prevY);
    const riseT = ascendTimeToY(nextY);
    const slashFloor = PHYSICS.SLASH_COOLDOWN + 0.14;
    return Math.max(slashFloor, fallT + riseT + margin);
  }

  // Target visual/gameplay archetypes
  const TARGET_TYPES = [
    { id: 'bamboo',   label: 'BAMBOO DRONE',  radius: 23, points: 1, color: '#45e67a', rim: '#1a7a3c', core: '#caffd8' },
    { id: 'lantern',  label: 'CYBER LANTERN', radius: 24, points: 1, color: '#ffae34', rim: '#b35300', core: '#fff2b2' },
    { id: 'melon',    label: 'PLASMA MELON',  radius: 25, points: 2, color: '#ff4286', rim: '#27d96c', core: '#ffd1e3' },
    { id: 'shuriken', label: 'ARMORED CORE',  radius: 22, points: 2, color: '#78a2ff', rim: '#2f499c', core: '#e3ecff' },
  ];

  // Mode configurations
  const MODES = {
    zen: {
      baseSpeed: 295,
      maxSpeed: 465,
      speedRampPerSec: 2.2,
      lives: 5,
      bombsEnabled: false,
      humanMargin: 0.28,
      scoreMult: 1,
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
    },
  };

  /**
   * Reachability-Verified Wave Spawner
   * Guarantees every spawned sliceable target is 100% hittable under the game's
   * jump + double-jump + 360-slash physics, and any EMP Mine leaves a wide,
   * unobstructed corridor off the required trajectory.
   */
  class ReachableSpawner {
    constructor(modeName, rng) {
      this.modeName = MODES[modeName] ? modeName : 'arcade';
      this.cfg = MODES[this.modeName];
      this.rng = rng || Math.random;
      this.reset();
    }

    reset() {
      this.elapsed = 0;
      this.waveCount = 0;
      this.lastTargetY = GROUND_CENTER_Y - 20;
      this.nextSpawnX = PHYSICS.WIDTH + 140; // world X distance cue
      this.cooldownTimer = 0.55;             // seconds until next wave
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
      if (allowHighValue && r > 0.78) return TARGET_TYPES[2]; // melon
      if (allowHighValue && r > 0.58) return TARGET_TYPES[3]; // shuriken
      if (r > 0.45) return TARGET_TYPES[1];                   // lantern
      return TARGET_TYPES[0];                                 // bamboo
    }

    randRange(min, max) {
      return min + this.rng() * (max - min);
    }

    clampY(y) {
      return Math.max(SAFE_BOUNDS.MIN_TARGET_Y, Math.min(SAFE_BOUNDS.MAX_TARGET_Y, y));
    }

    /**
     * Generates the next verified wave of entities (targets + optional safe EMP mine).
     * Returns { entities: [...], nextDelay: seconds }
     */
    generateWave(score) {
      const speed = this.getCurrentSpeed();
      const startX = PHYSICS.WIDTH + 70;
      const entities = [];
      this.waveCount++;

      // Early waves stay friendly so players learn tap-jump, hold-jump, double-jump, and 360 slash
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
          bobAmp: 0,       // Keep exact predictable height (or tiny visual wobble <= 4px)
          bobPhase: this.rng() * Math.PI * 2,
          rot: this.rng() * Math.PI * 2,
          rotSpeed: (this.rng() > 0.5 ? 1 : -1) * this.randRange(1.2, 2.8),
          sliced: false,
          breached: false,
          hitPlayer: false,
        };
      };

      if (pattern === 'single_low') {
        const y = this.randRange(372, 420); // Hittable standing or tiny tap
        entities.push(makeTarget(startX, y));
        waveEndX = startX;
        waveEndY = y;
      } else if (pattern === 'single_mid') {
        const y = this.randRange(245, 345); // Variable hold single jump
        entities.push(makeTarget(startX, y));
        waveEndX = startX;
        waveEndY = y;
      } else if (pattern === 'single_high') {
        const y = this.randRange(125, 205); // Double jump showcase!
        entities.push(makeTarget(startX, y, TARGET_TYPES[2]));
        waveEndX = startX;
        waveEndY = y;
        usedHighJump = true;
      } else if (pattern === 'cluster_pair') {
        // Two targets tightly grouped inside a SINGLE 360° slash circle!
        const cy = this.randRange(165, 395);
        const angle = this.randRange(-0.9, 0.9);
        const sep = 34; // total distance 68px, comfortably inside SLASH_RADIUS*2 = 184px
        const groupId = `grp_${this.waveCount}`;
        const tType = this.pickTargetType(true);
        entities.push(makeTarget(startX, cy - Math.sin(angle) * sep, tType, groupId));
        entities.push(makeTarget(startX + Math.cos(angle) * sep * 1.15, cy + Math.sin(angle) * sep, tType, groupId));
        waveEndX = startX + Math.abs(Math.cos(angle) * sep * 1.15);
        waveEndY = cy;
        usedHighJump = cy < SAFE_BOUNDS.SINGLE_SLASH_TOP_Y;
      } else if (pattern === 'cluster_triple') {
        // Fruit-Ninja style triple ring: all 3 sliced in one glorious 360° spin!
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
        // Ascending 2-step: Single Jump -> Double Jump in one fluid aerial combo!
        // Step 1 at mid height (reached near top of single jump)
        const y1 = this.randRange(265, 310);
        // Step 2 higher (reached ~0.40s later using the double jump!)
        const y2 = this.randRange(135, 185);
        const dtCombo = 0.40; // > SLASH_COOLDOWN (0.28) and comfy double-jump climb time!
        const x2 = startX + speed * dtCombo;
        entities.push(makeTarget(startX, y1, TARGET_TYPES[0]));
        entities.push(makeTarget(x2, y2, TARGET_TYPES[2]));
        waveEndX = x2;
        waveEndY = y2;
        usedHighJump = true;
      } else if (pattern === 'fall_combo') {
        // Descending 2-step: Jump/Double-Jump to high target, then slice a low target as you fall!
        const y1 = this.randRange(145, 210);
        const dtFall = 0.40; // > SLASH_COOLDOWN; natural fall in 0.40s is ~0.5*2150*0.16 = 172px
        const y2 = this.clampY(y1 + 175); // Right along the natural descent path!
        const x2 = startX + speed * dtFall;
        entities.push(makeTarget(startX, y1, TARGET_TYPES[3]));
        entities.push(makeTarget(x2, y2, TARGET_TYPES[1]));
        waveEndX = x2;
        waveEndY = y2;
      } else if (pattern === 'ground_rush') {
        // Rhythm ground-level slash sequence (2 or 3 targets with safe slash recovery spacing)
        const count = this.rng() > 0.45 ? 3 : 2;
        const stepDt = PHYSICS.SLASH_COOLDOWN + 0.16; // 0.44s between slashes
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
        // Jump up -> Slice peak -> Slice low landing target (classic arcade flow!)
        const yLow1 = this.randRange(385, 418);
        const dtUp = 0.46; // Ground slash -> Single jump up
        const yMid = this.randRange(245, 290);
        const dtDown = 0.42; // Fall back toward ground
        const yLow2 = this.randRange(380, 418);
        const x2 = startX + speed * dtUp;
        const x3 = x2 + speed * dtDown;
        entities.push(makeTarget(startX, yLow1, TARGET_TYPES[0]));
        entities.push(makeTarget(x2, yMid, TARGET_TYPES[2]));
        entities.push(makeTarget(x3, yLow2, TARGET_TYPES[1]));
        waveEndX = x3;
        waveEndY = yLow2;
      }

      // Optional EMP Mine (red hazard bomb) — strictly placed AWAY from required slash zones
      // Only on single-target waves so there is NEVER an ambiguous collision with a multi-slice arc
      const canSpawnBomb =
        this.cfg.bombsEnabled &&
        score >= (this.cfg.bombUnlockScore || 8) &&
        (pattern === 'single_low' || pattern === 'single_high') &&
        this.rng() < 0.34;

      if (canSpawnBomb) {
        const mainTarget = entities[0];
        // Place mine vertically far from the target (> 200px away, safely outside SLASH_RADIUS + mine radius + margin)
        let bombY;
        if (mainTarget.y > 320) {
          // Target is low -> put mine up high so staying low to slice is 100% safe
          bombY = this.randRange(125, 195);
        } else {
          // Target is high -> put mine near ground at the same X (player is jumping high over it!)
          bombY = 415;
        }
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

      // Compute guaranteed safe delay before the NEXT wave can arrive!
      // Worst-case next wave could require a double-jump up to MIN_TARGET_Y (112)
      const waveSpanSec = (waveEndX - startX) / speed;
      const worstCaseNextY = SAFE_BOUNDS.MIN_TARGET_Y;
      const minGap = minGroundResetInterval(waveEndY, worstCaseNextY, this.cfg.humanMargin);
      // Add slight rhythmic variety on top of the guaranteed safe floor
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
