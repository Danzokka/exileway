/* what the log of the game says about the character in use */
const GAME = { state: 'off' };
const LOG_READS = 'O app lê níveis, mortes, áreas (com o número que o jogo dá a cada mapa aberto), trocas, o sinal de um pedido de compra (sem o texto nem o nome) e a hora em que o jogo abriu e fechou, no log que o jogo grava. As conversas são ignoradas, e nada sai desta máquina.';
const levelsText = () => `No jogo: ${GAME.level}. No save: ${GAME.saved}`;

const GAME_NOTES = {
  ask: () => [navIcon('character'), `<b>Quer saber quando este personagem ficar para trás do jogo?</b><small>${LOG_READS}</small>`, button('Permitir', { kind: 'pri', data: 'data-game="allow"' }) + button('Agora não', { kind: 'gh', data: 'data-game="deny"' })],
  pick: () => [navIcon('character'), `<b>Qual destes é o ${esc(D.build)}?</b><small>Personagens que o jogo registrou com a mesma classe.</small>`, GAME.candidates.map(c => button(`${esc(c.name)}, nível ${c.level}`, { data: `data-claim="${esc(c.name)}"` })).join('') + button('Nenhum', { kind: 'gh', data: 'data-claim=""' })],
  behind: () => [glyph('warn'), `<b>${levelsText()}</b><small>Os números daqui são do save, não do personagem de hoje.</small>`, button('Atualizar', { icon: 'refresh', kind: 'pri', data: 'data-recalc' })]
};
function paintGame() {
  if (!D) return;
  const box = $('#game-note'), note = GAME_NOTES[GAME.state]?.(); paintWho();
  if (!box) return;
  box.hidden = !note; box.className = `gnote ${GAME.state}`;
  if (note) box.innerHTML = `${note[0]}<span>${note[1]}</span><div class="acts">${note[2]}</div>`;
}
async function checkGame() {
  const before = JSON.stringify(GAME);
  try { const now = await api.gameCheck(); Object.keys(GAME).forEach(k => delete GAME[k]); Object.assign(GAME, now); } catch { return; }
  if (JSON.stringify(GAME) === before) return;
  paintGame(); if ($('#game-box')) { paintGameBox(); paintNotices(); }
  const mark = `${D?.build}|${GAME.level}`;
  if (D && GAME.state === 'behind' && state.toldLevel !== mark) { state.toldLevel = mark; save(); say({ icon: glyph('warn'), text: levelsText(), value: 'Atualizar', run: () => openRefresh('Atualizar o personagem') }); }
}
async function onGame(e) {
  const b = e.target.closest('[data-game],[data-claim]'); if (!b) return;
  try { if ('claim' in b.dataset) await api.gameClaim(b.dataset.claim); else await api.gameAllow(b.dataset.game === 'allow'); } catch (err) { return complain(err); }
  await checkGame();
}

const GAME_STATES = { missing: 'Não achei o log do jogo. Cole a pasta do Path of Exile 2.', unknown: 'Ainda não vi este personagem subir de nível. Por enquanto só reconheço o jogo em inglês.', none: 'Nenhum personagem do jogo ligado a este build.' };
/* the same choices, always reachable in the settings */
function paintGameBox() {
  const box = $('#game-box'); if (!box) return;
  const on = !['ask', 'off'].includes(GAME.state), linked = GAME.name && `${esc(GAME.name)}${GAME.level ? `, nível ${GAME.level} no jogo` : ''}`;
  box.innerHTML = `<div class="krow gamerow">${navIcon('character').replace('class="nv"', 'class="g"')}<span><b>Acompanhar o personagem no jogo</b><small class="m">${!on ? 'Avisa quando o save ficar para trás' : linked || GAME_STATES[GAME.state] || 'Escolha o personagem abaixo'}</small></span><button type="button" role="switch" aria-checked="${on}" aria-label="Acompanhar o personagem no jogo" id="game-on"><span class="swt" style="display:block"><i></i></span></button></div>
    ${on && GAME.state === 'pick' ? `<div class="acts">${GAME.candidates.map(c => button(`${esc(c.name)}, nível ${c.level}`, { data: `data-claim="${esc(c.name)}"` })).join('')}</div>` : ''}
    ${on && GAME.state === 'missing' ? `<div class="acts"><input class="inp" id="game-path" style="flex:1" placeholder="C:\\Jogos\\Path of Exile 2" aria-label="Pasta do jogo" autocomplete="off">${button('Usar esta pasta', { data: 'id="game-use"' })}</div>` : ''}
    <div class="acts">${on && 'name' in GAME ? button('Escolher outro personagem', { kind: 'gh', data: 'id="game-unlink"' }) : ''}${GAME.state !== 'ask' ? button(on ? 'Desligar e apagar o que foi lido' : 'Apagar o que foi lido', { icon: 'trash', kind: 'gh', data: 'id="game-forget"' }) : ''}</div>`;
  const act = (id, run) => $(id)?.addEventListener('click', async () => { try { await run(); } catch (e) { return complain(e); } await checkGame(); paintGameBox(); paintGame(); });
  act('#game-on', () => api.gameAllow(!on)); act('#game-unlink', () => api.gameClaim(null)); act('#game-use', () => api.gameFolder($('#game-path').value));
  act('#game-forget', async () => { await api.gameForget(); say({ icon: glyph('trash'), text: 'Apagado. A leitura do log ficou desligada' }); });
}
