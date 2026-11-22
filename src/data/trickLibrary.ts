import type { ConcreteOperation, Difficulty, MathQuestion } from '../engine/mathrushEngine';

export type TrickCategory = 'dasar' | 'menengah' | 'lanjutan' | 'insane';

export interface MathTrick {
  id: string;
  category: TrickCategory;
  title: string;
  tagline: string;
  speedGain: string;
  relatedOps: ConcreteOperation[];
  steps: string[];
  example: {
    problem: string;
    breakdown: string;
    answer: string;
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
  { label: string; sub: string; lightBadge: string; darkBadge: string }
> = {
  dasar: {
    label: 'Dasar',
    sub: 'SD & Pemula',
    lightBadge: 'bg-emerald-100 text-emerald-700',
    darkBadge: 'bg-emerald-500/20 text-emerald-300',
  },
  menengah: {
    label: 'Menengah',
    sub: 'SMP & Refleks',
    lightBadge: 'bg-blue-100 text-blue-700',
    darkBadge: 'bg-blue-500/20 text-blue-300',
  },
  lanjutan: {
    label: 'Lanjutan',
    sub: 'SMA & Umum',
    lightBadge: 'bg-violet-100 text-violet-700',
    darkBadge: 'bg-violet-500/20 text-violet-300',
  },
  insane: {
    label: 'Insane',
    sub: 'Mode 20x',
    lightBadge: 'bg-rose-100 text-rose-700',
    darkBadge: 'bg-rose-500/20 text-rose-300',
  },
};

export const MATH_TRICKS: MathTrick[] = [
  // ==================== DASAR ====================
  {
    id: 'add_left_to_right',
    category: 'dasar',
    title: 'Tambah Kiri ke Kanan',
    tagline: 'Jangan hitung dari belakang — jumlahkan puluhannya dulu!',
    speedGain: '2x lebih cepat',
    relatedOps: ['add'],
    steps: [
      'Pecah angka kedua menjadi puluhan + satuan (misal 37 → 30 + 7).',
      'Tambahkan puluhannya dulu ke angka pertama.',
      'Baru tambahkan sisanya (satuan) di akhir.',
    ],
    example: {
      problem: '48 + 37',
      breakdown: '(48 + 30) + 7 = 78 + 7',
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
    title: 'Pengurangan Jembatan Bulat',
    tagline: 'Bulatkan pengurang ke puluhan terdekat agar tak perlu pinjam-meminjam.',
    speedGain: 'Anti salah hitung',
    relatedOps: ['sub'],
    steps: [
      'Lihat angka pengurang (misal 29 dekat dengan 30, selisih 1).',
      'Kurangkan dengan angka bulatnya dulu (30).',
      'Tambahkan kembali selisih pembulatannya (+1).',
    ],
    example: {
      problem: '74 − 29',
      breakdown: '(74 − 30) + 1 = 44 + 1',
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
    title: 'Perkalian 5 Sekejap',
    tagline: 'Mengalikan 5 sama dengan membagi 2 lalu menempelkan 0.',
    speedGain: '< 1 detik',
    relatedOps: ['mul'],
    steps: [
      'Bagi angka genap dengan 2.',
      'Kalikan hasilnya dengan 10 (tambahkan angka 0 di belakang).',
      'Jika ganjil, ambil hasil bagi 2 (tanpa koma) lalu tempel angka 5 di belakang.',
    ],
    example: {
      problem: '48 × 5',
      breakdown: '(48 ÷ 2) × 10 = 24 × 10',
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
    title: 'Perkalian 9 Pakai 10 − 1',
    tagline: 'Ubah × 9 menjadi × 10 lalu kurangi angka aslinya.',
    speedGain: '2x lebih cepat',
    relatedOps: ['mul'],
    steps: [
      'Kalikan angka dengan 10 (cukup tambah 0 di belakang).',
      'Kurangi hasilnya dengan angka awal tersebut.',
    ],
    example: {
      problem: '24 × 9',
      breakdown: '(24 × 10) − 24 = 240 − 24',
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
    title: 'Perkalian 11 Dua Digit',
    tagline: 'Pisahkan kedua angkanya, lalu selipkan hasil jumlahnya di tengah!',
    speedGain: '3x lebih cepat',
    relatedOps: ['mul'],
    steps: [
      'Tulis digit depan dan digit belakang dengan jarak kosong di tengah.',
      'Jumlahkan kedua digit tersebut dan taruh di tengah.',
      'Jika jumlahnya ≥ 10, simpan 1 ke digit depan.',
    ],
    example: {
      problem: '43 × 11',
      breakdown: '4 [4+3] 3 → 4 [7] 3',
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
    title: 'Perkalian Belasan (11–19)',
    tagline: 'Trik sakti untuk 12×13 sampai 19×19 tanpa coret-coretan.',
    speedGain: '3x lebih cepat',
    relatedOps: ['mul'],
    steps: [
      'Tambahkan angka pertama dengan satuan angka kedua, lalu kalikan 10.',
      'Kalikan kedua angka satuannya.',
      'Jumlahkan hasil langkah 1 dan langkah 2.',
    ],
    example: {
      problem: '14 × 13',
      breakdown: '(14 + 3) × 10 + (4 × 3) = 170 + 12',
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
    title: 'Pembagian 5 Kilat',
    tagline: 'Membagi 5 sama dengan mengalikan 2 lalu menggeser koma (÷ 10).',
    speedGain: '2,5x lebih cepat',
    relatedOps: ['div'],
    steps: [
      'Kalikan angka yang dibagi dengan 2.',
      'Hapus angka 0 di belakang (dibagi 10).',
    ],
    example: {
      problem: '235 ÷ 5 (atau 240 ÷ 5)',
      breakdown: '240 × 2 = 480 → hapus 0',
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
    title: 'Kuadrat Berakhiran 5',
    tagline: 'Hitung 25², 65², hingga 95² hanya dalam 1 detik!',
    speedGain: '5x lebih cepat',
    relatedOps: ['pow', 'mul'],
    steps: [
      'Ambil angka di depan 5 (misal pada 65, ambil angka 6).',
      'Kalikan angka itu dengan kakak terdekatnya: 6 × 7 = 42.',
      'Tempelkan angka 25 tepat di belakangnya → 4225.',
    ],
    example: {
      problem: '65²',
      breakdown: '(6 × 7) ditempel 25 → 42 | 25',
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
    title: 'Perkalian Simetris (a−b)(a+b)',
    tagline: 'Jika dua angka berjarak sama dari angka tengah, pakai kuadrat tengah − jarak².',
    speedGain: '4x lebih cepat',
    relatedOps: ['mul'],
    steps: [
      'Cari angka tepat di tengah keduanya (misal 24 & 26 → tengahnya 25, jaraknya 1).',
      'Kuadratkan angka tengah (25² = 625).',
      'Kurangi dengan kuadrat jaraknya (625 − 1² = 624).',
    ],
    example: {
      problem: '24 × 26',
      breakdown: '25² − 1² = 625 − 1',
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
    title: 'Persentase Blok 10% & Pecahan',
    tagline: 'Pecah persen rumit menjadi gabungan 10%, 5%, atau pecahan 1/4 & 3/4.',
    speedGain: '3x lebih cepat',
    relatedOps: ['pct'],
    steps: [
      '10% = cukup buang satu nol (÷ 10). 5% = setengah dari 10%.',
      '25% = bagi 4 · 50% = bagi 2 · 75% = bagi 4 lalu kali 3.',
      'Untuk 15%, cukup hitung 10% + setengahnya (5%).',
    ],
    example: {
      problem: '15% × 240',
      breakdown: '10% (24) + 5% (12)',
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
    title: 'Akar Kuadrat 3–4 Digit Kilat',
    tagline: 'Tebak puluhan dari 2 digit depan & satuan dari digit terakhir.',
    speedGain: '4x lebih cepat',
    relatedOps: ['sqrt'],
    steps: [
      'Pisahkan 2 digit terakhir (misal √1225 → 12 | 25).',
      'Cari kuadrat terbesar ≤ bagian depan (3² = 9 ≤ 12 → puluhan = 3).',
      'Lihat digit akhir: 5 pasti 5; 1→1/9; 4→2/8; 6→4/6; 9→3/7. Bandingkan 3×4=12.',
    ],
    example: {
      problem: '√1024',
      breakdown: '10 → 3² (puluhan 3). Ujung 4 → 2/8. Karena 10 < 3×4 (12), pilih kecil (2).',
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
    title: 'Pembagian 25 (Hasil 2 Desimal)',
    tagline: 'Ubah ÷ 25 menjadi × 4 lalu geser koma 2 langkah ke kiri!',
    speedGain: '5x lebih cepat',
    relatedOps: ['div_dec', 'div'],
    steps: [
      'Kalikan pembilang dengan 4 (kalikan 2, lalu kalikan 2 lagi).',
      'Letakkan tanda koma 2 digit dari belakang (dibagi 100).',
    ],
    example: {
      problem: '37 ÷ 25',
      breakdown: '37 × 4 = 148 → geser 2 koma',
      answer: '1,48',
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
    title: 'Hafalan Pola Desimal ÷3, ÷6, ÷8, ÷9',
    tagline: 'Kunci skor tertinggi Mode Insane: hafal ekor koma sisa pembagian!',
    speedGain: 'Wajib Insane',
    relatedOps: ['div_dec'],
    steps: [
      'Pembagi 3: sisa 1 = ,33 · sisa 2 = ,67.',
      'Pembagi 8: sisa 1=,13 · 3=,38 · 5=,63 · 7=,88 (kelipatan 0,125 dibulatkan).',
      'Pembagi 9: sisa n = ,nn (contoh sisa 4 = ,44 · sisa 7 = ,78 karena 7/9 = 0,777...).',
    ],
    example: {
      problem: '25 ÷ 3',
      breakdown: '25 ÷ 3 = 8 sisa 1 → 8 + 0,33',
      answer: '8,33',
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
    title: 'Modulo Buang Kelipatan 10×',
    tagline: 'Buang dulu kelipatan 10× atau 5× pembagi agar angkanya langsung mengecil.',
    speedGain: '3x lebih cepat',
    relatedOps: ['mod'],
    steps: [
      'Kurangi angka besar dengan 10× pembagi (atau 5× pembagi) dulu.',
      'Dari sisa angka yang sudah kecil, cari kelipatan terdekat di bawahnya.',
      'Selisihnya adalah jawaban Modulo.',
    ],
    example: {
      problem: '154 mod 13',
      breakdown: '154 − 130 (10×13) = 24 → 24 − 13 = 11',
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
