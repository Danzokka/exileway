/* what the log of the game says about the character in use */
const GAME = { state: 'off' };
/* o nível do outro build não vale para o novo */
FORGET.push(other => { if (other) { Object.keys(GAME).forEach(k => delete GAME[k]); GAME.state = 'off'; checkGame(); } });
const LOG_READS = () => tr('game.log_reads');
const levelsText = () => tr('game.levels', GAME);

const GAME_NOTES = {
  ask: () => [navIcon('character'), `<b>${tr('game.ask')}</b><small>${LOG_READS()}</small>`, button(tr('common.allow'), { kind: 'pri', data: 'data-game="allow"' }) + button(tr('game.not_now'), { kind: 'gh', data: 'data-game="deny"' })],
  pick: () => [navIcon('character'), `<b>${tr('game.pick', { build: esc(D.build) })}</b><small>${tr('game.pick_note')}</small>`, GAME.candidates.map(c => button(tr('common.class_level', { name: esc(c.name), level: c.level }), { data: `data-claim="${esc(c.name)}"` })).join('') + button(tr('game.none_of_them'), { kind: 'gh', data: 'data-claim=""' })],
  behind: () => [glyph('warn'), `<b>${levelsText()}</b><small>${tr('game.behind_note')}</small>`, button(tr('common.update'), { icon: 'refresh', kind: 'pri', data: 'data-recalc' })]
};
function paintGame() {
  if (!D) return;
  const box = $('#game-note'), note = GAME_NOTES[GAME.state]?.(); paintWho();
  if (!box) return;
  box.hidden = !note; box.className = `gnote ${GAME.state}`;
  if (note) box.innerHTML = `${note[0]}<span>${note[1]}</span><div class="acts">${note[2]}</div>`;
}
async function checkGame() {
  const before = JSON.stringify(GAME), of = D?.build;
  try { const now = await api.gameCheck(); if (D?.build !== of) return; Object.keys(GAME).forEach(k => delete GAME[k]); Object.assign(GAME, now); } catch { return; }
  if (await linkOnly()) return checkGame();
  if (JSON.stringify(GAME) === before) return;
  paintGame(); if ($('#game-box')) { paintGameBox(); paintNotices(); }
  const mark = `${D?.build}|${GAME.level}`;
  if (D && GAME.state === 'behind' && state.toldLevel !== mark) { state.toldLevel = mark; save(); say({ icon: glyph('warn'), text: levelsText(), value: tr('common.update'), run: () => openRefresh(tr('shell.update_character')) }); }
}
/* um só personagem da classe quase sempre é o da pessoa; pode ser de um amigo do grupo, então o app liga uma vez por build e dá para desfazer */
async function linkOnly() {
  const build = D?.build, [only, another] = GAME.state === 'pick' ? GAME.candidates : [];
  if (!only || another || state.linked?.includes(build)) return false;
  try { await api.gameClaim(only.name); } catch { return false; }
  state.linked = [...state.linked || [], build]; save();
  say({ icon: glyph('check'), text: tr('game.linked_alone', { name: only.name }), value: tr('common.undo'), run: async () => { if (D?.build !== build) return go('settings'); try { await api.gameClaim(null); } catch (e) { return complain(e); } await checkGame(); } });
  return true;
}
async function onGame(e) {
  const b = e.target.closest('[data-game],[data-claim]'); if (!b) return;
  try { if ('claim' in b.dataset) await api.gameClaim(b.dataset.claim); else await api.gameAllow(b.dataset.game === 'allow'); } catch (err) { return complain(err); }
  await checkGame();
}

/* the same choices, always reachable in the settings */
function paintGameBox() {
  const box = $('#game-box'); if (!box) return;
  const on = !['ask', 'off'].includes(GAME.state), linked = GAME.name && (GAME.level ? tr('game.linked', { name: esc(GAME.name), level: GAME.level }) : esc(GAME.name));
  box.innerHTML = `<div class="krow gamerow">${navIcon('character').replace('class="nv"', 'class="g"')}<span><b>${tr('game.follow')}</b><small class="m">${!on ? tr('game.follow_note') : linked || tr(`game.state_${GAME.state}`) || tr('game.choose_below')}</small></span><button type="button" role="switch" aria-checked="${on}" aria-label="${tr('game.follow')}" id="game-on"><span class="swt" style="display:block"><i></i></span></button></div>
    ${on && GAME.state === 'pick' ? `<div class="acts">${GAME.candidates.map(c => button(tr('common.class_level', { name: esc(c.name), level: c.level }), { data: `data-claim="${esc(c.name)}"` })).join('')}</div>` : ''}
    ${on && GAME.state === 'missing' ? `<div class="acts"><input class="inp" id="game-path" style="flex:1" placeholder="${tr('game.folder_hint')}" aria-label="${tr('game.folder')}" autocomplete="off">${button(tr('game.use_folder'), { data: 'id="game-use"' })}</div>` : ''}
    <div class="acts">${on && 'name' in GAME ? button(tr('game.choose_other'), { kind: 'gh', data: 'id="game-unlink"' }) : ''}${GAME.state !== 'ask' ? button(tr(on ? 'game.off_and_erase' : 'game.erase'), { icon: 'trash', kind: 'gh', data: 'id="game-forget"' }) : ''}</div>`;
  const act = (id, run) => $(id)?.addEventListener('click', async () => { try { await run(); } catch (e) { return complain(e); } await checkGame(); paintGameBox(); paintGame(); });
  act('#game-on', () => api.gameAllow(!on)); act('#game-unlink', () => api.gameClaim(null)); act('#game-use', () => api.gameFolder($('#game-path').value));
  act('#game-forget', async () => { await api.gameForget(); state.linked = []; save(); say({ icon: glyph('trash'), text: tr('game.erased') }); });
}
