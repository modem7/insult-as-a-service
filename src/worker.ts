import insults from '../data/insults.json' with { type: 'json' };
import { createApp } from './app.js';
import type { Insult } from './core/types.js';

export default createApp(insults as Insult[]);
