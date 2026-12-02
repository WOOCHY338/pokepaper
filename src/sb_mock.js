// TEST ONLY: fake supabase-js (broadcast over BroadcastChannel, auth + table in localStorage). Not part of the product.
(function () {
  function createClient() {
    const chans = new Set();
    const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
    const lsSet = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    const client = {
      channel(name, opts) {
        const bc = new BroadcastChannel('mock-' + name), handlers = [];
        bc.onmessage = ev => { const { event, payload } = ev.data; handlers.forEach(h => { if (h.event === event) h.cb({ type: 'broadcast', event, payload }); }); };
        const ch = {
          on(type, filt, cb) { handlers.push({ event: filt.event, cb }); return ch; },
          subscribe(cb) { setTimeout(() => cb && cb('SUBSCRIBED'), 150); return ch; },
          send({ event, payload }) { if (window.__mockDrop && Math.random() < window.__mockDrop) return Promise.resolve('ok'); bc.postMessage({ event, payload }); return Promise.resolve('ok'); },
          _close() { bc.close(); }
        };
        chans.add(ch); return ch;
      },
      removeChannel(ch) { try { ch._close(); } catch (e) {} chans.delete(ch); },
      auth: {
        async getSession() { const s = lsGet('mock_session', null); return { data: { session: s } }; },
        async signUp({ email, password, options }) {
          const users = lsGet('mock_users', {});
          if (Object.values(users).some(u => u.nick === options.data.nickname)) return { data: {}, error: { message: 'Database error saving new user' } };
          if (users[email]) return { data: {}, error: { message: 'User already registered' } };
          const user = { id: 'uid-' + Math.random().toString(36).slice(2), user_metadata: { nickname: options.data.nickname } };
          users[email] = { pw: password, user, nick: options.data.nickname }; lsSet('mock_users', users);
          const session = { user }; lsSet('mock_session', session); return { data: { user, session }, error: null };
        },
        async signInWithPassword({ email, password }) {
          const u = lsGet('mock_users', {})[email];
          if (!u || u.pw !== password) return { data: {}, error: { message: 'Invalid login credentials' } };
          const session = { user: u.user }; lsSet('mock_session', session); return { data: { user: u.user, session }, error: null };
        },
        async signOut() { localStorage.removeItem('mock_session'); return { error: null }; }
      },
      from(table) {
        const all = () => lsGet('mock_tbl_' + table, {});
        return {
          select() { return { eq(col, val) { return { async maybeSingle() { const r = all()[val]; window.__mockReads = (window.__mockReads || 0) + 1; return { data: r || null, error: null }; } }; } }; },
          async upsert(row) { const t = all(); t[row.user_id] = row; lsSet('mock_tbl_' + table, t); window.__mockWrites = (window.__mockWrites || 0) + 1; return { error: null }; }
        };
      }
    };
    return client;
  }
  window.supabase = { createClient };
})();
