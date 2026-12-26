/* o stash fica num arquivo que o Rust grava. O que versões antigas guardaram no navegador só sai daqui quando ele confirma o arquivo */
const stashParts = () => ({ at: state.stashAt ?? null, piles: state.stash, tabs: state.tabs, log: state.stashLog });
const STASH_FILE = {
  // a cópia do navegador só existe enquanto não foi levada, então ela é sempre a mais nova
  browser: !TAURI || !!(Object.keys(state.stash).length || state.tabs.length || state.stashLog.length),
  ready: false, error: '', sent: JSON.stringify(stashParts()), turn: Promise.resolve()
};
const browserCopy = () => JSON.stringify(STASH_FILE.browser ? state : { ...state, stash: undefined, tabs: undefined, stashLog: undefined, stashAt: undefined });

async function loadStash() {
  if (!TAURI || STASH_FILE.ready) return;
  const old = STASH_FILE.browser && stashParts(), sent = JSON.stringify(old);
  try {
    const { at, piles, tabs, log } = await api.stash(old || null);
    if (!old) Object.assign(state, { stash: piles, tabs, stashLog: log, stashAt: at });
    Object.assign(STASH_FILE, { browser: false, ready: true, error: '', sent: old ? sent : JSON.stringify(stashParts()) });
    save();
  } catch (e) { if (!old) STASH_FILE.error = errorText(e); complain(e); }
}
/* uma gravação por vez, na ordem, para a mais velha não ficar por cima */
function keepStash() {
  const text = JSON.stringify(stashParts());
  if (STASH_FILE.browser || text === STASH_FILE.sent) return;
  STASH_FILE.sent = text;
  // sem ter lido o arquivo, gravar apagaria o que está nele
  if (!STASH_FILE.ready) return complain(STASH_FILE.error);
  STASH_FILE.turn = STASH_FILE.turn.then(() => text === STASH_FILE.sent && api.stash(JSON.parse(text))).catch(complain);
}
