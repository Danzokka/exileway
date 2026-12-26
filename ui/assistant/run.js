/* one answer at a time: events of the agent become the parts of a message */
const CHAT = { agents: null, run: null, queue: [], limit: null, listening: false, unread: false };
/* cards come from the answers of the tools, not from what the model writes */
const CARD_OF = {
  suggest_change: (input, r) => ({ type: 'change', title: input.title, input, changes: r.changes, attributes: r.attributes, required: r.required }),
  find_upgrades: (input, r) => ({ type: 'search', slot: input.slot, mods: r.best_mods.slice(0, 5), link: r.link }),
  best_piece: (input, r) => ({ type: 'ladder', slot: input.slot, today: r.dps_today, goal: r.goal || 'damage', steps: r.steps.map(s => { const by = r.goal === 'defence' ? 'ehp' : 'dps'; return { mods: s.mods, gain: s[`${by}_percent`], lost: s[`${by}_lost_to_ceiling_percent`], missing: s.missing_attributes, link: s.link }; }) }),
  trade_link: (_, r) => ({ type: 'link', link: r.link }),
  rate_items: (input, r) => ({ type: 'rated', dps: r.dps, items: r.items.filter(i => !i.error).slice(0, 4).map(i => ({ title: i.title, base: i.base, slot: i.slot, rarity: i.rarity, dps: i.delta.CombinedDPS, ehp: i.delta.TotalEHP, text: input.items[i.index] })) })
};
/* o erro fica com o código, e o texto sai no idioma de quem lê */
const keptError = e => ({ code: e?.code, params: e?.params, message: e?.message || String(e) });
const running = talk => CHAT.run && (!talk || CHAT.run.talk === talk);

function onAnswer({ payload: { kind, value } }) {
  const run = CHAT.run; if (!run) return;
  const { parts } = run.msg, last = parts.at(-1);
  if (kind === 'session') run.talk.session = value;
  else if (kind === 'limit') { CHAT.limit = { agent: run.talk.agent, at: value.resets_at }; run.msg.limited = true; }
  else if (kind === 'delta') { if (last?.kind === 'text' && last.open) last.text += value; else parts.push({ kind: 'text', text: value, open: true }); }
  else if (kind === 'text') { if (last?.kind === 'text' && last.open) { last.text = value; delete last.open; } else parts.push({ kind: 'text', text: value }); }
  else if (kind === 'tool') {
    if (last?.kind === 'text') delete last.open;
    const step = { id: value.id, name: value.name, input: value.input, state: 'on', pic: value.input?.swap_support?.to };
    if (last?.kind === 'work') last.steps.push(step); else parts.push({ kind: 'work', steps: [step] });
  }
  else if (kind === 'tool_end') endStep(parts, value, run.talk.patch?.unmeasured);
  else if (kind === 'failed') run.msg.error = keptError(value);
  paintRun();
}
/* `unmeasured`: a conversa é sobre um patch que o motor ainda não tem */
function endStep(parts, { id, failed, result }, unmeasured) {
  const work = parts.find(p => p.steps?.some(s => s.id === id)), step = work?.steps.find(s => s.id === id); if (!step) return;
  step.state = failed ? 'no' : 'ok';
  if (step.name === 'simulate' && !failed && result && !unmeasured) step.gain = result?.changes?.CombinedDPS?.percent ?? 0;
  if (!failed && result?.date) step.date = result.date;
  if (failed || !result || !CARD_OF[step.name]) return;
  try { parts.push({ kind: 'card', ...CARD_OF[step.name](step.input, result), ...unmeasured && { unmeasured } }); } catch { return; }
  if (step.name === 'suggest_change') { work.steps = work.steps.filter(s => s !== step); if (!work.steps.length) parts.splice(parts.indexOf(work), 1); }
}
/* what the history keeps of a finished step */
const settle = msg => msg.parts.forEach(p => { delete p.open; p.steps?.forEach(s => { if (s.state === 'on') s.state = 'cut'; s.input = briefInput(s.input); }); });

/* `ask` is what the person wrote, what they attached and the conversation it belongs to */
const putAsk = ask => { if (CHAT.run) { CHAT.queue.push(ask); paintQueue(); } else sendAsk(ask); };
const draftOf = (text, chips, screen) => ({ text, chips, prompt: promptOf(text, chips, screen), talk: TALK.current, agent: agent().agent });
async function sendAsk(ask) {
  const { talk } = ask, msg = { role: 'agent', parts: [] }, started = Date.now();
  talk.agent = ask.agent; talk.title ||= ask.text.slice(0, TITLE_LENGTH);
  talk.msgs.push({ role: 'user', text: ask.text, chips: ask.chips.map(({ kind, label }) => ({ kind, label })), prompt: ask.prompt }, msg);
  CHAT.run = { talk, msg, started }; CHAT.limit = null; keepTalk(talk, TALK.current === talk); if (TALK.current === talk) drawTalk(true); paintQueue(); paintBusy();
  let failure = null;
  try {
    if (!CHAT.listening) { await listen('assistant-event', onAnswer); CHAT.listening = true; }
    await api.ask(talk.agent, ask.prompt, state.effort, modelOf(talk.agent) || null, talk.session, talk.scope || (talk.patch ? 'patch_notes' : null));
  } catch (e) { failure = keptError(e); }
  const { stopped, next } = CHAT.run;
  settle(msg); msg.ms = Date.now() - started;
  if (stopped) { msg.stopped = true; delete msg.error; } else if (failure) msg.error ||= failure;
  CHAT.run = null; keepTalk(talk, TALK.current === talk); ask.after?.();
  // after a stop or an error, what waits in this conversation is only sent by the person
  if (!next && (stopped || msg.error)) CHAT.queue.forEach(a => { if (a.talk === talk) a.held = true; });
  if (TALK.current === talk) paintRun(msg);
  paintQueue(); paintBusy();
  const queued = next || CHAT.queue.find(a => !a.held);
  if (!queued || queued.talk !== talk) finished(msg, talk);
  if (queued) { CHAT.queue = CHAT.queue.filter(a => a !== queued); return sendAsk(queued); }
}
function stopAsk() { if (CHAT.run && !CHAT.run.stopped) { CHAT.run.stopped = true; api.stop(); paintBusy(); } }
/* sends a queued question in place of the answer in progress */
function sendNow(ask) { delete ask.held; const rest = CHAT.queue.filter(a => a !== ask), taken = CHAT.run?.next; CHAT.queue = taken ? [ask, ...rest] : rest; paintQueue(); if (taken) return; if (CHAT.run) { CHAT.run.next = ask; stopAsk(); } else sendAsk(ask); }

function finished(msg, talk) {
  const here = chatOpen() && TALK.current === talk;
  if (here && document.hasFocus()) return;
  CHAT.unread = true; paintBusy();
  if (!here) say({ icon: glyph(msg.error ? 'x' : 'spark'), text: tr(msg.error ? 'assistantRun.ended_error' : 'assistantRun.answered'), value: tr('assistantRun.read'), run: async () => { await openChat(); showTalk(talk); } });
  if (!document.hasFocus()) window.__TAURI__?.window?.getCurrentWindow().requestUserAttention?.(2)?.catch?.(() => {});
}
