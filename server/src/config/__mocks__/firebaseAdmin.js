// In-memory mock of firebase-admin for tests
const data = { users: {}, boxes: {}, parcels: {}, areas: {} };

function getPathParts(ref) {
  if (!ref) return [null, null];
  if (typeof ref === 'string') return ref.split('/');
  if (ref && typeof ref.path === 'string') return ref.path.split('/');
  if (ref && typeof ref.id === 'string' && ref.parent && ref.parent.id) return [ref.parent.id, ref.id];
  return [null, null];
}

function makeQuerySnapshot(docsArr) {
  return { empty: docsArr.length === 0, docs: docsArr, forEach: (cb) => docsArr.forEach(cb) };
}

function createTransactionContext() {
  return {
    get: async (ref) => {
      if (ref && typeof ref.get === 'function') return ref.get();
      const [col, id] = getPathParts(ref);
      if (col && id && data[col] && data[col][id]) return { exists: true, id, data: () => data[col][id] };
      return makeQuerySnapshot([]);
    },
    set: async (ref, val) => {
      const [col, id] = getPathParts(ref);
      if (!col || !id) return;
      data[col] = data[col] || {};
      data[col][id] = { ...(data[col][id] || {}), ...val };
    },
    update: async (ref, val) => {
      const [col, id] = getPathParts(ref);
      if (!col || !id) return;
      if (!data[col] || !data[col][id]) return;
      data[col][id] = { ...data[col][id], ...val };
    },
    delete: async (ref) => {
      const [col, id] = getPathParts(ref);
      if (!col || !id) return;
      if (data[col] && data[col][id]) delete data[col][id];
    }
  };
}

const db = {
  collection: (name) => ({
    where: (field, op, value) => ({
      get: async () => {
        const col = data[name] || {};
        const entries = Object.entries(col || {});
        if (field && op === '==' && typeof value !== 'undefined') {
          const found = entries.filter(([id, d]) => {
            return (d && d[field]) == value;
          });
          return makeQuerySnapshot(found.map(([id, d]) => ({ id, data: () => d })));
        }
        return makeQuerySnapshot(entries.map(([id, d]) => ({ id, data: () => d })));
      }
    }),
    doc: (id) => ({
      id,
      path: `${name}/${id}`,
      get: async () => ({ exists: !!(data[name] && data[name][id]), id, data: () => (data[name] && data[name][id]) }),
      set: async (val) => { data[name] = data[name] || {}; data[name][id] = { ...(data[name][id] || {}), ...val }; },
      update: async (val) => { if (data[name] && data[name][id]) data[name][id] = { ...data[name][id], ...val }; },
      delete: async () => { if (data[name] && data[name][id]) delete data[name][id]; },
      collection: () => ({ add: async (v) => { data[name] = data[name] || {}; const nid = Math.random().toString(36).slice(2,10); data[name][nid] = v; return { id: nid }; } })
    }),
    add: async (val) => { data[name] = data[name] || {}; const id = Math.random().toString(36).slice(2,10); data[name][id] = val; return { id }; },
    get: async () => makeQuerySnapshot(Object.entries(data[name] || {}).map(([id, d]) => ({ id, data: () => d })))
  }),
  batch: () => {
    const ops = [];
    return {
      update: (ref, val) => ops.push({ op: 'update', ref, val }),
      set: (ref, val) => ops.push({ op: 'set', ref, val }),
      commit: async () => {
        for (const o of ops) {
          const [col, id] = getPathParts(o.ref);
          if (!col || !id) continue;
          data[col] = data[col] || {};
          if (o.op === 'set') data[col][id] = { ...(data[col][id] || {}), ...o.val };
          if (o.op === 'update' && data[col] && data[col][id]) data[col][id] = { ...data[col][id], ...o.val };
        }
      }
    };
  },
  runTransaction: async (fn) => {
    const tx = createTransactionContext();
    return fn(tx);
  }
};

function firestoreFn() {
  db.runTransaction = async (fn) => { const tx = createTransactionContext(); return fn(tx); };
  db.FieldValue = firestoreFn.FieldValue;
  return db;
}
firestoreFn.FieldValue = { serverTimestamp: () => ({ seconds: Math.floor(Date.now() / 1000) }) };

module.exports = {
  apps: [],
  initializeApp: () => {},
  credential: { cert: () => ({}) },
  firestore: firestoreFn,
  auth: () => ({
    createUser: async ({ email }) => ({ uid: `test-${Math.random().toString(36).slice(2,9)}`, email }),
    verifyIdToken: async (token) => ({ uid: 'testuid', email: 'test@example.com', role: 'user' })
  }),
  firestoreFieldValue: firestoreFn.FieldValue
};
