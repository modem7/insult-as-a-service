// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
const WORDS = [
  'shit',
  'shite',
  'shitty',
  'bullshit',
  'fuck',
  'fucked',
  'fucking',
  'fucker',
  'damn',
  'damned',
  'goddamn',
  'hell',
  'crap',
  'crappy',
  'ass',
  'asshole',
  'arse',
  'arsehole',
  'bastard',
  'bitch',
  'piss',
  'pissed',
  'bollocks',
  'dick',
  'twat',
  'wank',
  'wanker',
  'bloody',
  'bugger',
  'prick',
  'cock',
  'cunt',
  'dumbass',
  'jackass',
  'motherfucker',
];

const PATTERN = new RegExp(`\\b(?:${WORDS.join('|')})(?:s|es|ed|ing|ted|ting)?\\b`, 'i');

const INVISIBLE = /\p{Cf}/gu;

export function containsProfanity(text: string): boolean {
  // Strip invisible format characters first so one inside a word cannot dodge the \b match.
  return PATTERN.test(text.replace(INVISIBLE, ''));
}
