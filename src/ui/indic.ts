/**
 * Phonetic typing for the Writing Pad: English letters in, Telugu or Hindi out.
 *
 *   transliterate('amma', 'te')    -> అమ్మ
 *   transliterate('namaste', 'hi') -> नमस्ते
 *
 * Everything runs in the page, so nothing a student writes is sent to a typing service.
 * Capitals choose the retroflex letters (t/T, d/D, n/N, l/L); `alternatives` offers the
 * nearby spellings so nobody has to know that to get the word they meant.
 */

export type Script = 'te' | 'hi';

/** Spellings (the first is shown on the on-screen key), the letter, and its sign after a consonant. */
type Vowel = [spellings: string, letter: string, sign: string];
type Consonant = [spellings: string, letter: string];

interface ScriptTable {
  vowels: Vowel[];
  consonants: Consonant[];
  virama: string;
  anusvara: string;
  marks: [spelling: string, mark: string][];
  /** Letters with no phonetic spelling, offered only as on-screen keys. */
  rare: string[];
  /** Consonants before which n (and m) are written as a dot. */
  dotBefore: Record<string, string[]>;
  /** Pairs offered as alternatives, e.g. t for T. */
  swaps: [string, string][];
  /** Everyday words whose usual English spelling is ambiguous. */
  words: Record<string, string>;
}

const STOPS = ['k', 'kh', 'g', 'gh', 'ch', 'chh', 'j', 'jh', 'T', 'Th', 'D', 'Dh', 't', 'th', 'd', 'dh', 'ksh'];
const LIPS = ['p', 'ph', 'b', 'bh'];

const TABLES: Record<Script, ScriptTable> = {
  te: {
    vowels: [
      ['a', 'అ', ''], ['aa A', 'ఆ', 'ా'], ['i', 'ఇ', 'ి'], ['ee ii I', 'ఈ', 'ీ'], ['u', 'ఉ', 'ు'], ['oo uu U', 'ఊ', 'ూ'],
      ['Ru r^', 'ఋ', 'ృ'], ['e', 'ఎ', 'ె'], ['E ae', 'ఏ', 'ే'], ['ai', 'ఐ', 'ై'], ['o', 'ఒ', 'ొ'], ['O oa', 'ఓ', 'ో'], ['au ou', 'ఔ', 'ౌ'],
    ],
    consonants: [
      ['k q', 'క'], ['kh', 'ఖ'], ['g', 'గ'], ['gh', 'ఘ'], ['ch c', 'చ'], ['chh Ch', 'ఛ'], ['j z', 'జ'], ['jh', 'ఝ'],
      ['T', 'ట'], ['Th', 'ఠ'], ['D', 'డ'], ['Dh', 'ఢ'], ['N', 'ణ'], ['t', 'త'], ['th', 'థ'], ['d', 'ద'], ['dh', 'ధ'], ['n', 'న'],
      ['p', 'ప'], ['ph f', 'ఫ'], ['b', 'బ'], ['bh', 'భ'], ['m', 'మ'], ['y', 'య'], ['r', 'ర'], ['l', 'ల'], ['v w', 'వ'],
      ['sh', 'శ'], ['Sh S', 'ష'], ['s', 'స'], ['h', 'హ'], ['L', 'ళ'], ['ksh kSh', 'క్ష'], ['jn', 'జ్ఞ'], ['R', 'ఱ'], ['x', 'క్స'],
    ],
    virama: '్',
    anusvara: 'ం',
    marks: [['M', 'ం'], ['H', 'ః']],
    rare: ['ఙ', 'ఞ', 'ఁ'],
    dotBefore: { n: STOPS, m: [...STOPS, ...LIPS, 's', 'sh', 'Sh', 'h', 'v'] },
    swaps: [['a', 'aa'], ['i', 'ee'], ['u', 'oo'], ['e', 'E'], ['o', 'O'], ['t', 'T'], ['d', 'D'], ['th', 'Th'], ['dh', 'Dh'], ['n', 'N'], ['l', 'L'], ['sh', 'Sh'], ['s', 'sh']],
    words: {
      nenu: 'నేను', memu: 'మేము', vadu: 'వాడు', vaadu: 'వాడు', vaallu: 'వాళ్ళు', ledu: 'లేదు', kadu: 'కాదు', emi: 'ఏమి', ela: 'ఎలా',
      ekkada: 'ఎక్కడ', akkada: 'అక్కడ', ikkada: 'ఇక్కడ', chala: 'చాలా', naku: 'నాకు', peru: 'పేరు', roju: 'రోజు', nanna: 'నాన్న', raju: 'రాజు',
      chettu: 'చెట్టు', neellu: 'నీళ్ళు', badi: 'బడి', desham: 'దేశం', bhasha: 'భాష', andhra: 'ఆంధ్ర', school: 'స్కూల్',
      vidyarthi: 'విద్యార్థి', krishna: 'కృష్ణ', prashna: 'ప్రశ్న',
    },
  },
  hi: {
    vowels: [
      ['a', 'अ', ''], ['aa A', 'आ', 'ा'], ['i', 'इ', 'ि'], ['ee ii I', 'ई', 'ी'], ['u', 'उ', 'ु'], ['oo uu U', 'ऊ', 'ू'],
      ['r^', 'ऋ', 'ृ'], ['e E', 'ए', 'े'], ['ai', 'ऐ', 'ै'], ['o O', 'ओ', 'ो'], ['au ou', 'औ', 'ौ'],
    ],
    consonants: [
      ['k', 'क'], ['kh', 'ख'], ['g', 'ग'], ['gh', 'घ'], ['ch c', 'च'], ['chh Ch', 'छ'], ['j', 'ज'], ['jh', 'झ'],
      ['T', 'ट'], ['Th', 'ठ'], ['D', 'ड'], ['Dh', 'ढ'], ['N', 'ण'], ['t', 'त'], ['th', 'थ'], ['d', 'द'], ['dh', 'ध'], ['n', 'न'],
      ['p', 'प'], ['ph', 'फ'], ['b', 'ब'], ['bh', 'भ'], ['m', 'म'], ['y', 'य'], ['r', 'र'], ['l', 'ल'], ['v w', 'व'],
      ['sh', 'श'], ['Sh S', 'ष'], ['s', 'स'], ['h', 'ह'], ['ksh kSh', 'क्ष'], ['jn', 'ज्ञ'], ['R', 'ड़'], ['Rh', 'ढ़'],
      ['z', 'ज़'], ['f', 'फ़'], ['q', 'क़'], ['L', 'ळ'], ['x', 'क्स'],
    ],
    virama: '्',
    anusvara: 'ं',
    marks: [['M', 'ं'], ['~', 'ँ'], ['H', 'ः']],
    rare: ['ङ', 'ञ', 'ऑ', 'ॉ', '।'],
    dotBefore: { n: [...STOPS, 's', 'sh', 'Sh'], m: LIPS },
    swaps: [['a', 'aa'], ['i', 'ee'], ['u', 'oo'], ['t', 'T'], ['d', 'D'], ['th', 'Th'], ['dh', 'Dh'], ['n', 'N'], ['D', 'R'], ['Dh', 'Rh'], ['ch', 'chh'], ['sh', 'Sh'], ['s', 'sh'], ['j', 'z'], ['ph', 'f']],
    words: {
      main: 'मैं', mein: 'में', hain: 'हैं', hoon: 'हूँ', hun: 'हूँ', nahi: 'नहीं', nahin: 'नहीं', yah: 'यह', yeh: 'यह', vah: 'वह', woh: 'वह',
      kyon: 'क्यों', kyun: 'क्यों', yahan: 'यहाँ', wahan: 'वहाँ', vahan: 'वहाँ', kahan: 'कहाँ', hamara: 'हमारा', tumhara: 'तुम्हारा',
      accha: 'अच्छा', acha: 'अच्छा', achha: 'अच्छा', bhai: 'भाई', pyar: 'प्यार', pani: 'पानी', mata: 'माता', kitab: 'किताब', kahani: 'कहानी',
      ladka: 'लड़का', ladki: 'लड़की', karna: 'करना', karta: 'करता', karte: 'करते', likhna: 'लिखना', padhna: 'पढ़ना', padhai: 'पढ़ाई',
      kehna: 'कहना', rehna: 'रहना', janta: 'जनता', patni: 'पत्नी', agni: 'अग्नि', bhakti: 'भक्ति', bhejna: 'भेजना', bhejne: 'भेजने', bharat: 'भारत', kavi: 'कवि', yadi: 'यदि', shakti: 'शक्ति', gyan: 'ज्ञान', vigyan: 'विज्ञान', sanskrit: 'संस्कृत', krishna: 'कृष्ण',
      vidyarthi: 'विद्यार्थी', school: 'स्कूल', mumbai: 'मुंबई',
    },
  },
};

type Token = { kind: 'vowel' | 'consonant' | 'mark' | 'other'; id: string; letter: string; sign: string };

/** For each script: every spelling, longest first, so that "kh" wins over "k". */
const SPELLINGS = Object.fromEntries((Object.keys(TABLES) as Script[]).map((script) => {
  const table = TABLES[script];
  const entries: [string, Token][] = [];
  for (const [spellings, letter, sign] of table.vowels) {
    const all = spellings.split(' ');
    all.forEach((s) => entries.push([s, { kind: 'vowel', id: all[0], letter, sign }]));
  }
  for (const [spellings, letter] of table.consonants) {
    const all = spellings.split(' ');
    all.forEach((s) => entries.push([s, { kind: 'consonant', id: all[0], letter, sign: '' }]));
  }
  for (const [spelling, mark] of table.marks) entries.push([spelling, { kind: 'mark', id: spelling, letter: mark, sign: '' }]);
  return [script, entries.sort((a, b) => b[0].length - a[0].length)];
})) as Record<Script, [string, Token][]>;

const byId = (script: Script, id: string): Token => SPELLINGS[script].find(([, t]) => t.id === id)![1];

function tokenize(roman: string, script: Script): Token[] {
  const tokens: Token[] = [];
  for (let i = 0; i < roman.length;) {
    const match = SPELLINGS[script].find(([spelling]) => roman.startsWith(spelling, i));
    tokens.push(match ? match[1] : { kind: 'other', id: roman[i], letter: roman[i], sign: '' });
    i += match ? match[0].length : 1;
  }
  return tokens;
}

/** Hindi leaves a final a silent, so one that is typed means aa: "mera" is मेरा. A final i is usually long: "nadi" is नदी. */
function settleEnding(tokens: Token[], script: Script): Token[] {
  const last = tokens.at(-1);
  if (script !== 'hi' || tokens.at(-2)?.kind !== 'consonant' || (last?.id !== 'a' && last?.id !== 'i')) return tokens;
  return [...tokens.slice(0, -1), byId(script, last.id === 'a' ? 'aa' : 'ee')];
}

/** Consonants that do join n or t at the end of a word: "rasta" is रास्ता. Others keep a silent a: "bolna" is बोलना. */
const JOINS_ENDING = ['s', 'sh', 'Sh', 'n', 'N', 'f', 'ksh', 'jn'];
/** Endings that are usually nouns, not verbs: भक्ति, अग्नि. */
const NOUN_ENDINGS = ['k t ee', 'g n ee', 'p t aa', 'p t ee'];

function restoreSilentA(tokens: Token[], script: Script): Token[] {
  if (script !== 'hi') return tokens;
  return tokens.flatMap((token, i) => {
    const next = tokens[i + 1];
    if (token.kind !== 'consonant' || next?.kind !== 'consonant') return [token];
    const verbEnding = i === tokens.length - 3 && tokens[i - 1]?.kind === 'vowel' &&
      ['n', 't'].includes(next.id) && ['aa', 'e', 'ee'].includes(tokens[i + 2].id) && token.id !== next.id && !JOINS_ENDING.includes(token.id) &&
      !NOUN_ENDINGS.includes(`${token.id} ${next.id} ${tokens[i + 2].id}`);
    // The dotted letters never join the next one: लड़का, not लड़्का.
    return verbEnding || token.id === 'R' || token.id === 'Rh' ? [token, byId(script, 'a')] : [token];
  });
}

const settle = (roman: string, script: Script): Token[] => restoreSilentA(settleEnding(tokenize(roman, script), script), script);

function compose(tokens: Token[], script: Script): string {
  const { virama, anusvara, dotBefore } = TABLES[script];
  let out = '';
  tokens.forEach((token, i) => {
    const before = tokens[i - 1];
    const next = tokens[i + 1];
    const joins = before?.kind === 'consonant';
    if (token.kind === 'vowel') {
      out += joins ? token.sign : token.letter;
    } else if (token.kind === 'consonant') {
      const dotted = before?.kind === 'vowel' &&
        ((next?.kind === 'consonant' && dotBefore[token.id]?.includes(next.id)) || (!next && token.id === 'm' && script === 'te'));
      const beforeWasDot = joins && tokens[i - 2]?.kind === 'vowel' && dotBefore[before.id]?.includes(token.id);
      if (joins && !beforeWasDot) out += virama;
      out += dotted ? anusvara : token.letter;
      if (!next && !dotted && script === 'te') out += virama;
    } else {
      out += token.letter;
    }
  });
  return out;
}

/** The most likely word for what was typed. */
export function transliterate(roman: string, script: Script): string {
  return TABLES[script].words[roman] || compose(settle(roman, script), script);
}

/** Other words the same typing could mean, nearest first, ending with the English letters themselves. */
export function alternatives(roman: string, script: Script): string[] {
  const chosen = transliterate(roman, script);
  const typed = tokenize(roman, script);
  const settled = settle(roman, script);
  const found = new Set([settled, settleEnding(typed, script), typed].map((tokens) => compose(tokens, script)));
  const splice = (at: number, remove: number, id: string): Token[] => [...settled.slice(0, at), byId(script, id), ...settled.slice(at + remove)];
  for (let i = settled.length - 1; i >= 0; i--) {
    for (const [a, b] of TABLES[script].swaps) {
      const other = settled[i].id === a ? b : settled[i].id === b ? a : null;
      if (other) found.add(compose(splice(i, 1, other), script));
    }
    if (script === 'hi' && i > 0 && settled[i].kind === 'consonant' && settled[i - 1].kind === 'consonant') {
      found.add(compose(splice(i, 0, 'a'), script));
    }
  }
  found.delete(chosen);
  return [...[...found].slice(0, 6), roman];
}

/** Rows for the on-screen keys. `hint` is what to type for the same letter. */
export function keyRows(script: Script): { label: string; keys: { text: string; face: string; hint: string }[] }[] {
  const { vowels, consonants, marks, virama, rare } = TABLES[script];
  const first = (spellings: string): string => spellings.split(' ')[0];
  const sample = consonants[0][1];
  return [
    { label: 'Vowels', keys: vowels.map(([s, letter]) => ({ text: letter, face: letter, hint: first(s) })) },
    { label: 'Vowel signs', keys: [
      ...vowels.filter(([, , sign]) => sign).map(([s, , sign]) => ({ text: sign, face: sample + sign, hint: `k${first(s)}` })),
      ...marks.map(([s, mark]) => ({ text: mark, face: sample + mark, hint: `ka${s}` })),
      { text: virama, face: sample + virama, hint: '' },
    ] },
    { label: 'Consonants', keys: consonants.map(([s, letter]) => ({ text: letter, face: letter, hint: first(s) })) },
    { label: 'Others', keys: rare.map((letter) => ({ text: letter, face: /\p{M}/u.test(letter) ? sample + letter : letter, hint: '' })) },
  ];
}

/** True for a vowel sign, which replaces the virama of the consonant it is added to. */
export function isVowelSign(text: string, script: Script): boolean {
  return TABLES[script].vowels.some(([, , sign]) => sign !== '' && sign === text);
}

const IndicInput = { transliterate, alternatives, keyRows, isVowelSign, virama: (script: Script): string => TABLES[script].virama };
if (typeof window !== 'undefined') (window as unknown as { IndicInput: typeof IndicInput }).IndicInput = IndicInput;
