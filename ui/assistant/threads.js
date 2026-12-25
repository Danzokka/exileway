/* conversations kept on this machine */
const MAX_TALKS = 30, MAX_MESSAGES = 40, TITLE_LENGTH = 60;
state.talks = state.talks || [];
state.effort = state.effort || 'standard';
if (state.chat) {
  const msgs = (state.chat.msgs || []).map(m => m.role === 'user' ? m : { role: 'agent', parts: [{ kind: 'text', text: (m.parts || []).filter(Boolean).join('\n\n') }] });
  if (msgs.length) state.talks.push({ id: String(Date.now()), agent: state.chat.agent, session: state.chat.session, title: msgs[0].text?.slice(0, TITLE_LENGTH) || 'Conversa', at: Date.now(), msgs });
  state.agent ||= state.chat.agent; delete state.chat;
}

const TALK = { current: null };
const talkById = id => state.talks.find(t => t.id === id);
const newTalk = () => ({ id: String(Date.now()), agent: agent()?.agent, session: null, title: '', at: Date.now(), build: D?.build || '', msgs: [] });
/* a conversation only enters the history with its first question */
function keepTalk(talk, current) {
  talk.at = Date.now(); talk.msgs = talk.msgs.slice(-MAX_MESSAGES);
  state.talks = [talk, ...state.talks.filter(t => t !== talk)].slice(0, MAX_TALKS); if (current) state.talk = talk.id; save();
}
/* removes a conversation and returns what brings it back with its queue */
function dropTalk(id) {
  const gone = talkById(id), asks = CHAT.queue.filter(a => a.talk.id === id);
  state.talks = state.talks.filter(t => t.id !== id); CHAT.queue = CHAT.queue.filter(a => a.talk.id !== id); if (TALK.current?.id === id) TALK.current = newTalk(); save();
  return () => {
    if (!talkById(id)) {
      state.talks = [gone, ...state.talks.slice(0, MAX_TALKS - 1)].sort((a, z) => z.at - a.at);
      CHAT.queue.push(...asks.map(a => ({ ...a, held: true }))); save();
    }
    return talkById(id);
  };
}

const agent = () => CHAT.agents?.find(a => a.agent === (TALK.current?.msgs.length ? TALK.current.agent : state.agent)) || CHAT.agents?.[0];
