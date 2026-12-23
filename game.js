/* ============================================================================
 * RONIN 360 v2 — Flash Arcade Engine + Mobile Multi-Touch + Competitive Online
 * Fruit Ninja × Flappy Bird × Laser-Blade Ronin × Nearby Top 10 & Leagues
 * ============================================================================ */
(function () {
  'use strict';

  const {
    PHYSICS,
    SAFE_BOUNDS,
    MODES,
    ReachableSpawner,
    requiredJumpsForY,
    getTodaySeedKey,
  } = window.RoninReachability;
  const Audio = window.RoninAudio;
  const Online = window.RoninOnline;

  // Register PWA Service Worker when served over http(s)
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  // Blade color palettes
  const BLADE_THEMES = {
    cyan:    { main: '#00f0ff', glow: '#0099ff', core: '#ffffff', trail: 'rgba(0, 240, 255, 0.45)' },
    emerald: { main: '#39ff88', glow: '#00c853', core: '#f2fff7', trail: 'rgba(57, 255, 136, 0.45)' },
    crimson: { main: '#ff3b5c', glow: '#d5002b', core: '#fff0f3', trail: 'rgba(255, 59, 92, 0.48)' },
    gold:    { main: '#ffe14d', glow: '#ff9800', core: '#fffdf0', trail: 'rgba(255, 225, 77, 0.48)' },
    violet:  { main: '#d56bff', glow: '#7b2cff', core: '#faf0ff', trail: 'rgba(213, 107, 255, 0.48)' },
  };

  // DOM Elements
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      const rad = Math.min(typeof r === 'number' ? r : 0, Math.abs(w) / 2, Math.abs(h) / 2);
      this.moveTo(x + rad, y);
      this.arcTo(x + w, y, x + w, y + h, rad);
      this.arcTo(x + w, y + h, x, y + h, rad);
      this.arcTo(x, y + h, x, y, rad);
      this.arcTo(x, y, x + w, y, rad);
      this.closePath();
      return this;
    };
  }

  const ui = {
    stageFrame: document.getElementById('stageFrame'),
    hud: document.getElementById('hud'),
    hudModeBadge: document.getElementById('hudModeBadge'),
    controlsStrip: document.getElementById('controlsStrip'),
    splitTouch: document.getElementById('splitTouch'),
    touchZoneLeft: document.getElementById('touchZoneLeft'),
    touchZoneRight: document.getElementById('touchZoneRight'),
    rivalToast: document.getElementById('rivalToast'),
    livesBox: document.getElementById('livesBox'),
    pipGround: document.getElementById('pipGround'),
    pipDouble: document.getElementById('pipDouble'),
    scoreValue: document.getElementById('scoreValue'),
    bestValue: document.getElementById('bestValue'),
    comboBadge: document.getElementById('comboBadge'),
    comboText: document.getElementById('comboText'),
    titleOverlay: document.getElementById('titleOverlay'),
    pauseOverlay: document.getElementById('pauseOverlay'),
    gameOverOverlay: document.getElementById('gameOverOverlay'),
    hubOverlay: document.getElementById('hubOverlay'),
    inputHandle: document.getElementById('inputHandle'),
    activeLeaguePill: document.getElementById('activeLeaguePill'),
    activeLeagueText: document.getElementById('activeLeagueText'),
    btnClearLeague: document.getElementById('btnClearLeague'),
    titleBest: document.getElementById('titleBest'),
    titleBestCombo: document.getElementById('titleBestCombo'),
    dailySeedLabel: document.getElementById('dailySeedLabel'),
    goScore: document.getElementById('goScore'),
    goBest: document.getElementById('goBest'),
    goSliced: document.getElementById('goSliced'),
    goCombo: document.getElementById('goCombo'),
    goSyncStatus: document.getElementById('goSyncStatus'),
    gameOverReason: document.getElementById('gameOverReason'),
    newRecordBanner: document.getElementById('newRecordBanner'),
    chkDebugArcs: document.getElementById('chkDebugArcs'),
    btnFullscreen: document.getElementById('btnFullscreen'),
    btnMusic: document.getElementById('btnMusic'),
    btnSound: document.getElementById('btnSound'),
    btnPause: document.getElementById('btnPause'),
    btnStart: document.getElementById('btnStart'),
    btnOpenHub: document.getElementById('btnOpenHub'),
    btnCloseHub: document.getElementById('btnCloseHub'),
    btnOverBoards: document.getElementById('btnOverBoards'),
    btnResume: document.getElementById('btnResume'),
    btnRestartPause: document.getElementById('btnRestartPause'),
    btnMenuPause: document.getElementById('btnMenuPause'),
    btnRetry: document.getElementById('btnRetry'),
    btnMenuOver: document.getElementById('btnMenuOver'),
    bladeSwatches: document.getElementById('bladeSwatches'),
    modePills: document.getElementById('modePills'),

    // Competitive Hub UI
    hubTabs: document.getElementById('hubTabs'),
    hubModeFilterRow: document.getElementById('hubModeFilterRow'),
    hubModeFilter: document.getElementById('hubModeFilter'),
    btnRefreshGps: document.getElementById('btnRefreshGps'),
    panelLeaderboard: document.getElementById('panelLeaderboard'),
    panelLeagues: document.getElementById('panelLeagues'),
    boardStatus: document.getElementById('boardStatus'),
    boardList: document.getElementById('boardList'),
    nearbyPrivacyNote: document.getElementById('nearbyPrivacyNote'),
    inputLeagueName: document.getElementById('inputLeagueName'),
    selectLeagueMode: document.getElementById('selectLeagueMode'),
    chkLeagueWeekly: document.getElementById('chkLeagueWeekly'),
    btnCreateLeague: document.getElementById('btnCreateLeague'),
    inputLeagueCode: document.getElementById('inputLeagueCode'),
    btnJoinLeague: document.getElementById('btnJoinLeague'),
    leagueMsg: document.getElementById('leagueMsg'),
    myLeaguesBar: document.getElementById('myLeaguesBar'),
    leagueDetail: document.getElementById('leagueDetail'),
    leagueDetailName: document.getElementById('leagueDetailName'),
    leagueDetailMeta: document.getElementById('leagueDetailMeta'),
    btnCopyLeagueLink: document.getElementById('btnCopyLeagueLink'),
    btnPlayLeague: document.getElementById('btnPlayLeague'),
    leagueBoardList: document.getElementById('leagueBoardList'),
  };

  // Safe haptic helper for mobile devices
  function vibrate(pattern) {
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch (_) {}
  }

  // Storage helpers
  const STORE_KEY = 'ronin360_save_v2';
  function loadSave() {
    try {
      const raw = localStorage.getItem(STORE_KEY) || localStorage.getItem('ronin360_save_v1');
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return { bestScore: 0, bestCombo: 0, blade: 'cyan', mode: 'arcade' };
  }
  function writeSave(data) {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
    } catch (_) {}
  }

  const save = loadSave();
  let selectedBlade = BLADE_THEMES[save.blade] ? save.blade : 'cyan';
  let selectedMode = MODES[save.mode] ? save.mode : 'arcade';

  // Competitive Hub state
  const hubState = {
    open: false,
    returnScreen: 'title',
    activeTab: 'nearby',    // 'nearby' | 'leagues' | 'daily' | 'global'
    boardMode: 'arcade',    // 'arcade' | 'daily' | 'master'
    selectedLeague: null,   // { code, name, mode, ... }
  };

  // Game State
  const state = {
    screen: 'title', // 'title' | 'playing' | 'paused' | 'gameover'
    time: 0,
    runStartPerf: 0,
    runDurationMs: 0,
    score: 0,
    combo: 0,
    maxCombo: 0,
    slicedCount: 0,
    perfectCount: 0,
    lives: 3,
    maxLives: 3,
    hitstop: 0,
    shakeTime: 0,
    shakeMag: 0,
    flashAlpha: 0,
    flashColor: '#ffffff',
    breachFlash: 0,
    debugArcs: false,
    overdrive: false,
    lastDeathReason: 'BLADE SHATTERED',
    gameOverLockout: 0,
    rivalsQueue: [],
    rivalToastTimer: 0,
    touchHintTimer: 0,
  };

  let spawner = new ReachableSpawner(selectedMode);

  // Player state
  const player = {
    x: PHYSICS.PLAYER_X,
    y: PHYSICS.GROUND_Y,
    vy: 0,
    onGround: true,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    slashBufferTimer: 0,

    jumpsUsed: 0,
    isHoldingJump: false,
    jumpHoldTimer: 0,
    maxHoldForCurrentJump: PHYSICS.MAX_JUMP_HOLD,
    doubleJumpSpin: 0,

    slashTimer: 0,
    slashCooldown: 0,
    slashHitsThisSwing: 0,
    slashActiveFlag: false,
    slashId: 0,
    slashAngleStart: 0,

    invulnTimer: 0,
    runCycle: 0,
    scarfNodes: [],
    afterimages: [],
  };

  function resetScarf() {
    player.scarfNodes = [];
    for (let i = 0; i < 8; i++) {
      player.scarfNodes.push({ x: player.x - i * 8, y: player.y - 36 });
    }
  }

  let obstacles = [];
  let slicedHalves = [];
  let particles = [];
  let shockwaves = [];
  let popups = [];
  let petals = [];

  const clouds = Array.from({ length: 6 }, (_, i) => ({
    x: i * 190 + Math.random() * 80,
    y: 48 + Math.random() * 120,
    w: 95 + Math.random() * 90,
    h: 22 + Math.random() * 18,
    speed: 12 + Math.random() * 14,
  }));

  const pagodas = Array.from({ length: 7 }, (_, i) => ({
    x: i * 175,
    h: 110 + (i % 3) * 42 + Math.random() * 20,
    tiers: 2 + (i % 3),
    w: 58 + (i % 2) * 18,
  }));

  const toriis = Array.from({ length: 4 }, (_, i) => ({
    x: i * 290 + 60,
    scale: 0.85 + (i % 2) * 0.25,
  }));

  let groundScroll = 0;

  function initPetals() {
    petals = Array.from({ length: 22 }, () => ({
      x: Math.random() * PHYSICS.WIDTH,
      y: Math.random() * (PHYSICS.GROUND_Y - 30),
      size: 3 + Math.random() * 4,
      vx: -(45 + Math.random() * 65),
      vy: 15 + Math.random() * 28,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 4,
      tint: Math.random() > 0.35 ? '#ff79a8' : '#ffd1dc',
    }));
  }
  initPetals();
  resetScarf();

  // ==========================================================================
  // INPUT HANDLING (Keyboard, Mouse, Multi-Touch Split Screen)
  // ==========================================================================
  const JUMP_KEYS = new Set(['Space', 'KeyW', 'ArrowUp']);
  const SLASH_KEYS = new Set(['KeyJ', 'KeyX', 'KeyZ', 'KeyK', 'KeyF', 'ShiftLeft', 'ShiftRight', 'Enter']);

  function isTypingInInput() {
    const el = document.activeElement;
    return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT');
  }

  function onJumpPress() {
    Audio.unlock();
    if (state.screen !== 'playing' || hubState.open) return;
    player.isHoldingJump = true;
    player.jumpBufferTimer = PHYSICS.JUMP_BUFFER;
    tryExecuteJump();
  }

  function onJumpRelease() {
    player.isHoldingJump = false;
  }

  function onSlashPress() {
    Audio.unlock();
    if (state.screen !== 'playing' || hubState.open) return;
    player.slashBufferTimer = 0.09;
    tryExecuteSlash();
  }

  function tryExecuteJump() {
    if (player.onGround || player.coyoteTimer > 0) {
      player.vy = PHYSICS.JUMP_VEL;
      player.onGround = false;
      player.coyoteTimer = 0;
      player.jumpBufferTimer = 0;
      player.jumpsUsed = 1;
      player.jumpHoldTimer = 0;
      player.maxHoldForCurrentJump = PHYSICS.MAX_JUMP_HOLD;
      player.doubleJumpSpin = 0;

      Audio.playJump(false);
      vibrate(8);
      spawnDustBurst(player.x, PHYSICS.GROUND_Y, 9, '#d8e4ff');
      updateJumpPips();
      return true;
    }

    if (player.jumpsUsed === 1) {
      player.vy = PHYSICS.DOUBLE_JUMP_VEL;
      player.jumpBufferTimer = 0;
      player.jumpsUsed = 2;
      player.jumpHoldTimer = 0;
      player.maxHoldForCurrentJump = PHYSICS.MAX_DJ_HOLD;
      player.doubleJumpSpin = Math.PI * 2;

      const blade = getActiveBladeTheme();
      Audio.playJump(true);
      vibrate(14);
      shockwaves.push({
        x: player.x,
        y: player.y - 6,
        radius: 10,
        maxRadius: 56,
        color: blade.main,
        alpha: 0.9,
        lineWidth: 4,
        flatY: true,
      });
      spawnSparks(player.x, player.y - 6, blade.main, 12, 180);
      updateJumpPips();
      return true;
    }

    return false;
  }

  function tryExecuteSlash() {
    if (player.slashCooldown > 0) return false;
    player.slashTimer = PHYSICS.SLASH_ACTIVE;
    player.slashCooldown = PHYSICS.SLASH_COOLDOWN;
    player.slashBufferTimer = 0;
    player.slashHitsThisSwing = 0;
    player.slashActiveFlag = true;
    player.slashId++;
    player.slashAngleStart = Math.random() * Math.PI * 0.4;

    if (!player.onGround && player.vy > PHYSICS.SLASH_AIR_STALL_VY) {
      player.vy = PHYSICS.SLASH_AIR_STALL_VY;
    }

    const blade = getActiveBladeTheme();
    Audio.playSlash(state.overdrive);
    shockwaves.push({
      x: player.x,
      y: player.y - PHYSICS.PLAYER_CENTER_OFFSET,
      radius: PHYSICS.SLASH_RADIUS * 0.62,
      maxRadius: PHYSICS.SLASH_RADIUS * 1.12,
      color: blade.main,
      alpha: 0.65,
      lineWidth: 4,
      flatY: false,
    });

    checkSlashCollisions();
    return true;
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat || isTypingInInput()) return;

    if (e.code === 'Escape') {
      if (hubState.open) { closeHub(); return; }
      if (state.screen === 'playing') pauseGame();
      else if (state.screen === 'paused') resumeGame();
      return;
    }

    if (hubState.open) return;

    if (e.code === 'KeyP') {
      if (state.screen === 'playing') pauseGame();
      else if (state.screen === 'paused') resumeGame();
      return;
    }

    if (e.code === 'KeyM') { toggleMusic(); return; }

    if (e.code === 'KeyD') {
      state.debugArcs = !state.debugArcs;
      ui.chkDebugArcs.checked = state.debugArcs;
      return;
    }

    if (e.code === 'KeyR' && (state.screen === 'gameover' || state.screen === 'paused')) {
      startGame();
      return;
    }

    if (state.screen === 'title' && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault();
      startGame();
      return;
    }

    if (state.screen === 'gameover' && e.code === 'Space' && state.gameOverLockout <= 0) {
      e.preventDefault();
      startGame();
      return;
    }

    if (JUMP_KEYS.has(e.code)) {
      e.preventDefault();
      onJumpPress();
    } else if (SLASH_KEYS.has(e.code)) {
      e.preventDefault();
      onSlashPress();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (JUMP_KEYS.has(e.code)) onJumpRelease();
  });

  // Desktop mouse controls
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('mousedown', (e) => {
    if (state.screen !== 'playing' || hubState.open) return;
    if (e.button === 0) onJumpPress();
    else if (e.button === 2) onSlashPress();
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) onJumpRelease();
  });

  // Mobile Split-Screen Multi-Touch Zones (independent left/right thumb tracking!)
  let activeJumpPointerId = null;

  ui.touchZoneLeft.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    activeJumpPointerId = e.pointerId;
    ui.touchZoneLeft.classList.add('pressed-left');
    onJumpPress();
  });
  const endLeftTouch = (e) => {
    if (activeJumpPointerId === e.pointerId || activeJumpPointerId === null) {
      activeJumpPointerId = null;
      ui.touchZoneLeft.classList.remove('pressed-left');
      onJumpRelease();
    }
  };
  ui.touchZoneLeft.addEventListener('pointerup', endLeftTouch);
  ui.touchZoneLeft.addEventListener('pointercancel', endLeftTouch);
  ui.touchZoneLeft.addEventListener('pointerleave', endLeftTouch);

  ui.touchZoneRight.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    ui.touchZoneRight.classList.add('pressed-right');
    onSlashPress();
    setTimeout(() => ui.touchZoneRight.classList.remove('pressed-right'), 110);
  });

  // Fullscreen toggle
  ui.btnFullscreen.addEventListener('click', () => {
    const target = ui.stageFrame || document.documentElement;
    if (!document.fullscreenElement) {
      if (target.requestFullscreen) target.requestFullscreen().catch(() => {});
    } else {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
    }
  });

  // UI Button Bindings
  ui.btnStart.addEventListener('click', startGame);
  ui.btnResume.addEventListener('click', resumeGame);
  ui.btnRestartPause.addEventListener('click', startGame);
  ui.btnMenuPause.addEventListener('click', showTitle);
  ui.btnRetry.addEventListener('click', startGame);
  ui.btnMenuOver.addEventListener('click', showTitle);
  ui.btnPause.addEventListener('click', () => {
    if (state.screen === 'playing') pauseGame();
    else if (state.screen === 'paused') resumeGame();
  });
  ui.btnMusic.addEventListener('click', toggleMusic);
  ui.btnSound.addEventListener('click', toggleSound);
  ui.chkDebugArcs.addEventListener('change', (e) => {
    state.debugArcs = e.target.checked;
  });

  // Handle input
  ui.inputHandle.value = Online.getIdentity().handle;
  ui.inputHandle.addEventListener('change', () => {
    const clean = Online.setHandle(ui.inputHandle.value);
    ui.inputHandle.value = clean;
    Online.syncProfile(selectedBlade).catch(() => {});
  });

  // Blade crystal swatches
  ui.bladeSwatches.addEventListener('click', (e) => {
    const btn = e.target.closest('.swatch');
    if (!btn) return;
    selectedBlade = btn.dataset.blade;
    save.blade = selectedBlade;
    writeSave(save);
    syncPickerUI();
    Audio.playSlash(false);
  });

  // Mode selector
  ui.modePills.addEventListener('click', (e) => {
    const btn = e.target.closest('.mode-pill');
    if (!btn) return;
    selectedMode = btn.dataset.mode;
    save.mode = selectedMode;
    writeSave(save);
    syncPickerUI();
  });

  ui.btnClearLeague.addEventListener('click', () => {
    Online.setActiveLeague(null);
    hubState.selectedLeague = null;
    updateActiveLeaguePill();
  });

  function syncPickerUI() {
    ui.bladeSwatches.querySelectorAll('.swatch').forEach((el) => {
      el.classList.toggle('active', el.dataset.blade === selectedBlade);
    });
    ui.modePills.querySelectorAll('.mode-pill').forEach((el) => {
      el.classList.toggle('active', el.dataset.mode === selectedMode);
    });
    const theme = BLADE_THEMES[selectedBlade];
    document.documentElement.style.setProperty('--accent', theme.main);
    ui.titleBest.textContent = save.bestScore;
    ui.titleBestCombo.textContent = save.bestCombo;
    ui.bestValue.textContent = save.bestScore;
    ui.dailySeedLabel.textContent = `Daily Seed: ${getTodaySeedKey()}`;
    updateActiveLeaguePill();
  }

  function updateActiveLeaguePill() {
    const code = Online.getIdentity().activeLeagueCode;
    if (code) {
      const name = hubState.selectedLeague && hubState.selectedLeague.code === code
        ? hubState.selectedLeague.name
        : code;
      ui.activeLeagueText.textContent = `⚔ ACTIVE LEAGUE: ${name} (${code})`;
      ui.activeLeaguePill.classList.remove('hidden');
    } else {
      ui.activeLeaguePill.classList.add('hidden');
    }
  }

  function toggleMusic() {
    Audio.musicEnabled = !Audio.musicEnabled;
    ui.btnMusic.classList.toggle('muted', !Audio.musicEnabled);
    if (Audio.musicEnabled && state.screen === 'playing') {
      Audio.unlock();
      Audio.startMusic();
    }
  }

  function toggleSound() {
    Audio.sfxEnabled = !Audio.sfxEnabled;
    ui.btnSound.classList.toggle('muted', !Audio.sfxEnabled);
    ui.btnSound.textContent = Audio.sfxEnabled ? '🔊' : '🔇';
  }

  // ==========================================================================
  // COMPETITIVE HUB (Nearby Top 10, Global, Daily, Custom Leagues)
  // ==========================================================================
  ui.btnOpenHub.addEventListener('click', () => openHub('nearby'));
  ui.btnOverBoards.addEventListener('click', () => {
    const prefTab = Online.getIdentity().activeLeagueCode ? 'leagues' : (selectedMode === 'daily' ? 'daily' : 'nearby');
    openHub(prefTab);
  });
  ui.btnCloseHub.addEventListener('click', closeHub);

  ui.hubTabs.addEventListener('click', (e) => {
    const tab = e.target.closest('.hub-tab');
    if (!tab) return;
    setHubTab(tab.dataset.tab);
  });

  ui.hubModeFilter.addEventListener('click', (e) => {
    const pill = e.target.closest('.mini-pill');
    if (!pill) return;
    hubState.boardMode = pill.dataset.boardMode;
    ui.hubModeFilter.querySelectorAll('.mini-pill').forEach((el) => {
      el.classList.toggle('active', el.dataset.boardMode === hubState.boardMode);
    });
    refreshLeaderboardTab();
  });

  ui.btnRefreshGps.addEventListener('click', async () => {
    ui.boardStatus.textContent = 'Requesting coarse location (~2.5 km grid)...';
    try {
      await Online.ensureCoarseLocation(true);
      await Online.syncProfile(selectedBlade);
      await refreshLeaderboardTab();
    } catch (err) {
      ui.boardStatus.textContent = `Location unavailable (${err.message}). Using approximate region if available.`;
    }
  });

  ui.btnCreateLeague.addEventListener('click', async () => {
    const name = ui.inputLeagueName.value.trim();
    if (name.length < 2) {
      setLeagueMsg('Enter a league name (2+ characters).', true);
      return;
    }
    setLeagueMsg('Creating league...', false);
    try {
      const res = await Online.createLeague({
        name,
        mode: ui.selectLeagueMode.value,
        weeklyReset: ui.chkLeagueWeekly.checked,
        blade: selectedBlade,
      });
      ui.inputLeagueName.value = '';
      setLeagueMsg(`Created "${res.name}" — Code: ${res.code}`, false);
      await refreshLeaguesTab(res.code);
    } catch (err) {
      setLeagueMsg(err.message || 'Could not create league', true);
    }
  });

  ui.btnJoinLeague.addEventListener('click', async () => {
    const code = ui.inputLeagueCode.value.trim().toUpperCase();
    if (code.length !== 6) {
      setLeagueMsg('Enter a valid 6-character league code.', true);
      return;
    }
    setLeagueMsg(`Joining ${code}...`, false);
    try {
      const res = await Online.joinLeague({ code, blade: selectedBlade });
      ui.inputLeagueCode.value = '';
      setLeagueMsg(`Joined "${res.name}" (${res.code})!`, false);
      await refreshLeaguesTab(res.code);
    } catch (err) {
      setLeagueMsg(err.message || 'League not found', true);
    }
  });

  ui.btnCopyLeagueLink.addEventListener('click', async () => {
    if (!hubState.selectedLeague) return;
    const code = hubState.selectedLeague.code;
    const url = Online.buildLeagueShareUrl(code);
    try {
      if (navigator.share && /Mobi|Android|iPhone/i.test(navigator.userAgent)) {
        await navigator.share({
          title: `Join ${hubState.selectedLeague.name} on RONIN 360°`,
          text: `Beat my score in ${hubState.selectedLeague.name}! Code: ${code}`,
          url,
        });
        setLeagueMsg('Shared invite!', false);
        return;
      }
      await navigator.clipboard.writeText(url);
      setLeagueMsg(`Copied invite link (${code})!`, false);
    } catch (_) {
      prompt('Copy this league invite link:', url);
    }
  });

  ui.btnPlayLeague.addEventListener('click', () => {
    if (!hubState.selectedLeague) return;
    const lg = hubState.selectedLeague;
    Online.setActiveLeague(lg.code);
    if (MODES[lg.mode]) {
      selectedMode = lg.mode;
      save.mode = selectedMode;
      writeSave(save);
      syncPickerUI();
    }
    closeHub();
    startGame();
  });

  function setLeagueMsg(text, isErr) {
    ui.leagueMsg.textContent = text;
    ui.leagueMsg.classList.toggle('error', !!isErr);
  }

  function openHub(initialTab) {
    hubState.open = true;
    hubState.returnScreen = state.screen;
    ui.hubOverlay.classList.remove('hidden');
    if (selectedMode === 'arcade' || selectedMode === 'daily' || selectedMode === 'master') {
      hubState.boardMode = selectedMode;
      ui.hubModeFilter.querySelectorAll('.mini-pill').forEach((el) => {
        el.classList.toggle('active', el.dataset.boardMode === hubState.boardMode);
      });
    }
    setHubTab(initialTab || 'nearby');
  }

  function closeHub() {
    hubState.open = false;
    ui.hubOverlay.classList.add('hidden');
    updateActiveLeaguePill();
  }

  function setHubTab(tabName) {
    hubState.activeTab = tabName;
    ui.hubTabs.querySelectorAll('.hub-tab').forEach((el) => {
      el.classList.toggle('active', el.dataset.tab === tabName);
    });

    const isLeagues = tabName === 'leagues';
    const isNearby = tabName === 'nearby';
    const isDaily = tabName === 'daily';

    ui.panelLeagues.classList.toggle('hidden', !isLeagues);
    ui.panelLeaderboard.classList.toggle('hidden', isLeagues);
    ui.hubModeFilterRow.classList.toggle('hidden', isLeagues || isDaily);
    ui.btnRefreshGps.classList.toggle('hidden', !isNearby);
    ui.nearbyPrivacyNote.classList.toggle('hidden', !isNearby);

    if (isLeagues) {
      refreshLeaguesTab(Online.getIdentity().activeLeagueCode);
    } else {
      refreshLeaderboardTab();
    }
  }

  function renderBoardRows(container, rows, showDistance) {
    container.innerHTML = '';
    const myId = Online.getIdentity().playerId;

    if (!rows || rows.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'hub-status';
      empty.textContent = 'No ranked runs here yet — play a run to claim #1!';
      container.appendChild(empty);
      return;
    }

    rows.forEach((row) => {
      const div = document.createElement('div');
      const isMe = row.player_id === myId;
      div.className = `board-row rank-${row.rank}${isMe ? ' is-me' : ''}`;

      const medal = row.rank === 1 ? '👑' : `#${row.rank}`;
      const bladeHex = (BLADE_THEMES[row.blade] || BLADE_THEMES.cyan).main;
      const distText = showDistance && row.distance_km != null
        ? (row.distance_km <= 3 ? '< 3 km' : `~${row.distance_km} km`)
        : '';
      const subParts = [];
      if (row.city) subParts.push(row.city);
      if (distText) subParts.push(distText);
      const subStr = subParts.join(' · ');

      const rankEl = document.createElement('div');
      rankEl.className = 'board-rank';
      rankEl.textContent = medal;

      const playerEl = document.createElement('div');
      playerEl.className = 'board-player';
      const dot = document.createElement('span');
      dot.className = 'blade-dot';
      dot.style.background = bladeHex;
      const nameWrap = document.createElement('div');
      nameWrap.style.minWidth = '0';
      const nameEl = document.createElement('div');
      nameEl.className = 'board-name';
      nameEl.textContent = row.handle + (isMe ? ' (YOU)' : '');
      nameWrap.appendChild(nameEl);
      if (subStr) {
        const subEl = document.createElement('div');
        subEl.className = 'board-sub';
        subEl.textContent = subStr;
        nameWrap.appendChild(subEl);
      }
      playerEl.appendChild(dot);
      playerEl.appendChild(nameWrap);

      const metaEl = document.createElement('div');
      metaEl.className = 'board-meta';
      metaEl.textContent = `${row.max_combo || 0}× CMB · ${row.perfects || 0}★`;

      const scoreEl = document.createElement('div');
      scoreEl.className = 'board-score';
      scoreEl.textContent = String(row.best_score || 0);

      div.appendChild(rankEl);
      div.appendChild(playerEl);
      div.appendChild(metaEl);
      div.appendChild(scoreEl);
      container.appendChild(div);
    });
  }

  async function refreshLeaderboardTab() {
    const tab = hubState.activeTab;
    const mode = tab === 'daily' ? 'daily' : hubState.boardMode;
    const seedKey = mode === 'daily' ? getTodaySeedKey() : null;

    ui.boardList.innerHTML = '';
    ui.boardStatus.textContent = 'Fetching live Dojo rankings...';

    try {
      if (tab === 'nearby') {
        const res = await Online.getNearbyLeaderboard(mode, seedKey);
        if (res.needsLocation) {
          ui.boardStatus.textContent = 'Click "Update Local GPS" above to find the 10 closest players near you!';
          return;
        }
        const locLabel = res.location.city ? `${res.location.city} (~2.5 km grid)` : '~2.5 km local grid';
        ui.boardStatus.textContent = `10 Closest Ronins to ${locLabel} • ${mode.toUpperCase()}`;
        renderBoardRows(ui.boardList, res.entries, true);
      } else {
        const rows = await Online.getGlobalLeaderboard(mode, seedKey, 25);
        ui.boardStatus.textContent = tab === 'daily'
          ? `Today's Daily Seed (${seedKey}) — Everyone faces the exact same waves!`
          : `Global Top 25 • ${mode.toUpperCase()}`;
        renderBoardRows(ui.boardList, rows, false);
      }
    } catch (err) {
      ui.boardStatus.textContent = `Offline or unavailable: ${err.message}`;
    }
  }

  async function refreshLeaguesTab(selectCode) {
    ui.myLeaguesBar.innerHTML = '';
    try {
      const leagues = await Online.getMyLeagues();
      if (leagues.length === 0) {
        ui.myLeaguesBar.innerHTML = '<span class="hub-status">No leagues yet — create one above or enter a friend\'s 6-character code!</span>';
        ui.leagueDetail.classList.add('hidden');
        return;
      }

      const targetCode = selectCode || Online.getIdentity().activeLeagueCode || leagues[0].code;
      leagues.forEach((lg) => {
        const btn = document.createElement('button');
        btn.className = 'league-chip' + (lg.code === targetCode ? ' active' : '');
        btn.textContent = `${lg.name} (${lg.member_count})`;
        btn.addEventListener('click', () => loadLeagueDetail(lg.code));
        ui.myLeaguesBar.appendChild(btn);
      });

      await loadLeagueDetail(targetCode);
    } catch (err) {
      setLeagueMsg(`Could not load leagues: ${err.message}`, true);
    }
  }

  async function loadLeagueDetail(code) {
    Online.setActiveLeague(code);
    ui.leagueDetail.classList.remove('hidden');
    ui.leagueBoardList.innerHTML = '<div class="hub-status">Loading league board...</div>';

    try {
      const data = await Online.getLeagueLeaderboard(code);
      if (!data || !data.ok) {
        setLeagueMsg((data && data.error) || 'League not found', true);
        return;
      }
      hubState.selectedLeague = data.league;
      updateActiveLeaguePill();

      // Highlight selected chip
      Array.from(ui.myLeaguesBar.children).forEach((el) => {
        el.classList.toggle('active', el.textContent.startsWith(data.league.name + ' ('));
      });

      ui.leagueDetailName.textContent = `⚔ ${data.league.name}  [${data.league.code}]`;
      const cycleText = data.league.weekly_reset
        ? `Weekly (${data.league.week_key})` + (data.league.prev_champion ? ` • Last Week 👑 ${data.league.prev_champion}` : '')
        : 'All-Time';
      ui.leagueDetailMeta.textContent = `${data.league.mode.toUpperCase()} Mode • ${cycleText}`;
      renderBoardRows(ui.leagueBoardList, data.entries, false);
    } catch (err) {
      ui.leagueBoardList.innerHTML = `<div class="hub-status">Error: ${err.message}</div>`;
    }
  }

  // Handle ?league=CODE invite links automatically on startup!
  async function checkInviteUrlOnBoot() {
    try {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('league');
      if (code && /^[A-Za-z0-9]{6}$/.test(code.trim())) {
        const cleanCode = code.trim().toUpperCase();
        await Online.joinLeague({ code: cleanCode, blade: selectedBlade });
        setLeagueMsg(`Joined league ${cleanCode} via invite link!`, false);
        openHub('leagues');
      } else {
        // Silently warm up IP fallback location in background so Nearby Top 10 is instant
        Online.ensureCoarseLocation(false).catch(() => {});
      }
    } catch (_) {}
  }

  // ==========================================================================
  // GAME LIFECYCLE
  // ==========================================================================
  function startGame() {
    Audio.unlock();
    const cfg = MODES[selectedMode];
    const seedKey = cfg.seeded ? getTodaySeedKey() : null;
    spawner = new ReachableSpawner(selectedMode, seedKey ? `ronin360-daily-${seedKey}` : null);
    spawner.seedKey = seedKey;

    state.screen = 'playing';
    state.runStartPerf = performance.now();
    state.runDurationMs = 0;
    state.score = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.slicedCount = 0;
    state.perfectCount = 0;
    state.lives = cfg.lives;
    state.maxLives = cfg.lives;
    state.hitstop = 0;
    state.shakeTime = 0;
    state.shakeMag = 0;
    state.flashAlpha = 0;
    state.breachFlash = 0;
    state.overdrive = false;
    state.lastDeathReason = 'BLADE SHATTERED';
    state.rivalToastTimer = 0;
    state.touchHintTimer = 4.2;

    player.y = PHYSICS.GROUND_Y;
    player.vy = 0;
    player.onGround = true;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    player.slashBufferTimer = 0;
    player.jumpsUsed = 0;
    player.isHoldingJump = false;
    player.jumpHoldTimer = 0;
    player.doubleJumpSpin = 0;
    player.slashTimer = 0;
    player.slashCooldown = 0;
    player.slashHitsThisSwing = 0;
    player.slashActiveFlag = false;
    player.invulnTimer = 0;
    player.afterimages = [];
    resetScarf();

    obstacles = [];
    slicedHalves = [];
    particles = [];
    shockwaves = [];
    popups = [];

    ui.titleOverlay.classList.add('hidden');
    ui.pauseOverlay.classList.add('hidden');
    ui.gameOverOverlay.classList.add('hidden');
    ui.hubOverlay.classList.add('hidden');
    hubState.open = false;

    ui.hud.classList.remove('hidden');
    ui.hudModeBadge.textContent = selectedMode === 'daily' ? 'DAILY ★' : selectedMode.toUpperCase();
    ui.controlsStrip.classList.remove('hidden');
    ui.splitTouch.classList.remove('hidden', 'faded');
    ui.rivalToast.classList.add('hidden');

    renderLivesUI();
    updateScoreUI();
    updateJumpPips();

    // Load rival ladder for live mid-run "▲ PASSED RIVAL!" popups
    state.rivalsQueue = [];
    Online.loadRivalsForRun(selectedMode, seedKey).then((list) => {
      state.rivalsQueue = list.filter((r) => r.best_score > state.score);
    });

    if (Audio.musicEnabled) Audio.startMusic();
  }

  function pauseGame() {
    state.screen = 'paused';
    ui.pauseOverlay.classList.remove('hidden');
    Audio.stopMusic();
  }

  function resumeGame() {
    state.screen = 'playing';
    ui.pauseOverlay.classList.add('hidden');
    if (Audio.musicEnabled) Audio.startMusic();
  }

  function showTitle() {
    state.screen = 'title';
    Audio.stopMusic();
    ui.hud.classList.add('hidden');
    ui.controlsStrip.classList.add('hidden');
    ui.splitTouch.classList.add('hidden');
    ui.rivalToast.classList.add('hidden');
    ui.pauseOverlay.classList.add('hidden');
    ui.gameOverOverlay.classList.add('hidden');
    ui.titleOverlay.classList.remove('hidden');
    syncPickerUI();
  }

  function triggerGameOver(reason) {
    state.screen = 'gameover';
    state.lastDeathReason = reason || 'HONOR FALLEN';
    state.gameOverLockout = 0.48;
    state.runDurationMs = Math.max(1000, Math.round(performance.now() - state.runStartPerf));
    Audio.stopMusic();
    ui.splitTouch.classList.add('hidden');
    ui.rivalToast.classList.add('hidden');

    let isNewRecord = false;
    if (state.score > save.bestScore) {
      save.bestScore = state.score;
      isNewRecord = true;
    }
    if (state.maxCombo > save.bestCombo) {
      save.bestCombo = state.maxCombo;
    }
    writeSave(save);

    ui.gameOverReason.textContent = state.lastDeathReason;
    ui.goScore.textContent = state.score;
    ui.goBest.textContent = save.bestScore;
    ui.goSliced.textContent = `${state.slicedCount} / ${state.perfectCount}★`;
    ui.goCombo.textContent = state.maxCombo;
    ui.newRecordBanner.classList.toggle('hidden', !isNewRecord);
    ui.bestValue.textContent = save.bestScore;
    ui.gameOverOverlay.classList.remove('hidden');

    // Submit score to Supabase Dojo Cloud automatically!
    if (state.score > 0) {
      ui.goSyncStatus.textContent = 'Syncing score to Nearby Top 10 & Leagues...';
      Online.submitRun({
        blade: selectedBlade,
        mode: selectedMode,
        score: state.score,
        sliced: state.slicedCount,
        perfects: state.perfectCount,
        maxCombo: state.maxCombo,
        durationMs: state.runDurationMs,
        seedKey: spawner.seedKey,
      })
        .then((res) => {
          if (res && res.ok) {
            ui.goSyncStatus.textContent = `✓ Ranked online as ${Online.getIdentity().handle} (Best ${selectedMode.toUpperCase()}: ${res.best_score})`;
          } else {
            ui.goSyncStatus.textContent = 'Saved locally.';
          }
        })
        .catch(() => {
          ui.goSyncStatus.textContent = 'Saved locally (offline — reconnect to rank online).';
        });
    } else {
      ui.goSyncStatus.textContent = 'Slice targets to post an online score!';
    }
  }

  // ==========================================================================
  // HUD UPDATES & RIVAL POPUPS
  // ==========================================================================
  function renderLivesUI() {
    ui.livesBox.innerHTML = '';
    for (let i = 0; i < state.maxLives; i++) {
      const span = document.createElement('span');
      span.className = 'life-seal' + (i >= state.lives ? ' lost' : '');
      span.textContent = '★';
      ui.livesBox.appendChild(span);
    }
  }

  function updateScoreUI() {
    ui.scoreValue.textContent = state.score;
    ui.bestValue.textContent = Math.max(save.bestScore, state.score);
    if (state.combo >= 2) {
      ui.comboBadge.classList.remove('hidden');
      ui.comboText.textContent = state.overdrive
        ? `⚡ OVERDRIVE x${state.combo}`
        : `x${state.combo} COMBO`;
      ui.comboBadge.style.animation = 'none';
      void ui.comboBadge.offsetWidth;
      ui.comboBadge.style.animation = '';
    } else {
      ui.comboBadge.classList.add('hidden');
    }

    // Check if we just beat the next rival on the active ladder!
    while (state.rivalsQueue.length > 0 && state.score > state.rivalsQueue[0].best_score) {
      const passed = state.rivalsQueue.shift();
      ui.rivalToast.textContent = `▲ PASSED ${passed.handle} (${passed.best_score})!`;
      ui.rivalToast.classList.remove('hidden');
      state.rivalToastTimer = 2.1;
      Audio.playRivalPassed();
    }
  }

  function updateJumpPips() {
    const canGround = player.onGround || player.jumpsUsed === 0;
    const canDouble = player.jumpsUsed < 2;
    ui.pipGround.classList.toggle('active', canGround);
    ui.pipDouble.classList.toggle('active', canDouble);
  }

  function getActiveBladeTheme() {
    if (state.overdrive) {
      return { main: '#ffe14d', glow: '#ff3b5c', core: '#ffffff', trail: 'rgba(255, 225, 77, 0.55)' };
    }
    return BLADE_THEMES[selectedBlade] || BLADE_THEMES.cyan;
  }

  // ==========================================================================
  // COMBAT, PERFECT SLASH, WHIFF PENALTY & DAMAGE
  // ==========================================================================
  function triggerShake(mag, duration) {
    state.shakeMag = Math.max(state.shakeMag, mag);
    state.shakeTime = Math.max(state.shakeTime, duration);
  }

  function spawnPopup(x, y, text, color, scale) {
    popups.push({
      x,
      y,
      vy: -65,
      text,
      color: color || '#ffffff',
      scale: scale || 1,
      life: 0.78,
      maxLife: 0.78,
    });
  }

  function spawnSparks(x, y, color, count, speedMax) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (0.3 + Math.random() * 0.7) * (speedMax || 260);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 40,
        size: 2.5 + Math.random() * 3.5,
        color,
        life: 0.28 + Math.random() * 0.25,
        maxLife: 0.53,
        gravity: 480,
      });
    }
  }

  function spawnDustBurst(x, y, count, color) {
    for (let i = 0; i < count; i++) {
      particles.push({
        x: x + (Math.random() - 0.5) * 20,
        y: y - 2,
        vx: -90 + (Math.random() - 0.5) * 140,
        vy: -(25 + Math.random() * 80),
        size: 3 + Math.random() * 4,
        color: color || '#d6e1ff',
        life: 0.26 + Math.random() * 0.16,
        maxLife: 0.42,
        gravity: 160,
      });
    }
  }

  function takeDamage(reason, isBomb, impactX, impactY) {
    if (player.invulnTimer > 0 && !isBomb) return;
    state.lives--;
    state.combo = 0;
    state.overdrive = false;
    player.invulnTimer = 1.05;

    renderLivesUI();
    updateScoreUI();
    triggerShake(isBomb ? 14 : 9, 0.28);
    state.flashColor = '#ff2a4d';
    state.flashAlpha = isBomb ? 0.55 : 0.34;
    Audio.playDamage(isBomb);
    vibrate(isBomb ? [60, 30, 60] : [45, 25, 45]);

    spawnSparks(impactX || player.x, impactY || (player.y - 24), '#ff3b5c', isBomb ? 26 : 16, 340);
    spawnPopup(
      player.x,
      player.y - 68,
      isBomb ? 'EMP DETONATED!' : 'DIRECT HIT!',
      '#ff4d6d',
      1.15
    );

    if (state.lives <= 0) {
      triggerGameOver(reason);
    }
  }

  function onTargetBreach(ob) {
    ob.breached = true;
    state.lives--;
    state.combo = 0;
    state.overdrive = false;
    state.breachFlash = 0.42;

    renderLivesUI();
    updateScoreUI();
    triggerShake(6, 0.18);
    Audio.playBreach();
    vibrate([35, 20, 35]);
    spawnPopup(92, Math.max(85, Math.min(410, ob.y)), 'MISSED! -1 ★', '#ff5b77', 1.0);

    if (state.lives <= 0) {
      triggerGameOver('DEFENSE BREACHED');
    }
  }

  function checkSlashCollisions() {
    if (player.slashTimer <= 0) return;

    const px = player.x;
    const py = player.y - PHYSICS.PLAYER_CENTER_OFFSET;
    const slashR = PHYSICS.SLASH_RADIUS;
    const blade = getActiveBladeTheme();
    let newSlices = [];

    for (let i = 0; i < obstacles.length; i++) {
      const ob = obstacles[i];
      if (ob.sliced || ob.hitPlayer) continue;

      const dx = ob.x - px;
      const dy = ob.y - py;
      const dist = Math.hypot(dx, dy);

      if (ob.kind === 'bomb') {
        if (dist <= slashR + ob.radius * 0.72) {
          ob.sliced = true;
          shockwaves.push({
            x: ob.x,
            y: ob.y,
            radius: 12,
            maxRadius: 110,
            color: '#ff3b5c',
            alpha: 0.95,
            lineWidth: 6,
            flatY: false,
          });
          takeDamage('SLICED AN EMP MINE', true, ob.x, ob.y);
          return;
        }
        continue;
      }

      if (dist <= slashR + ob.radius * 0.92) {
        ob.sliced = true;
        // Competitive skill ceiling: inner sweet-spot = 2x PERFECT SLASH!
        ob.wasPerfect = dist <= PHYSICS.PERFECT_RADIUS + ob.radius * 0.45;
        newSlices.push(ob);
      }
    }

    if (newSlices.length === 0) return;

    player.slashCooldown = Math.min(player.slashCooldown, PHYSICS.SLASH_ACTIVE * 0.5 + PHYSICS.SLASH_HIT_REFRESH);

    const cfg = MODES[selectedMode];
    let swingPoints = 0;
    let avgX = 0;
    let avgY = 0;
    let anyPerfect = false;

    newSlices.forEach((ob) => {
      player.slashHitsThisSwing++;
      state.slicedCount++;
      state.combo++;
      if (state.combo > state.maxCombo) state.maxCombo = state.combo;
      state.overdrive = state.combo >= 10;

      const comboMult = state.combo >= 15 ? 3 : state.combo >= 6 ? 2 : 1;
      const perfectMult = ob.wasPerfect ? 2 : 1;
      if (ob.wasPerfect) {
        state.perfectCount++;
        anyPerfect = true;
      }

      const pts = ob.points * cfg.scoreMult * comboMult * perfectMult;
      swingPoints += pts;
      avgX += ob.x;
      avgY += ob.y;

      const sliceAngle = Math.atan2(ob.y - py, ob.x - px) + Math.PI * 0.5;
      const nx = Math.cos(sliceAngle + Math.PI * 0.5);
      const ny = Math.sin(sliceAngle + Math.PI * 0.5);

      [-1, 1].forEach((side) => {
        slicedHalves.push({
          archetype: ob.archetype,
          x: ob.x + nx * side * 6,
          y: ob.y + ny * side * 6,
          vx: -60 + nx * side * 145 + (Math.random() - 0.5) * 40,
          vy: -130 + ny * side * 120 - Math.random() * 50,
          radius: ob.radius,
          color: ob.color,
          rim: ob.rim,
          core: ob.core,
          cutColor: ob.wasPerfect ? '#ffe14d' : blade.main,
          rot: ob.rot,
          vrot: side * (5.5 + Math.random() * 4),
          sliceAngle,
          side,
          life: 0.95,
        });
      });

      spawnSparks(ob.x, ob.y, ob.wasPerfect ? '#ffe14d' : blade.main, ob.wasPerfect ? 16 : 12, 330);
      spawnSparks(ob.x, ob.y, ob.color, 10, 240);
      shockwaves.push({
        x: ob.x,
        y: ob.y,
        radius: 6,
        maxRadius: ob.radius * (ob.wasPerfect ? 2.9 : 2.3),
        color: ob.wasPerfect ? '#ffe14d' : blade.main,
        alpha: 0.9,
        lineWidth: ob.wasPerfect ? 4 : 3,
        flatY: false,
      });
    });

    avgX /= newSlices.length;
    avgY /= newSlices.length;

    const multiCount = player.slashHitsThisSwing;
    let multiBonus = 0;
    if (multiCount >= 2 && newSlices.length >= 1) {
      multiBonus = multiCount * cfg.scoreMult;
    }

    state.score += swingPoints + multiBonus;
    updateScoreUI();

    state.hitstop = multiCount >= 2 ? 0.044 : (anyPerfect ? 0.032 : 0.024);
    triggerShake(multiCount >= 2 ? 7 : (anyPerfect ? 5 : 3.5), 0.14);
    state.flashColor = anyPerfect ? '#ffe14d' : blade.main;
    state.flashAlpha = multiCount >= 2 ? 0.19 : (anyPerfect ? 0.13 : 0.08);
    Audio.playSlice(state.combo, multiCount);
    if (anyPerfect) Audio.playPerfect();
    vibrate(multiCount >= 2 || anyPerfect ? [16, 18, 22] : 12);

    const totalGain = swingPoints + multiBonus;
    if (multiCount >= 3) {
      spawnPopup(avgX, avgY - 24, `TRIPLE SLICE! +${totalGain}`, '#ffe14d', 1.32);
    } else if (multiCount === 2) {
      spawnPopup(avgX, avgY - 20, `DOUBLE SLICE! +${totalGain}`, '#39ff88', 1.2);
    } else if (anyPerfect) {
      spawnPopup(avgX, avgY - 20, `PERFECT! 2× +${totalGain}`, '#ffe14d', 1.18);
    } else if (!player.onGround && player.jumpsUsed === 2) {
      spawnPopup(avgX, avgY - 16, `SKY SLASH! +${totalGain}`, blade.main, 1.08);
    } else {
      spawnPopup(avgX, avgY - 14, `+${totalGain}`, '#ffffff', 0.96);
    }
  }

  // ==========================================================================
  // FIXED-TIMESTEP SIMULATION UPDATE
  // ==========================================================================
  function updatePlaying(dt) {
    state.time += dt;

    if (state.touchHintTimer > 0) {
      state.touchHintTimer -= dt;
      if (state.touchHintTimer <= 0) {
        ui.splitTouch.classList.add('faded');
      }
    }

    if (state.rivalToastTimer > 0) {
      state.rivalToastTimer -= dt;
      if (state.rivalToastTimer <= 0) {
        ui.rivalToast.classList.add('hidden');
      }
    }

    if (state.hitstop > 0) {
      state.hitstop -= dt;
      updateFX(dt * 0.25);
      return;
    }

    spawner.elapsed += dt;
    const scrollSpeed = spawner.getCurrentSpeed();
    groundScroll = (groundScroll + scrollSpeed * dt) % 80;

    // 1. Update Timers
    if (player.coyoteTimer > 0) player.coyoteTimer -= dt;
    if (player.jumpBufferTimer > 0) player.jumpBufferTimer -= dt;
    if (player.slashBufferTimer > 0) player.slashBufferTimer -= dt;
    if (player.slashCooldown > 0) player.slashCooldown = Math.max(0, player.slashCooldown - dt);
    if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);

    if (player.slashTimer > 0) {
      player.slashTimer = Math.max(0, player.slashTimer - dt);
      // Anti-Spam Whiff Check when active swing ends without hitting anything!
      if (player.slashTimer === 0 && player.slashActiveFlag) {
        player.slashActiveFlag = false;
        if (player.slashHitsThisSwing === 0) {
          player.slashCooldown += PHYSICS.SLASH_WHIFF_PENALTY;
          if (state.combo >= 2) {
            state.combo = 0;
            state.overdrive = false;
            updateScoreUI();
            spawnPopup(player.x, player.y - 62, 'WHIFF! COMBO RESET', '#9aa7c7', 0.92);
          } else {
            spawnPopup(player.x, player.y - 56, 'WHIFF', '#8d99b8', 0.82);
          }
          Audio.playWhiff();
        }
      }
    }

    if (player.slashBufferTimer > 0 && player.slashCooldown <= 0) {
      tryExecuteSlash();
    }

    // 2. Variable-Height Jump & Double-Jump Vertical Physics
    if (!player.onGround) {
      let g = PHYSICS.GRAVITY;
      if (player.vy < 0) {
        if (player.isHoldingJump && player.jumpHoldTimer < player.maxHoldForCurrentJump) {
          g = PHYSICS.HOLD_GRAVITY;
          player.jumpHoldTimer += dt;
        } else if (!player.isHoldingJump) {
          g = PHYSICS.RELEASE_GRAVITY;
        }
      }

      player.vy += g * dt;
      player.y += player.vy * dt;

      if (player.y - 48 < PHYSICS.CEIL_Y) {
        player.y = PHYSICS.CEIL_Y + 48;
        if (player.vy < 0) player.vy = 0;
      }

      if (player.y >= PHYSICS.GROUND_Y) {
        player.y = PHYSICS.GROUND_Y;
        player.vy = 0;
        player.onGround = true;
        player.jumpsUsed = 0;
        player.doubleJumpSpin = 0;
        spawnDustBurst(player.x, PHYSICS.GROUND_Y, 6, '#b8c9f0');
        updateJumpPips();

        if (player.jumpBufferTimer > 0) {
          tryExecuteJump();
        }
      }
    } else {
      player.coyoteTimer = PHYSICS.COYOTE_TIME;
      player.runCycle += dt * (scrollSpeed / 36);
      if (player.jumpBufferTimer > 0) {
        tryExecuteJump();
      }
    }

    if (player.doubleJumpSpin > 0) {
      player.doubleJumpSpin = Math.max(0, player.doubleJumpSpin - dt * 16);
    }

    if (player.slashTimer > 0 || player.doubleJumpSpin > 0.2 || state.overdrive) {
      if (Math.random() < 0.65) {
        player.afterimages.push({
          x: player.x,
          y: player.y,
          alpha: 0.42,
          color: getActiveBladeTheme().main,
        });
      }
    }

    updateScarf(dt, scrollSpeed);

    // 3. Spawner (Reachability-Verified Waves!)
    spawner.cooldownTimer -= dt;
    if (spawner.cooldownTimer <= 0) {
      const wave = spawner.generateWave(state.score);
      for (let i = 0; i < wave.entities.length; i++) {
        obstacles.push(wave.entities[i]);
      }
      spawner.cooldownTimer = wave.nextDelay;
    }

    // 4. Move All Obstacles First, Then Unified 360° Slash Priority, Then Body/Breach
    const px = player.x;
    const py = player.y - PHYSICS.PLAYER_CENTER_OFFSET;

    for (let i = 0; i < obstacles.length; i++) {
      const ob = obstacles[i];
      ob.x -= scrollSpeed * dt;
      ob.rot += ob.rotSpeed * dt;
    }

    if (player.slashTimer > 0) {
      checkSlashCollisions();
    }

    for (let i = obstacles.length - 1; i >= 0; i--) {
      const ob = obstacles[i];
      if (ob.sliced) {
        obstacles.splice(i, 1);
        continue;
      }

      const dist = Math.hypot(ob.x - px, ob.y - py);
      const hitDist = PHYSICS.PLAYER_HIT_RADIUS + ob.radius * 0.78;
      if (!ob.hitPlayer && dist < hitDist) {
        ob.hitPlayer = true;
        if (ob.kind === 'bomb') {
          obstacles.splice(i, 1);
          takeDamage('HIT AN EMP MINE', true, ob.x, ob.y);
        } else {
          obstacles.splice(i, 1);
          takeDamage('STRUCK BY OBSTACLE', false, ob.x, ob.y);
        }
        continue;
      }

      if (ob.x < -ob.radius - 10) {
        if (ob.kind === 'target' && !ob.breached && !ob.sliced) {
          onTargetBreach(ob);
        }
        obstacles.splice(i, 1);
      }
    }

    updateParallax(dt, scrollSpeed);
    updateFX(dt);
  }

  function updateTitleDemo(dt) {
    state.time += dt;
    const demoSpeed = 220;
    groundScroll = (groundScroll + demoSpeed * dt) % 80;
    player.y = PHYSICS.GROUND_Y;
    player.onGround = true;
    player.runCycle += dt * 7.5;
    updateScarf(dt, demoSpeed);
    updateParallax(dt, demoSpeed);
    updateFX(dt);
  }

  function updateScarf(dt, scrollSpeed) {
    const anchorX = player.x - 4;
    const anchorY = player.y - 36;
    if (player.scarfNodes.length === 0) resetScarf();

    player.scarfNodes[0].x = anchorX;
    player.scarfNodes[0].y = anchorY;

    for (let i = 1; i < player.scarfNodes.length; i++) {
      const prev = player.scarfNodes[i - 1];
      const cur = player.scarfNodes[i];
      cur.x -= scrollSpeed * dt * 0.48;
      cur.y += Math.sin(state.time * 14 + i * 0.9) * 38 * dt;

      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const d = Math.hypot(dx, dy) || 1;
      const segLen = 9;
      cur.x = prev.x + (dx / d) * segLen;
      cur.y = prev.y + (dy / d) * segLen;
    }
  }

  function updateParallax(dt, scrollSpeed) {
    for (const c of clouds) {
      c.x -= (c.speed + scrollSpeed * 0.04) * dt;
      if (c.x + c.w < -20) c.x = PHYSICS.WIDTH + 40;
    }
    for (const p of pagodas) {
      p.x -= scrollSpeed * 0.16 * dt;
      if (p.x + p.w < -40) p.x += 7 * 175;
    }
    for (const t of toriis) {
      t.x -= scrollSpeed * 0.42 * dt;
      if (t.x < -120) t.x += 4 * 290;
    }
    for (const pt of petals) {
      pt.x += (pt.vx - scrollSpeed * 0.18) * dt;
      pt.y += pt.vy * dt;
      pt.rot += pt.vrot * dt;
      if (pt.x < -15 || pt.y > PHYSICS.GROUND_Y + 10) {
        pt.x = PHYSICS.WIDTH + Math.random() * 140;
        pt.y = Math.random() * 260;
      }
    }
  }

  function updateFX(dt) {
    if (state.shakeTime > 0) {
      state.shakeTime = Math.max(0, state.shakeTime - dt);
      if (state.shakeTime === 0) state.shakeMag = 0;
    }
    if (state.flashAlpha > 0) state.flashAlpha = Math.max(0, state.flashAlpha - dt * 2.4);
    if (state.breachFlash > 0) state.breachFlash = Math.max(0, state.breachFlash - dt * 1.6);

    for (let i = player.afterimages.length - 1; i >= 0; i--) {
      const a = player.afterimages[i];
      a.x -= 140 * dt;
      a.alpha -= dt * 2.5;
      if (a.alpha <= 0) player.afterimages.splice(i, 1);
    }

    for (let i = slicedHalves.length - 1; i >= 0; i--) {
      const h = slicedHalves[i];
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      h.vy += 1200 * dt;
      h.rot += h.vrot * dt;
      h.life -= dt;
      if (h.life <= 0 || h.y > PHYSICS.HEIGHT + 60) slicedHalves.splice(i, 1);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const s = shockwaves[i];
      s.radius += (s.maxRadius - s.radius) * Math.min(1, dt * 15);
      s.alpha -= dt * 3.4;
      if (s.alpha <= 0) shockwaves.splice(i, 1);
    }

    for (let i = popups.length - 1; i >= 0; i--) {
      const pop = popups[i];
      pop.y += pop.vy * dt;
      pop.vy *= 0.93;
      pop.life -= dt;
      if (pop.life <= 0) popups.splice(i, 1);
    }
  }

  // ==========================================================================
  // RENDERING (Crisp Flash Vector Aesthetic)
  // ==========================================================================
  function render() {
    ctx.save();

    if (state.shakeTime > 0 && state.shakeMag > 0) {
      const sx = (Math.random() - 0.5) * 2 * state.shakeMag;
      const sy = (Math.random() - 0.5) * 2 * state.shakeMag;
      ctx.translate(sx, sy);
    }

    drawBackground();
    drawRooftopFloor();
    if (state.debugArcs && state.screen === 'playing') {
      drawReachabilityGuide();
    }
    drawClusterHints();
    drawObstacles();
    drawSlicedHalves();
    drawAfterimages();
    drawRonin();
    if (player.slashTimer > 0) {
      draw360LaserSlash();
    }
    drawShockwaves();
    drawParticles();
    drawPopups();
    drawScreenFlashes();

    ctx.restore();
  }

  function drawBackground() {
    const W = PHYSICS.WIDTH;
    const H = PHYSICS.HEIGHT;

    const sky = ctx.createLinearGradient(0, 0, 0, PHYSICS.GROUND_Y);
    if (state.overdrive) {
      sky.addColorStop(0, '#1a092e');
      sky.addColorStop(0.55, '#4c144a');
      sky.addColorStop(1, '#9e2648');
    } else if (selectedMode === 'daily') {
      sky.addColorStop(0, '#0a192f');
      sky.addColorStop(0.58, '#1b2b52');
      sky.addColorStop(1, '#543568');
    } else {
      sky.addColorStop(0, '#0f1530');
      sky.addColorStop(0.58, '#281f4d');
      sky.addColorStop(1, '#752d4f');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    const moonX = 720;
    const moonY = 148;
    const halo = ctx.createRadialGradient(moonX, moonY, 35, moonX, moonY, 170);
    halo.addColorStop(0, 'rgba(255, 198, 128, 0.36)');
    halo.addColorStop(1, 'rgba(255, 120, 140, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 170, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffe5b8';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255, 160, 120, 0.5)';
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 175, 195, 0.14)';
    for (const c of clouds) {
      ctx.beginPath();
      ctx.roundRect(c.x, c.y, c.w, c.h, c.h * 0.5);
      ctx.fill();
    }

    ctx.fillStyle = '#181836';
    ctx.beginPath();
    ctx.moveTo(0, PHYSICS.GROUND_Y);
    ctx.lineTo(0, 345);
    ctx.lineTo(130, 275);
    ctx.lineTo(270, 330);
    ctx.lineTo(440, 245);
    ctx.lineTo(610, 320);
    ctx.lineTo(790, 260);
    ctx.lineTo(960, 315);
    ctx.lineTo(960, PHYSICS.GROUND_Y);
    ctx.closePath();
    ctx.fill();

    for (const p of pagodas) {
      const baseY = PHYSICS.GROUND_Y;
      ctx.fillStyle = '#14142b';
      ctx.strokeStyle = '#090b12';
      ctx.lineWidth = 2;
      ctx.fillRect(p.x, baseY - p.h, p.w, p.h);

      for (let t = 0; t < p.tiers; t++) {
        const ey = baseY - p.h + t * 34;
        const ew = p.w + 26 - t * 4;
        const ex = p.x + p.w * 0.5;
        ctx.beginPath();
        ctx.moveTo(ex - ew * 0.5, ey + 6);
        ctx.quadraticCurveTo(ex, ey - 10, ex + ew * 0.5, ey + 6);
        ctx.lineTo(ex + ew * 0.42, ey + 13);
        ctx.lineTo(ex - ew * 0.42, ey + 13);
        ctx.closePath();
        ctx.fill();
      }

      ctx.fillStyle = 'rgba(255, 196, 92, 0.58)';
      for (let wy = baseY - p.h + 22; wy < baseY - 24; wy += 24) {
        ctx.fillRect(p.x + p.w * 0.3, wy, p.w * 0.4, 8);
      }
    }

    for (const t of toriis) {
      const s = t.scale;
      const baseY = PHYSICS.GROUND_Y;
      ctx.save();
      ctx.translate(t.x, baseY);
      ctx.scale(s, s);
      ctx.fillStyle = '#24152c';
      ctx.fillRect(-34, -125, 12, 125);
      ctx.fillRect(22, -125, 12, 125);
      ctx.fillRect(-52, -134, 104, 14);
      ctx.fillRect(-44, -108, 88, 9);
      ctx.fillStyle = '#ff9d3b';
      ctx.fillRect(-5, -99, 10, 14);
      ctx.restore();
    }

    for (const pt of petals) {
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.fillStyle = state.overdrive ? '#ffe14d' : pt.tint;
      ctx.beginPath();
      ctx.ellipse(0, 0, pt.size, pt.size * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (state.combo >= 5 && state.screen === 'playing') {
      const alpha = Math.min(0.28, (state.combo - 4) * 0.03);
      ctx.strokeStyle = state.overdrive
        ? `rgba(255, 225, 77, ${alpha})`
        : `rgba(255, 255, 255, ${alpha})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 10; i++) {
        const ly = ((i * 53 + state.time * 40) % (PHYSICS.GROUND_Y - 40)) + 20;
        const lx = ((state.time * 1600 + i * 211) % (W + 240)) - 120;
        ctx.beginPath();
        ctx.moveTo(W - lx, ly);
        ctx.lineTo(W - lx - 110, ly);
        ctx.stroke();
      }
    }
  }

  function drawRooftopFloor() {
    const W = PHYSICS.WIDTH;
    const gy = PHYSICS.GROUND_Y;

    const deckGrad = ctx.createLinearGradient(0, gy, 0, PHYSICS.HEIGHT);
    deckGrad.addColorStop(0, '#2a2e4a');
    deckGrad.addColorStop(0.22, '#1a1d33');
    deckGrad.addColorStop(1, '#0d0f1c');
    ctx.fillStyle = deckGrad;
    ctx.fillRect(0, gy, W, PHYSICS.HEIGHT - gy);

    ctx.fillStyle = '#3b4269';
    ctx.fillRect(0, gy, W, 12);

    const blade = getActiveBladeTheme();
    ctx.fillStyle = blade.main;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(0, gy, W, 3);
    ctx.globalAlpha = 1;

    ctx.strokeStyle = '#090b12';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(W, gy);
    ctx.moveTo(0, gy + 12);
    ctx.lineTo(W, gy + 12);
    ctx.stroke();

    for (let x = -groundScroll; x < W + 80; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.lineTo(x - 14, gy + 12);
      ctx.stroke();

      ctx.fillStyle = '#131629';
      ctx.fillRect(x + 12, gy + 14, 18, PHYSICS.HEIGHT - gy - 14);
      ctx.strokeRect(x + 12, gy + 14, 18, PHYSICS.HEIGHT - gy - 14);
    }
  }

  function drawReachabilityGuide() {
    const W = PHYSICS.WIDTH;
    const zones = [
      { y: SAFE_BOUNDS.GROUND_SLASH_TOP_Y, label: 'GROUND SLASH ZONE', color: 'rgba(57, 255, 136, 0.35)' },
      { y: SAFE_BOUNDS.SINGLE_SLASH_TOP_Y, label: 'SINGLE-JUMP ZONE', color: 'rgba(0, 240, 255, 0.35)' },
      { y: SAFE_BOUNDS.MIN_TARGET_Y,       label: 'DOUBLE-JUMP CEILING', color: 'rgba(255, 225, 77, 0.38)' },
    ];
    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 1.5;
    ctx.font = 'bold 10px sans-serif';
    for (const z of zones) {
      ctx.strokeStyle = z.color;
      ctx.beginPath();
      ctx.moveTo(0, z.y);
      ctx.lineTo(W, z.y);
      ctx.stroke();
      ctx.fillStyle = z.color;
      ctx.fillText(z.label, 12, z.y - 4);
    }

    const py = player.y - PHYSICS.PLAYER_CENTER_OFFSET;
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.34)';
    ctx.beginPath();
    ctx.arc(player.x, py, PHYSICS.SLASH_RADIUS, 0, Math.PI * 2);
    ctx.stroke();

    // Inner Perfect Slash 2x sweet-spot ring!
    ctx.strokeStyle = 'rgba(255, 225, 77, 0.45)';
    ctx.beginPath();
    ctx.arc(player.x, py, PHYSICS.PERFECT_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawClusterHints() {
    const groups = new Map();
    for (const ob of obstacles) {
      if (ob.groupTag && !ob.sliced) {
        if (!groups.has(ob.groupTag)) groups.set(ob.groupTag, []);
        groups.get(ob.groupTag).push(ob);
      }
    }
    ctx.save();
    for (const items of groups.values()) {
      if (items.length < 2) continue;
      let cx = 0, cy = 0;
      for (const it of items) { cx += it.x; cy += it.y; }
      cx /= items.length;
      cy /= items.length;
      let maxD = 0;
      for (const it of items) {
        maxD = Math.max(maxD, Math.hypot(it.x - cx, it.y - cy) + it.radius);
      }
      ctx.strokeStyle = 'rgba(255, 225, 77, 0.42)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(cx, cy, maxD + 6, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawObstacleBody(c, archetype, radius, color, rim, core, isBomb) {
    c.lineWidth = 3;
    c.strokeStyle = '#090b12';

    if (isBomb) {
      const spikes = 8;
      c.fillStyle = '#1f1624';
      c.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const a = (i * Math.PI) / spikes;
        const r = i % 2 === 0 ? radius + 8 : radius - 2;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.closePath();
      c.fill();
      c.stroke();

      c.fillStyle = '#2d1c30';
      c.beginPath();
      c.arc(0, 0, radius - 2, 0, Math.PI * 2);
      c.fill();
      c.stroke();

      const pulse = 0.72 + Math.sin(state.time * 16) * 0.28;
      c.fillStyle = `rgba(255, 42, 77, ${pulse})`;
      c.beginPath();
      c.arc(0, 0, radius * 0.56, 0, Math.PI * 2);
      c.fill();

      c.strokeStyle = '#ffffff';
      c.lineWidth = 3;
      const s = 6;
      c.beginPath();
      c.moveTo(-s, -s); c.lineTo(s, s);
      c.moveTo(s, -s); c.lineTo(-s, s);
      c.stroke();
      return;
    }

    if (archetype === 'bamboo') {
      c.fillStyle = color;
      c.beginPath();
      c.roundRect(-radius * 0.85, -radius * 0.92, radius * 1.7, radius * 1.84, 9);
      c.fill();
      c.stroke();

      c.fillStyle = rim;
      c.fillRect(-radius * 0.85, -4, radius * 1.7, 8);
      c.strokeRect(-radius * 0.85, -4, radius * 1.7, 8);

      c.fillStyle = core;
      c.globalAlpha = 0.75;
      c.fillRect(-radius * 0.55, -radius * 0.7, 6, radius * 1.4);
      c.globalAlpha = 1;
    } else if (archetype === 'lantern') {
      c.fillStyle = color;
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 6;
        const x = Math.cos(a) * radius;
        const y = Math.sin(a) * radius;
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.closePath();
      c.fill();
      c.stroke();

      c.fillStyle = core;
      c.beginPath();
      c.arc(0, 0, radius * 0.48, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = rim;
      c.fillRect(-radius * 0.55, -radius - 2, radius * 1.1, 6);
      c.fillRect(-radius * 0.55, radius - 4, radius * 1.1, 6);
    } else if (archetype === 'melon') {
      c.fillStyle = rim;
      c.beginPath();
      c.arc(0, 0, radius, 0, Math.PI * 2);
      c.fill();
      c.stroke();

      c.fillStyle = color;
      c.beginPath();
      c.arc(0, 0, radius * 0.78, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = core;
      c.beginPath();
      c.arc(-radius * 0.22, -radius * 0.22, radius * 0.24, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = '#11131d';
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        c.beginPath();
        c.ellipse(Math.cos(a) * radius * 0.42, Math.sin(a) * radius * 0.42, 3, 1.8, a, 0, Math.PI * 2);
        c.fill();
      }
    } else {
      c.fillStyle = color;
      c.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? radius + 5 : radius * 0.58;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.closePath();
      c.fill();
      c.stroke();

      c.fillStyle = rim;
      c.beginPath();
      c.arc(0, 0, radius * 0.52, 0, Math.PI * 2);
      c.fill();
      c.stroke();

      c.fillStyle = core;
      c.beginPath();
      c.arc(0, 0, radius * 0.24, 0, Math.PI * 2);
      c.fill();
    }
  }

  function drawObstacles() {
    const px = player.x;
    const py = player.y - PHYSICS.PLAYER_CENTER_OFFSET;

    for (const ob of obstacles) {
      ctx.save();
      ctx.translate(ob.x, ob.y);

      if (ob.kind === 'bomb') {
        const pulse = 1 + Math.sin(state.time * 14) * 0.14;
        ctx.strokeStyle = 'rgba(255, 42, 77, 0.55)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, (ob.radius + 11) * pulse, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // Golden sweet-spot glint when inside the 2x PERFECT SLASH zone!
        const dist = Math.hypot(ob.x - px, ob.y - py);
        const inPerfectZone = state.screen === 'playing' && dist <= PHYSICS.PERFECT_RADIUS + ob.radius * 0.45;
        if (inPerfectZone) {
          ctx.strokeStyle = '#ffe14d';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, ob.radius + 9, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = inPerfectZone ? '#ffe14d' : ob.color;
        ctx.globalAlpha = inPerfectZone ? 0.30 : 0.16;
        ctx.beginPath();
        ctx.arc(0, 0, ob.radius + 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      ctx.rotate(ob.rot);
      drawObstacleBody(ctx, ob.archetype, ob.radius, ob.color, ob.rim, ob.core, ob.kind === 'bomb');
      ctx.restore();

      if (state.debugArcs && ob.kind === 'target') {
        const j = requiredJumpsForY(ob.y);
        const tag = j === 0 ? 'LOW' : j === 1 ? 'JUMP' : '2× JUMP';
        ctx.save();
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = j === 0 ? '#39ff88' : j === 1 ? '#00f0ff' : '#ffe14d';
        ctx.fillText(tag, ob.x, ob.y - ob.radius - 8);
        ctx.restore();
      }
    }
  }

  function drawSlicedHalves() {
    for (const h of slicedHalves) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, h.life * 1.4));
      ctx.translate(h.x, h.y);
      ctx.rotate(h.rot);

      ctx.save();
      ctx.beginPath();
      const clipSize = h.radius + 14;
      if (h.side > 0) ctx.rect(-clipSize, 0, clipSize * 2, clipSize);
      else ctx.rect(-clipSize, -clipSize, clipSize * 2, clipSize);
      ctx.clip();
      drawObstacleBody(ctx, h.archetype, h.radius, h.color, h.rim, h.core, false);
      ctx.restore();

      ctx.strokeStyle = h.cutColor;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-h.radius * 0.95, 0);
      ctx.lineTo(h.radius * 0.95, 0);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-h.radius * 0.85, 0);
      ctx.lineTo(h.radius * 0.85, 0);
      ctx.stroke();

      ctx.restore();
    }
  }

  function drawAfterimages() {
    for (const a of player.afterimages) {
      ctx.save();
      ctx.globalAlpha = a.alpha * 0.55;
      ctx.translate(a.x, a.y - 26);
      ctx.fillStyle = a.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, 15, 22, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawRonin() {
    const blade = getActiveBladeTheme();
    const blinkHide = player.invulnTimer > 0 && Math.floor(player.invulnTimer * 18) % 2 === 0;
    if (blinkHide) return;

    const heightAboveGround = Math.max(0, PHYSICS.GROUND_Y - player.y);
    const shadowScale = Math.max(0.28, 1 - heightAboveGround / 360);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(player.x, PHYSICS.GROUND_Y + 2, 22 * shadowScale, 5.5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    if (player.scarfNodes.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#090b12';
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(player.scarfNodes[0].x, player.scarfNodes[0].y);
      for (let i = 1; i < player.scarfNodes.length; i++) {
        ctx.lineTo(player.scarfNodes[i].x, player.scarfNodes[i].y);
      }
      ctx.stroke();
      ctx.strokeStyle = state.overdrive ? '#ffe14d' : '#ff3355';
      ctx.lineWidth = 6.5;
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(player.x, player.y - PHYSICS.PLAYER_CENTER_OFFSET);

    if (player.slashTimer > 0) {
      const progress = 1 - player.slashTimer / PHYSICS.SLASH_ACTIVE;
      ctx.rotate(progress * Math.PI * 2);
    } else if (player.doubleJumpSpin > 0) {
      ctx.rotate(-player.doubleJumpSpin);
    } else if (!player.onGround) {
      ctx.rotate(Math.max(-0.32, Math.min(0.32, player.vy * 0.0005)));
    } else {
      ctx.rotate(0.14);
    }

    if (!player.onGround && player.isHoldingJump && player.vy < 0 && player.jumpHoldTimer < player.maxHoldForCurrentJump) {
      ctx.save();
      ctx.fillStyle = blade.main;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.moveTo(-10, 22);
      ctx.lineTo(10, 22);
      ctx.lineTo(0, 40 + Math.random() * 10);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    if (player.jumpsUsed < 2 && state.screen === 'playing') {
      const ox = Math.cos(state.time * 7) * 24;
      const oy = 10 + Math.sin(state.time * 7) * 5;
      ctx.fillStyle = blade.main;
      ctx.shadowColor = blade.glow;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(ox, oy, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    ctx.strokeStyle = '#090b12';
    ctx.lineWidth = 3;

    const stride = player.onGround ? Math.sin(player.runCycle * 2) * 11 : 6;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#090b12';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(-2, 10); ctx.lineTo(-stride - 4, 24);
    ctx.moveTo(2, 10);  ctx.lineTo(stride + 5, 24);
    ctx.stroke();

    ctx.strokeStyle = '#252d4a';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-2, 10); ctx.lineTo(-stride - 4, 24);
    ctx.moveTo(2, 10);  ctx.lineTo(stride + 5, 24);
    ctx.stroke();

    ctx.fillStyle = '#1b2238';
    ctx.strokeStyle = '#090b12';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-11, -10);
    ctx.lineTo(12, -10);
    ctx.lineTo(15, 13);
    ctx.lineTo(-14, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = state.overdrive ? '#ffe14d' : '#ff3355';
    ctx.fillRect(-12, 2, 25, 6);
    ctx.strokeRect(-12, 2, 25, 6);

    ctx.fillStyle = '#14192b';
    ctx.beginPath();
    ctx.arc(1, -16, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = blade.main;
    ctx.shadowColor = blade.glow;
    ctx.shadowBlur = 8;
    ctx.fillRect(3, -18, 7, 3.2);
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#d9b56c';
    ctx.strokeStyle = '#090b12';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-27, -18);
    ctx.lineTo(1, -33);
    ctx.lineTo(29, -18);
    ctx.quadraticCurveTo(1, -13, -27, -18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = state.overdrive ? '#ffe14d' : '#ff3355';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-14, -22);
    ctx.lineTo(16, -22);
    ctx.stroke();

    if (player.slashTimer <= 0) {
      ctx.save();
      ctx.translate(6, 2);
      const bladeAngle = player.onGround ? -0.42 : (player.vy < 0 ? -1.05 : 0.35);
      ctx.rotate(bladeAngle);

      ctx.fillStyle = '#2c3554';
      ctx.strokeStyle = '#090b12';
      ctx.lineWidth = 2.5;
      ctx.fillRect(-10, -3, 12, 6);
      ctx.strokeRect(-10, -3, 12, 6);

      ctx.fillStyle = '#ffd54f';
      ctx.fillRect(1, -6, 3.5, 12);

      ctx.shadowColor = blade.glow;
      ctx.shadowBlur = 16;
      ctx.strokeStyle = blade.main;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(5, 0);
      ctx.lineTo(52, 0);
      ctx.stroke();

      ctx.strokeStyle = blade.core;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(5, 0);
      ctx.lineTo(50, 0);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.restore();
    }

    ctx.restore();
  }

  function draw360LaserSlash() {
    const blade = getActiveBladeTheme();
    const px = player.x;
    const py = player.y - PHYSICS.PLAYER_CENTER_OFFSET;
    const progress = 1 - player.slashTimer / PHYSICS.SLASH_ACTIVE;
    const r = PHYSICS.SLASH_RADIUS;

    ctx.save();
    ctx.translate(px, py);

    const discGrad = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r);
    discGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    discGrad.addColorStop(0.72, blade.trail);
    discGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = discGrad;
    ctx.globalAlpha = 1 - progress * 0.65;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    const headAngle = player.slashAngleStart + progress * Math.PI * 2.55;
    const tailLen = Math.PI * 1.65;
    const segments = 26;

    ctx.shadowColor = blade.glow;
    ctx.shadowBlur = 22;

    for (let i = 0; i < segments; i++) {
      const t0 = i / segments;
      const t1 = (i + 1) / segments;
      const a0 = headAngle - tailLen * (1 - t0);
      const a1 = headAngle - tailLen * (1 - t1);

      ctx.strokeStyle = blade.main;
      ctx.globalAlpha = t1 * (1 - progress * 0.45);
      ctx.lineWidth = 4 + t1 * 18;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, r - 6, a0, a1);
      ctx.stroke();

      ctx.strokeStyle = blade.core;
      ctx.globalAlpha = t1 * (1 - progress * 0.35);
      ctx.lineWidth = 1.5 + t1 * 7;
      ctx.beginPath();
      ctx.arc(0, 0, r - 4, a0, a1);
      ctx.stroke();
    }

    ctx.globalAlpha = 1 - progress * 0.3;
    ctx.strokeStyle = blade.main;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(Math.cos(headAngle) * 14, Math.sin(headAngle) * 14);
    ctx.lineTo(Math.cos(headAngle) * (r + 2), Math.sin(headAngle) * (r + 2));
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(headAngle) * 14, Math.sin(headAngle) * 14);
    ctx.lineTo(Math.cos(headAngle) * (r + 1), Math.sin(headAngle) * (r + 1));
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.restore();
  }

  function drawShockwaves() {
    for (const s of shockwaves) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.alpha);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.lineWidth;
      ctx.beginPath();
      if (s.flatY) ctx.ellipse(s.x, s.y, s.radius, s.radius * 0.34, 0, 0, Math.PI * 2);
      else ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawParticles() {
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPopups() {
    for (const pop of popups) {
      const alpha = Math.min(1, (pop.life / pop.maxLife) * 1.7);
      const popIn = pop.life > pop.maxLife - 0.08
        ? 1 + (pop.life - (pop.maxLife - 0.08)) * 4
        : 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(pop.x, pop.y);
      ctx.scale(pop.scale * popIn, pop.scale * popIn);
      ctx.font = '900 italic 19px "Segoe UI", "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#090b12';
      ctx.strokeText(pop.text, 0, 0);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, 0, 0);
      ctx.restore();
    }
  }

  function drawScreenFlashes() {
    if (state.flashAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = state.flashAlpha;
      ctx.fillStyle = state.flashColor;
      ctx.fillRect(0, 0, PHYSICS.WIDTH, PHYSICS.HEIGHT);
      ctx.restore();
    }
    if (state.breachFlash > 0) {
      const grad = ctx.createLinearGradient(0, 0, 140, 0);
      grad.addColorStop(0, `rgba(255, 42, 77, ${state.breachFlash})`);
      grad.addColorStop(1, 'rgba(255, 42, 77, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 140, PHYSICS.HEIGHT);
    }
  }

  // ==========================================================================
  // MAIN FIXED-TIMESTEP GAME LOOP
  // ==========================================================================
  let lastFrameTime = performance.now();
  let accumulator = 0;
  const FIXED_DT = 1 / 120;

  function loop(now) {
    const rawDt = Math.min(0.05, (now - lastFrameTime) / 1000);
    lastFrameTime = now;

    if (state.screen === 'playing' && !hubState.open) {
      accumulator += rawDt;
      while (accumulator >= FIXED_DT) {
        updatePlaying(FIXED_DT);
        accumulator -= FIXED_DT;
      }
    } else if (state.screen === 'title') {
      updateTitleDemo(rawDt);
    } else {
      if (state.gameOverLockout > 0) {
        state.gameOverLockout = Math.max(0, state.gameOverLockout - rawDt);
      }
      updateFX(rawDt * 0.4);
    }

    render();
    requestAnimationFrame(loop);
  }

  syncPickerUI();
  checkInviteUrlOnBoot();
  requestAnimationFrame(loop);
})();
