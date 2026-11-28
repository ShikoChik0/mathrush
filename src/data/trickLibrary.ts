import type { ConcreteOperation, Difficulty, MathQuestion } from '../engine/mathrushEngine';

export type TrickCategory = 'dasar' | 'menengah' | 'lanjutan' | 'insane';

export interface LocalizedText {
  id: string;
  en: string;
}

export interface MathTrick {
  id: string;
  category: TrickCategory;
  title: LocalizedText;
  tagline: LocalizedText;
  speedGain: LocalizedText;
  relatedOps: ConcreteOperation[];
  steps: LocalizedText[];
  example: {
    problem: string;
    breakdown: LocalizedText;
    answer: string | LocalizedText;
  };
  generateQuestion: () => MathQuestion;
}

const rInt = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;
const pick = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

function makeQ(
  display: string,
  operation: ConcreteOperation,
  a: number,
  b: number,
  numericAnswer: number,
  difficulty: Difficulty,
  isDecimal = false
): MathQuestion {
  return {
    id: Math.random().toString(36).slice(2, 10),
    display,
    operation,
    a,
    b,
    difficulty,
    numericAnswer,
    expectedInput: isDecimal
      ? numericAnswer.toFixed(2).replace('.', ',')
      : numericAnswer.toString().replace('.', ','),
    isDecimal,
    createdAt: performance.now(),
  };
}

export const TRICK_CATEGORY_META: Record<
  TrickCategory,
  {
    label: LocalizedText;
    sub: LocalizedText;
    lightBadge: string;
    darkBadge: string;
  }
> = {
  dasar: {
    label: { id: 'Dasar', en: 'Basics' },
    sub: { id: 'SD & Pemula', en: 'Foundations' },
    lightBadge: 'bg-emerald-100 text-emerald-700',
    darkBadge: 'bg-emerald-500/20 text-emerald-300',
  },
  menengah: {
    label: { id: 'Menengah', en: 'Intermediate' },
    sub: { id: 'SMP & Refleks', en: 'Speed Reflex' },
    lightBadge: 'bg-blue-100 text-blue-700',
    darkBadge: 'bg-blue-500/20 text-blue-300',
  },
  lanjutan: {
    label: { id: 'Lanjutan', en: 'Advanced' },
    sub: { id: 'SMA & Umum', en: 'Pro Patterns' },
    lightBadge: 'bg-violet-100 text-violet-700',
    darkBadge: 'bg-violet-500/20 text-violet-300',
  },
  insane: {
    label: { id: 'Insane', en: 'Insane' },
    sub: { id: 'Mode 20x', en: '20x Mode' },
    lightBadge: 'bg-rose-100 text-rose-700',
    darkBadge: 'bg-rose-500/20 text-rose-300',
  },
};

export const MATH_TRICKS: MathTrick[] = [
  // ==================== DASAR ====================
  {
    id: 'add_left_to_right',
    category: 'dasar',
    title: { id: 'Tambah Kiri ke Kanan', en: 'Left-to-Right Addition' },
    tagline: {
      id: 'Jangan hitung dari belakang — jumlahkan puluhannya dulu!',
      en: 'Stop adding from the right — add the tens place first!',
    },
    speedGain: { id: '2x lebih cepat', en: '2x faster' },
    relatedOps: ['add'],
    steps: [
      {
        id: 'Pecah angka kedua menjadi puluhan + satuan (misal 37 → 30 + 7).',
        en: 'Split the second number into tens + ones (e.g., 37 → 30 + 7).',
      },
      {
        id: 'Tambahkan puluhannya dulu ke angka pertama.',
        en: 'Add the tens digit to the first number first.',
      },
      {
        id: 'Baru tambahkan sisanya (satuan) di akhir.',
        en: 'Then add the remaining ones digit at the end.',
      },
    ],
    example: {
      problem: '48 + 37',
      breakdown: {
        id: '(48 + 30) + 7 = 78 + 7',
        en: '(48 + 30) + 7 = 78 + 7',
      },
      answer: '85',
    },
    generateQuestion: () => {
      const a = rInt(24, 89);
      const b = rInt(15, 79);
      return makeQ(`${a} + ${b}`, 'add', a, b, a + b, 'easy');
    },
  },
  {
    id: 'sub_round_bridge',
    category: 'dasar',
    title: { id: 'Pengurangan Jembatan Bulat', en: 'Round-Bridge Subtraction' },
    tagline: {
      id: 'Bulatkan pengurang ke puluhan terdekat agar tak perlu pinjam-meminjam.',
      en: 'Round the subtracted number to the nearest ten to avoid borrowing.',
    },
    speedGain: { id: 'Anti salah hitung', en: 'Zero-error speed' },
    relatedOps: ['sub'],
    steps: [
      {
        id: 'Lihat angka pengurang (misal 29 dekat dengan 30, selisih 1).',
        en: 'Look at the subtrahend (e.g., 29 is just 1 away from 30).',
      },
      {
        id: 'Kurangkan dengan angka bulatnya dulu (30).',
        en: 'Subtract the clean round ten first (30).',
      },
      {
        id: 'Tambahkan kembali selisih pembulatannya (+1).',
        en: 'Add back the rounding difference (+1).',
      },
    ],
    example: {
      problem: '74 − 29',
      breakdown: {
        id: '(74 − 30) + 1 = 44 + 1',
        en: '(74 − 30) + 1 = 44 + 1',
      },
      answer: '45',
    },
    generateQuestion: () => {
      const b = pick([18, 19, 28, 29, 38, 39, 48, 49, 58, 59]);
      const a = rInt(b + 14, 135);
      return makeQ(`${a} - ${b}`, 'sub', a, b, a - b, 'easy');
    },
  },
  {
    id: 'mul_by_5',
    category: 'dasar',
    title: { id: 'Perkalian 5 Sekejap', en: 'Instant ×5 Trick' },
    tagline: {
      id: 'Mengalikan 5 sama dengan membagi 2 lalu menempelkan 0.',
      en: 'Multiplying by 5 is simply halving by 2 and multiplying by 10.',
    },
    speedGain: { id: '< 1 detik', en: '< 1 sec' },
    relatedOps: ['mul'],
    steps: [
      {
        id: 'Bagi angka genap dengan 2.',
        en: 'Divide even numbers cleanly by 2.',
      },
      {
        id: 'Kalikan hasilnya dengan 10 (tambahkan angka 0 di belakang).',
        en: 'Multiply the result by 10 (append a 0 at the end).',
      },
      {
        id: 'Jika ganjil, ambil hasil bagi 2 (tanpa koma) lalu tempel angka 5 di belakang.',
        en: 'For odd numbers, take the whole-number half and append 5 instead of 0.',
      },
    ],
    example: {
      problem: '48 × 5',
      breakdown: {
        id: '(48 ÷ 2) × 10 = 24 × 10',
        en: '(48 ÷ 2) × 10 = 24 × 10',
      },
      answer: '240',
    },
    generateQuestion: () => {
      const a = rInt(12, 88);
      return makeQ(`${a} × 5`, 'mul', a, 5, a * 5, 'easy');
    },
  },
  {
    id: 'mul_by_9',
    category: 'dasar',
    title: { id: 'Perkalian 9 Pakai 10 − 1', en: 'Multiply by 9 via ×10 − n' },
    tagline: {
      id: 'Ubah × 9 menjadi × 10 lalu kurangi angka aslinya.',
      en: 'Turn × 9 into × 10 and subtract the original number once.',
    },
    speedGain: { id: '2x lebih cepat', en: '2x faster' },
    relatedOps: ['mul'],
    steps: [
      {
        id: 'Kalikan angka dengan 10 (cukup tambah 0 di belakang).',
        en: 'Multiply the number by 10 (just tack on a zero).',
      },
      {
        id: 'Kurangi hasilnya dengan angka awal tersebut.',
        en: 'Subtract the original number from that result.',
      },
    ],
    example: {
      problem: '24 × 9',
      breakdown: {
        id: '(24 × 10) − 24 = 240 − 24',
        en: '(24 × 10) − 24 = 240 − 24',
      },
      answer: '216',
    },
    generateQuestion: () => {
      const a = rInt(11, 45);
      return makeQ(`${a} × 9`, 'mul', a, 9, a * 9, 'easy');
    },
  },

  // ==================== MENENGAH ====================
  {
    id: 'mul_by_11',
    category: 'menengah',
    title: { id: 'Perkalian 11 Dua Digit', en: '2-Digit ×11 Trick' },
    tagline: {
      id: 'Pisahkan kedua angkanya, lalu selipkan hasil jumlahnya di tengah!',
      en: 'Split the two digits apart and drop their sum right in the middle!',
    },
    speedGain: { id: '3x lebih cepat', en: '3x faster' },
    relatedOps: ['mul'],
    steps: [
      {
        id: 'Tulis digit depan dan digit belakang dengan jarak kosong di tengah.',
        en: 'Keep the front digit on the left and the back digit on the right.',
      },
      {
        id: 'Jumlahkan kedua digit tersebut dan taruh di tengah.',
        en: 'Add the two digits together and place the sum in the middle.',
      },
      {
        id: 'Jika jumlahnya ≥ 10, simpan 1 ke digit depan.',
        en: 'If their sum is ≥ 10, carry the 1 to the left digit.',
      },
    ],
    example: {
      problem: '43 × 11',
      breakdown: {
        id: '4 [4+3] 3 → 4 [7] 3',
        en: '4 [4+3] 3 → 4 [7] 3',
      },
      answer: '473',
    },
    generateQuestion: () => {
      const a = rInt(12, 89);
      return makeQ(`${a} × 11`, 'mul', a, 11, a * 11, 'medium');
    },
  },
  {
    id: 'mul_teens',
    category: 'menengah',
    title: { id: 'Perkalian Belasan (11–19)', en: 'Teens Multiplication (11–19)' },
    tagline: {
      id: 'Trik sakti untuk 12×13 sampai 19×19 tanpa coret-coretan.',
      en: 'Instant mental shortcut for 12×13 through 19×19 without scratchpad.',
    },
    speedGain: { id: '3x lebih cepat', en: '3x faster' },
    relatedOps: ['mul'],
    steps: [
      {
        id: 'Tambahkan angka pertama dengan satuan angka kedua, lalu kalikan 10.',
        en: 'Add the entire first number to the ones digit of the second, then × 10.',
      },
      {
        id: 'Kalikan kedua angka satuannya.',
        en: 'Multiply both ones digits together.',
      },
      {
        id: 'Jumlahkan hasil langkah 1 dan langkah 2.',
        en: 'Sum step 1 and step 2 together.',
      },
    ],
    example: {
      problem: '14 × 13',
      breakdown: {
        id: '(14 + 3) × 10 + (4 × 3) = 170 + 12',
        en: '(14 + 3) × 10 + (4 × 3) = 170 + 12',
      },
      answer: '182',
    },
    generateQuestion: () => {
      const a = rInt(12, 19);
      const b = rInt(12, 19);
      return makeQ(`${a} × ${b}`, 'mul', a, b, a * b, 'medium');
    },
  },
  {
    id: 'div_by_5',
    category: 'menengah',
    title: { id: 'Pembagian 5 Kilat', en: 'Instant ÷5 Trick' },
    tagline: {
      id: 'Membagi 5 sama dengan mengalikan 2 lalu menggeser koma (÷ 10).',
      en: 'Dividing by 5 is identical to doubling (×2) and dividing by 10.',
    },
    speedGain: { id: '2,5x lebih cepat', en: '2.5x faster' },
    relatedOps: ['div'],
    steps: [
      {
        id: 'Kalikan angka yang dibagi dengan 2.',
        en: 'Double the dividend (× 2).',
      },
      {
        id: 'Hapus angka 0 di belakang (dibagi 10).',
        en: 'Drop the trailing zero (shift decimal 1 step left).',
      },
    ],
    example: {
      problem: '240 ÷ 5',
      breakdown: {
        id: '240 × 2 = 480 → hapus 0',
        en: '240 × 2 = 480 → drop 0',
      },
      answer: '48',
    },
    generateQuestion: () => {
      const ans = rInt(12, 68);
      const a = ans * 5;
      return makeQ(`${a} ÷ 5`, 'div', a, 5, ans, 'medium');
    },
  },
  {
    id: 'square_ends_5',
    category: 'menengah',
    title: { id: 'Kuadrat Berakhiran 5', en: 'Squaring Numbers Ending in 5' },
    tagline: {
      id: 'Hitung 25², 65², hingga 95² hanya dalam 1 detik!',
      en: 'Compute 25², 65², up to 95² in under one second!',
    },
    speedGain: { id: '5x lebih cepat', en: '5x faster' },
    relatedOps: ['pow', 'mul'],
    steps: [
      {
        id: 'Ambil angka di depan 5 (misal pada 65, ambil angka 6).',
        en: 'Take the leading digit before 5 (e.g., for 65, take 6).',
      },
      {
        id: 'Kalikan angka itu dengan kakak terdekatnya: 6 × 7 = 42.',
        en: 'Multiply it by the next integer up: 6 × 7 = 42.',
      },
      {
        id: 'Tempelkan angka 25 tepat di belakangnya → 4225.',
        en: 'Append 25 directly to the end → 4225.',
      },
    ],
    example: {
      problem: '65²',
      breakdown: {
        id: '(6 × 7) ditempel 25 → 42 | 25',
        en: '(6 × 7) followed by 25 → 42 | 25',
      },
      answer: '4225',
    },
    generateQuestion: () => {
      const tens = rInt(1, 9);
      const a = tens * 10 + 5;
      return makeQ(`${a}²`, 'pow', a, 2, a * a, 'medium');
    },
  },

  // ==================== LANJUTAN ====================
  {
    id: 'diff_of_squares',
    category: 'lanjutan',
    title: { id: 'Perkalian Simetris (a−b)(a+b)', en: 'Symmetric Multiplication (a−b)(a+b)' },
    tagline: {
      id: 'Jika dua angka berjarak sama dari angka tengah, pakai kuadrat tengah − jarak².',
      en: 'When two factors sit evenly around a clean midpoint, compute midpoint² − gap².',
    },
    speedGain: { id: '4x lebih cepat', en: '4x faster' },
    relatedOps: ['mul'],
    steps: [
      {
        id: 'Cari angka tepat di tengah keduanya (misal 24 & 26 → tengahnya 25, jaraknya 1).',
        en: 'Find the midpoint (e.g., 24 & 26 → midpoint is 25, gap is 1).',
      },
      {
        id: 'Kuadratkan angka tengah (25² = 625).',
        en: 'Square the midpoint (25² = 625).',
      },
      {
        id: 'Kurangi dengan kuadrat jaraknya (625 − 1² = 624).',
        en: 'Subtract the square of the gap (625 − 1² = 624).',
      },
    ],
    example: {
      problem: '24 × 26',
      breakdown: {
        id: '25² − 1² = 625 − 1',
        en: '25² − 1² = 625 − 1',
      },
      answer: '624',
    },
    generateQuestion: () => {
      const mid = pick([15, 20, 25, 30, 35, 40, 50]);
      const d = pick([1, 2, 3]);
      const a = mid - d;
      const b = mid + d;
      return makeQ(`${a} × ${b}`, 'mul', a, b, a * b, 'hard');
    },
  },
  {
    id: 'pct_blocks',
    category: 'lanjutan',
    title: { id: 'Persentase Blok 10% & Pecahan', en: '10% Blocks & Fraction Percentages' },
    tagline: {
      id: 'Pecah persen rumit menjadi gabungan 10%, 5%, atau pecahan 1/4 & 3/4.',
      en: 'Break tricky percentages into easy 10%, 5%, 1/4, or 3/4 building blocks.',
    },
    speedGain: { id: '3x lebih cepat', en: '3x faster' },
    relatedOps: ['pct'],
    steps: [
      {
        id: '10% = cukup buang satu nol (÷ 10). 5% = setengah dari 10%.',
        en: '10% = divide by 10. 5% = half of 10%.',
      },
      {
        id: '25% = bagi 4 · 50% = bagi 2 · 75% = bagi 4 lalu kali 3.',
        en: '25% = divide by 4 · 50% = halve · 75% = divide by 4 then × 3.',
      },
      {
        id: 'Untuk 15%, cukup hitung 10% + setengahnya (5%).',
        en: 'For 15%, simply combine 10% + half of it (5%).',
      },
    ],
    example: {
      problem: '15% × 240',
      breakdown: {
        id: '10% (24) + 5% (12)',
        en: '10% (24) + 5% (12)',
      },
      answer: '36',
    },
    generateQuestion: () => {
      const p = pick([15, 25, 30, 75]);
      const b = p === 25 || p === 75 ? rInt(4, 24) * 4 : rInt(4, 30) * 20;
      const ans = Math.round(((p * b) / 100 + 1e-9) * 100) / 100;
      return makeQ(`${p}% × ${b}`, 'pct', p, b, ans, 'hard');
    },
  },
  {
    id: 'sqrt_4digit',
    category: 'lanjutan',
    title: { id: 'Akar Kuadrat 3–4 Digit Kilat', en: 'Fast 3–4 Digit Square Roots' },
    tagline: {
      id: 'Tebak puluhan dari 2 digit depan & satuan dari digit terakhir.',
      en: 'Pinpoint the tens digit from the front pair and the ones digit from the last digit.',
    },
    speedGain: { id: '4x lebih cepat', en: '4x faster' },
    relatedOps: ['sqrt'],
    steps: [
      {
        id: 'Pisahkan 2 digit terakhir (misal √1225 → 12 | 25).',
        en: 'Split off the last two digits (e.g., √1225 → 12 | 25).',
      },
      {
        id: 'Cari kuadrat terbesar ≤ bagian depan (3² = 9 ≤ 12 → puluhan = 3).',
        en: 'Find largest square ≤ front part (3² = 9 ≤ 12 → tens = 3).',
      },
      {
        id: 'Lihat digit akhir: 5 pasti 5; 1→1/9; 4→2/8; 6→4/6; 9→3/7. Bandingkan 3×4=12.',
        en: 'Match last digit: 5→5; 1→1/9; 4→2/8; 6→4/6; 9→3/7. Compare against tens × (tens+1).',
      },
    ],
    example: {
      problem: '√1024',
      breakdown: {
        id: '10 → 3² (puluhan 3). Ujung 4 → 2/8. Karena 10 < 3×4 (12), pilih kecil (2).',
        en: '10 → 3² (tens 3). Ends in 4 → 2/8. Since 10 < 3×4 (12), pick smaller (2).',
      },
      answer: '32',
    },
    generateQuestion: () => {
      const ans = rInt(13, 44);
      const a = ans * ans;
      return makeQ(`√${a}`, 'sqrt', a, 0, ans, 'hard');
    },
  },

  // ==================== INSANE ====================
  {
    id: 'div_by_25_insane',
    category: 'insane',
    title: { id: 'Pembagian 25 (Hasil 2 Desimal)', en: 'Divide by 25 (2-Decimal Exact)' },
    tagline: {
      id: 'Ubah ÷ 25 menjadi × 4 lalu geser koma 2 langkah ke kiri!',
      en: 'Turn ÷ 25 into × 4 and shift the decimal two places left!',
    },
    speedGain: { id: '5x lebih cepat', en: '5x faster' },
    relatedOps: ['div_dec', 'div'],
    steps: [
      {
        id: 'Kalikan pembilang dengan 4 (kalikan 2, lalu kalikan 2 lagi).',
        en: 'Multiply the numerator by 4 (double it twice).',
      },
      {
        id: 'Letakkan tanda koma 2 digit dari belakang (dibagi 100).',
        en: 'Place the decimal point 2 digits from the right (÷ 100).',
      },
    ],
    example: {
      problem: '37 ÷ 25',
      breakdown: {
        id: '37 × 4 = 148 → geser 2 koma',
        en: '37 × 4 = 148 → shift decimal 2 places',
      },
      answer: { id: '1,48', en: '1.48' },
    },
    generateQuestion: () => {
      let a = rInt(26, 240);
      while (a % 5 === 0) a += 1;
      const ans = Math.round((a / 25 + 1e-9) * 100) / 100;
      return makeQ(`${a} ÷ 25`, 'div_dec', a, 25, ans, 'insane', true);
    },
  },
  {
    id: 'div_dec_patterns',
    category: 'insane',
    title: { id: 'Hafalan Pola Desimal ÷3, ÷6, ÷8, ÷9', en: 'Decimal Ending Patterns ÷3, ÷6, ÷8, ÷9' },
    tagline: {
      id: 'Kunci skor tertinggi Mode Insane: hafal ekor koma sisa pembagian!',
      en: 'Key to top Insane scores: memorize exact remainder decimal tails!',
    },
    speedGain: { id: 'Wajib Insane', en: 'Insane Essential' },
    relatedOps: ['div_dec'],
    steps: [
      {
        id: 'Pembagi 3: sisa 1 = ,33 · sisa 2 = ,67.',
        en: 'Divisor 3: rem 1 = .33 · rem 2 = .67.',
      },
      {
        id: 'Pembagi 8: sisa 1=,13 · 3=,38 · 5=,63 · 7=,88 (kelipatan 0,125 dibulatkan).',
        en: 'Divisor 8: rem 1=.13 · 3=.38 · 5=.63 · 7=.88 (0.125 multiples rounded).',
      },
      {
        id: 'Pembagi 9: sisa n = ,nn (contoh sisa 4 = ,44 · sisa 7 = ,78 karena 7/9 = 0,777...).',
        en: 'Divisor 9: rem n = .nn (e.g., rem 4 = .44 · rem 7 = .78 since 7/9 = 0.777...).',
      },
    ],
    example: {
      problem: '25 ÷ 3',
      breakdown: {
        id: '25 ÷ 3 = 8 sisa 1 → 8 + 0,33',
        en: '25 ÷ 3 = 8 rem 1 → 8 + 0.33',
      },
      answer: { id: '8,33', en: '8.33' },
    },
    generateQuestion: () => {
      const b = pick([3, 6, 8, 9]);
      let a = 0;
      let ans = 0;
      do {
        a = rInt(b + 1, b * 12);
        ans = Math.round((a / b + 1e-9) * 100) / 100;
      } while (a % b === 0 || Math.round(ans * 100) % 10 === 0);
      return makeQ(`${a} ÷ ${b}`, 'div_dec', a, b, ans, 'insane', true);
    },
  },
  {
    id: 'mod_fast_multiple',
    category: 'insane',
    title: { id: 'Modulo Buang Kelipatan 10×', en: 'Modulo via Drop-10× Multiples' },
    tagline: {
      id: 'Buang dulu kelipatan 10× atau 5× pembagi agar angkanya langsung mengecil.',
      en: 'Strip 10× or 5× multiples of the divisor first to shrink large numbers fast.',
    },
    speedGain: { id: '3x lebih cepat', en: '3x faster' },
    relatedOps: ['mod'],
    steps: [
      {
        id: 'Kurangi angka besar dengan 10× pembagi (atau 5× pembagi) dulu.',
        en: 'Subtract 10× (or 5×) the divisor from the big number first.',
      },
      {
        id: 'Dari sisa angka yang sudah kecil, cari kelipatan terdekat di bawahnya.',
        en: 'From that smaller remainder, find the nearest lower multiple.',
      },
      {
        id: 'Selisihnya adalah jawaban Modulo.',
        en: 'The leftover difference is your Modulo answer.',
      },
    ],
    example: {
      problem: '154 mod 13',
      breakdown: {
        id: '154 − 130 (10×13) = 24 → 24 − 13 = 11',
        en: '154 − 130 (10×13) = 24 → 24 − 13 = 11',
      },
      answer: '11',
    },
    generateQuestion: () => {
      const b = rInt(7, 17);
      const rem = rInt(1, b - 1);
      const a = b * rInt(6, 14) + rem;
      return makeQ(`${a} mod ${b}`, 'mod', a, b, rem, 'insane');
    },
  },
];
