/* ============================================================================
 * RONIN 360 — Live Supabase Backend Client (PostGIS Nearby Top 10 + Leagues)
 * Zero external SDK needed — uses native fetch + Supabase publishable key
 * ============================================================================ */
(function (root) {
  'use strict';

  const SUPABASE_URL = 'https://zxmvqhhyjfdhttedydsc.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_fcPUVdg0LL5Hn6dnf3ybkQ_l_FyP3s9';
  const IDENTITY_KEY = 'ronin360_identity_v2';

  function generateUUID() {
    if (root.crypto && typeof root.crypto.randomUUID === 'function') {
      return root.crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function generateSecret() {
    const bytes = new Uint8Array(24);
    if (root.crypto && root.crypto.getRandomValues) {
      root.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  function snapCoord(v) {
    if (typeof v !== 'number' || !isFinite(v)) return null;
    return Math.round(v * 40) / 40; // ~2.5 km privacy grid
  }

  function loadIdentity() {
    try {
      const raw = localStorage.getItem(IDENTITY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.playerId && parsed.secret) return parsed;
      }
    } catch (_) {}
    const fresh = {
      playerId: generateUUID(),
      secret: generateSecret(),
      handle: 'RONIN_' + String(Math.floor(100 + Math.random() * 899)),
      lat: null,
      lng: null,
      city: null,
      locationSource: null, // 'gps' | 'ip'
      activeLeagueCode: null,
    };
    saveIdentity(fresh);
    return fresh;
  }

  function saveIdentity(idObj) {
    try {
      localStorage.setItem(IDENTITY_KEY, JSON.stringify(idObj));
    } catch (_) {}
  }

  async function callRpc(fnName, params) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fnName}`, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_PUBLISHABLE_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(params || {}),
    });

    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch (_) {
      data = { message: text };
    }

    if (!res.ok) {
      const msg = (data && (data.message || data.error || data.details)) || `HTTP ${res.status}`;
      throw new Error(msg);
    }
    return data;
  }

  class OnlineClient {
    constructor() {
      this.identity = loadIdentity();
      this.cachedRivals = []; // [{ handle, best_score, rank }] for mid-run rival popups
      this.myLeagues = [];
    }

    getIdentity() {
      return this.identity;
    }

    setHandle(newHandle) {
      const cleaned = String(newHandle || '')
        .toUpperCase()
        .replace(/[^A-Z0-9_\- ]/g, '')
        .trim()
        .slice(0, 16);
      if (cleaned.length >= 2) {
        this.identity.handle = cleaned;
        saveIdentity(this.identity);
      }
      return this.identity.handle;
    }

    setActiveLeague(code) {
      this.identity.activeLeagueCode = code ? String(code).toUpperCase().trim() : null;
      saveIdentity(this.identity);
    }

    // Request privacy-safe browser GPS (snapped to ~2.5 km grid)
    requestPreciseCoarseLocation() {
      return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
          reject(new Error('Geolocation not supported'));
          return;
        }
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            this.identity.lat = snapCoord(pos.coords.latitude);
            this.identity.lng = snapCoord(pos.coords.longitude);
            this.identity.locationSource = 'gps';
            if (!this.identity.city) this.identity.city = 'Local Area';
            saveIdentity(this.identity);
            resolve({
              lat: this.identity.lat,
              lng: this.identity.lng,
              city: this.identity.city,
              source: 'gps',
            });
          },
          (err) => reject(err),
          { enableHighAccuracy: false, timeout: 7000, maximumAge: 600000 }
        );
      });
    }

    // Zero-prompt approximate city/IP fallback so Nearby Top 10 works immediately even without GPS
    async detectIpFallbackLocation() {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4500);
        const res = await fetch('https://get.geojs.io/v1/ip/geo.json', { signal: controller.signal });
        clearTimeout(timer);
        if (!res.ok) return null;
        const j = await res.json();
        const lat = parseFloat(j.latitude);
        const lng = parseFloat(j.longitude);
        if (!isFinite(lat) || !isFinite(lng)) return null;
        this.identity.lat = snapCoord(lat);
        this.identity.lng = snapCoord(lng);
        this.identity.city = (j.city || j.region || j.country || 'Local Area').slice(0, 32);
        this.identity.locationSource = 'ip';
        saveIdentity(this.identity);
        return {
          lat: this.identity.lat,
          lng: this.identity.lng,
          city: this.identity.city,
          source: 'ip',
        };
      } catch (_) {
        return null;
      }
    }

    async ensureCoarseLocation(preferGps) {
      if (preferGps) {
        try {
          const gps = await this.requestPreciseCoarseLocation();
          // Also try to enrich city name via IP if missing (non-blocking)
          if (!this.identity.city || this.identity.city === 'Local Area') {
            fetch('https://get.geojs.io/v1/ip/geo.json')
              .then((r) => (r.ok ? r.json() : null))
              .then((j) => {
                if (j && j.city) {
                  this.identity.city = String(j.city).slice(0, 32);
                  saveIdentity(this.identity);
                }
              })
              .catch(() => {});
          }
          return gps;
        } catch (_) {
          // Fall through to IP fallback
        }
      }
      if (this.identity.lat !== null && this.identity.lng !== null) {
        return {
          lat: this.identity.lat,
          lng: this.identity.lng,
          city: this.identity.city,
          source: this.identity.locationSource || 'cached',
        };
      }
      return this.detectIpFallbackLocation();
    }

    async syncProfile(blade) {
      return callRpc('upsert_ronin_profile', {
        p_player_id: this.identity.playerId,
        p_secret: this.identity.secret,
        p_handle: this.identity.handle,
        p_blade: blade || 'cyan',
        p_lat: this.identity.lat,
        p_lng: this.identity.lng,
        p_city: this.identity.city,
      });
    }

    async submitRun({ blade, mode, score, sliced, perfects, maxCombo, durationMs, seedKey }) {
      if (score <= 0 || durationMs < 1000) return null;
      return callRpc('submit_ronin_run', {
        p_player_id: this.identity.playerId,
        p_secret: this.identity.secret,
        p_handle: this.identity.handle,
        p_blade: blade || 'cyan',
        p_mode: mode,
        p_score: Math.floor(score),
        p_sliced: Math.floor(sliced),
        p_perfects: Math.floor(perfects),
        p_max_combo: Math.floor(maxCombo),
        p_duration_ms: Math.floor(durationMs),
        p_seed_key: seedKey || null,
        p_lat: this.identity.lat,
        p_lng: this.identity.lng,
        p_city: this.identity.city,
      });
    }

    async getNearbyLeaderboard(mode, seedKey) {
      const loc = await this.ensureCoarseLocation(false);
      if (!loc || loc.lat === null || loc.lng === null) {
        return { needsLocation: true, entries: [] };
      }
      const rows = await callRpc('get_nearby_leaderboard', {
        p_lat: loc.lat,
        p_lng: loc.lng,
        p_mode: mode || 'arcade',
        p_seed_key: seedKey || null,
      });
      return { needsLocation: false, location: loc, entries: Array.isArray(rows) ? rows : [] };
    }

    async getGlobalLeaderboard(mode, seedKey, limit) {
      const rows = await callRpc('get_global_leaderboard', {
        p_mode: mode || 'arcade',
        p_seed_key: seedKey || null,
        p_limit: limit || 25,
      });
      return Array.isArray(rows) ? rows : [];
    }

    async createLeague({ name, mode, weeklyReset, blade }) {
      const res = await callRpc('create_ronin_league', {
        p_player_id: this.identity.playerId,
        p_secret: this.identity.secret,
        p_handle: this.identity.handle,
        p_blade: blade || 'cyan',
        p_name: name,
        p_mode: mode || 'arcade',
        p_weekly_reset: weeklyReset !== false,
      });
      if (res && res.code) {
        this.setActiveLeague(res.code);
      }
      return res;
    }

    async joinLeague({ code, blade }) {
      const res = await callRpc('join_ronin_league', {
        p_player_id: this.identity.playerId,
        p_secret: this.identity.secret,
        p_handle: this.identity.handle,
        p_blade: blade || 'cyan',
        p_code: String(code || '').toUpperCase().trim(),
      });
      if (res && res.code) {
        this.setActiveLeague(res.code);
      }
      return res;
    }

    async getMyLeagues() {
      const rows = await callRpc('get_player_leagues', {
        p_player_id: this.identity.playerId,
      });
      this.myLeagues = Array.isArray(rows) ? rows : [];
      return this.myLeagues;
    }

    async getLeagueLeaderboard(code) {
      return callRpc('get_league_leaderboard', {
        p_code: String(code || '').toUpperCase().trim(),
      });
    }

    buildLeagueShareUrl(code) {
      const base =
        root.location && root.location.origin && root.location.origin !== 'null'
          ? `${root.location.origin}${root.location.pathname}`
          : 'https://harraheed.github.io/ronin-360/';
      return `${base}?league=${encodeURIComponent(code)}`;
    }

    // Preload rivals for mid-run "▲ PASSED RIVAL!" popups
    async loadRivalsForRun(mode, seedKey) {
      try {
        let entries = [];
        if (this.identity.activeLeagueCode) {
          const lb = await this.getLeagueLeaderboard(this.identity.activeLeagueCode);
          if (lb && lb.ok && lb.league && lb.league.mode === mode && Array.isArray(lb.entries)) {
            entries = lb.entries;
          }
        }
        if (entries.length === 0 && this.identity.lat !== null) {
          const nb = await this.getNearbyLeaderboard(mode, seedKey);
          entries = nb.entries || [];
        }
        if (entries.length === 0) {
          entries = await this.getGlobalLeaderboard(mode, seedKey, 20);
        }
        this.cachedRivals = entries
          .filter((e) => e.player_id !== this.identity.playerId && e.best_score > 0)
          .sort((a, b) => a.best_score - b.best_score);
      } catch (_) {
        this.cachedRivals = [];
      }
      return this.cachedRivals;
    }
  }

  root.RoninOnline = new OnlineClient();
})(typeof window !== 'undefined' ? window : globalThis);
