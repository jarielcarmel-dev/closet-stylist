import { createApi } from './api-core.js';
import { db } from './db.js';

export const api = createApi({ storage: db, loadSeed: async () => (await fetch('seed.json')).json() });
