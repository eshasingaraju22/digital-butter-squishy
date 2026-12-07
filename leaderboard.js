(() => {
  'use strict';
  const config = window.BUTTER_LEADERBOARD;
  if (!config?.url || !config.key?.startsWith('sb_publishable_')) return;
  const $ = selector => document.querySelector(selector);
  const dialog = $('#leaderboard');
  const openButton = $('#leaderboard-open');
  const form = $('#leaderboard-join');
  const member = $('#leaderboard-member');
  const list = $('#leaderboard-list');
  const empty = $('#leaderboard-empty');
  const status = $('#leaderboard-status');
  const leaveButton = $('#leaderboard-leave');
  const storageKey = 'butter-leaderboard-v1';
  let syncTimer, inFlight, refreshing = false, busy = false, lastBoard = null;
  let saved = readSaved();

  function readSaved() {
    try {
      const value = JSON.parse(localStorage.getItem(storageKey));
      return value && /^[a-f0-9]{64}$/.test(value.token) && Number.isSafeInteger(value.score) && value.score >= 0 ? value : null;
    } catch { return null; }
  }
  function writeSaved(value) {
    localStorage.setItem(storageKey, JSON.stringify(value));
    saved = value;
  }
  const locked = action => navigator.locks
    ? navigator.locks.request(storageKey, action)
    : Promise.resolve().then(action);
  function tell(message = '') { status.textContent = message; }
  function setBusy(value) {
    busy = value;
    $('#leaderboard-submit').disabled = value;
    leaveButton.disabled = value;
  }
  function updateMember() {
    const joined = Boolean(saved?.joined);
    form.hidden = joined;
    member.hidden = !joined;
    if (!joined) return;
    $('#leaderboard-name').textContent = saved.nickname;
    const rank = lastBoard?.player?.rank;
    $('#leaderboard-personal').textContent = `${saved.score.toLocaleString()} ${saved.score === 1 ? 'squish' : 'squishes'}${rank ? ` · #${rank}` : ''}`;
    leaveButton.textContent = saved.leaving ? 'retry leaving leaderboard' : 'leave leaderboard';
  }
  function render(board) {
    lastBoard = board;
    list.replaceChildren();
    empty.hidden = board.entries.length > 0;
    empty.textContent = 'the board is fresh as butter. be the first to join ♡';
    for (const entry of board.entries) {
      const row = document.createElement('li');
      if (entry.is_you) row.className = 'is-you';
      const rank = document.createElement('span');
      rank.className = 'leaderboard-rank'; rank.textContent = String(entry.rank).padStart(2, '0');
      const name = document.createElement('span');
      name.className = 'leaderboard-player'; name.textContent = entry.nickname + (entry.is_you ? ' · you' : '');
      const score = document.createElement('span');
      score.className = 'leaderboard-score'; score.textContent = entry.score.toLocaleString();
      score.setAttribute('aria-label', `${entry.score.toLocaleString()} ${entry.score === 1 ? 'squish' : 'squishes'}`);
      row.append(rank, name, score); list.append(row);
    }
    updateMember();
  }
  async function rpc(name, data, keepalive = false) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(`${config.url}/rest/v1/rpc/${name}`, {
        method: 'POST', headers: { apikey: config.key, 'Content-Type': 'application/json' },
        body: JSON.stringify(data), signal: controller.signal, keepalive,
      });
      const result = await response.json();
      if (!response.ok) {
        const error = new Error(result.message || 'Leaderboard unavailable');
        error.code = result.code; throw error;
      }
      return result;
    } finally { clearTimeout(timeout); }
  }
  async function acceptBoard(board, token) {
    await locked(() => {
      const current = readSaved();
      if (current?.token === token && current.joined && !current.leaving) {
        if (board.player) {
          writeSaved({ ...current, nickname: board.player.nickname, score: Math.max(current.score, board.player.score) });
        } else {
          // Another tab may have removed this entry. Never silently rejoin it.
          writeSaved({ ...current, joined: false, score: 0 });
        }
      } else saved = current;
    });
    if (dialog.open) render(board);
  }
  async function refresh() {
    if (refreshing) return;
    refreshing = true; $('#leaderboard-refresh').disabled = true;
    try {
      saved = readSaved();
      if (saved?.leaving) { await leave(); return; }
      if (saved?.joined) await sync();
      const token = saved?.joined ? saved.token : null;
      const board = await rpc('butter_board', { p_token: token });
      await acceptBoard(board, token);
      if (!saved?.joined) render(board);
      if (saved?.joined && saved.score > (board.player?.score ?? 0)) tell('your latest squishes will sync when the connection returns.');
      else tell();
    } catch {
      if (!lastBoard) { empty.hidden = false; empty.textContent = 'the board is taking a tiny break.'; }
      tell('couldn’t reach the leaderboard. try refresh in a moment—you can keep squishing.');
    } finally { refreshing = false; $('#leaderboard-refresh').disabled = false; updateMember(); }
  }
  function scheduleSync(delay = 5000) {
    if (syncTimer) return;
    syncTimer = setTimeout(() => { syncTimer = null; void sync(); }, delay);
  }
  async function sync(keepalive = false) {
    if (inFlight) return inFlight;
    saved = readSaved();
    if (!saved?.joined || saved.leaving) return;
    const snapshot = { ...saved };
    inFlight = (async () => {
      try {
        const board = await rpc('butter_sync', { p_token: snapshot.token, p_score: snapshot.score }, keepalive);
        await acceptBoard(board, snapshot.token);
        if (dialog.open) tell();
      } catch (error) {
        if (error.code === 'P0002') {
          await locked(() => {
            const current = readSaved();
            if (current?.token === snapshot.token && !current.leaving) writeSaved({ ...current, joined: false, score: 0 });
          });
          updateMember();
        } else {
          if (dialog.open) tell('your squishes are saved here. reconnect to sync them to the board.');
          // No request loop while offline. Retry on the next squish, opening,
          // online event, or page visit, keeping unsent points in this browser.
        }
      } finally { inFlight = null; }
    })();
    return inFlight;
  }
  async function join(event) {
    event.preventDefault();
    if (busy || !form.reportValidity()) return;
    const nickname = $('#leaderboard-nickname').value.trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9 _.-]{1,19}$/.test(nickname)) {
      tell('use 2–20 letters, numbers, spaces, dots, dashes or underscores.'); return;
    }
    setBusy(true); tell('saving your spot…');
    try {
      await locked(() => {
        const existing = readSaved();
        const token = existing?.token || Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('');
        // Check durable storage before creating a public entry, so its owner
        // always retains the token needed to update or leave it.
        writeSaved({ token, nickname, score: existing?.joined ? existing.score : 0, joined: Boolean(existing?.joined), leaving: false });
      });
      const board = await rpc('butter_join', { p_token: saved.token, p_nickname: nickname });
      await locked(() => writeSaved({ ...readSaved(), nickname, score: board.player.score, joined: true, leaving: false }));
      form.reset(); render(board); tell('you’re in! your next squish counts ♡');
      setBusy(false);
      leaveButton.focus({ preventScroll: true });
    } catch (error) {
      tell(error.code === '23505' ? 'that nickname is taken. try another little butter name.'
        : error.name === 'QuotaExceededError' || error.name === 'SecurityError' ? 'enable browser storage to join. you can still view the board and squish.'
        : 'couldn’t join just yet. check your connection and try again.');
    } finally { setBusy(false); }
  }
  async function leave() {
    if (busy) return;
    setBusy(true); tell('removing your public entry…');
    clearTimeout(syncTimer); syncTimer = null;
    try {
      await locked(() => { const current = readSaved(); if (current) writeSaved({ ...current, leaving: true }); });
      await inFlight;
      if (saved?.token) await rpc('butter_leave', { p_token: saved.token });
      await locked(() => { const current = readSaved(); if (current) writeSaved({ ...current, joined: false, leaving: false, score: 0, nickname: '' }); });
      lastBoard = null; list.replaceChildren(); empty.hidden = false;
      empty.textContent = 'your entry has been removed ♡';
      form.reset(); updateMember(); tell('you’ve left the board. your private squish counter stays yours.');
    } catch {
      tell('new scores are paused, but your public entry is still visible. reconnect and tap “retry leaving leaderboard” to remove it.');
    } finally { setBusy(false); updateMember(); }
  }

  openButton.hidden = false;
  openButton.addEventListener('click', () => {
    saved = readSaved(); updateMember(); dialog.showModal(); void refresh();
  });
  $('#leaderboard-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => openButton.focus({ preventScroll: true }));
  $('#leaderboard-refresh').addEventListener('click', () => void refresh());
  form.addEventListener('submit', join);
  leaveButton.addEventListener('click', () => void leave());
  document.addEventListener('butter:squish', () => {
    void locked(() => {
      const current = readSaved();
      if (!current?.joined || current.leaving) return;
      writeSaved({ ...current, score: Math.min(100000000, current.score + 1) });
      if (dialog.open) updateMember();
      scheduleSync();
    }).catch(() => { if (dialog.open) tell('browser storage is unavailable. your latest score could not be saved.'); });
  });
  window.addEventListener('storage', event => {
    if (event.key !== storageKey) return;
    saved = readSaved(); updateMember();
  });
  window.addEventListener('online', () => { if (saved?.leaving) void leave(); else void sync(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) void sync(true); });
  window.addEventListener('pagehide', () => { void sync(true); });
  // Viewing the toy never joins the leaderboard or sends squish counts.
  // Only a previous, explicit opt-in enables background score syncing.
  if (saved?.leaving) void leave();
  else if (saved?.joined) void sync();
})();
