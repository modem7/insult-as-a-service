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
];

const PATTERN = new RegExp(`\\b(?:${WORDS.join('|')})\\b`, 'i');

export function containsProfanity(text: string): boolean {
  return PATTERN.test(text);
}
