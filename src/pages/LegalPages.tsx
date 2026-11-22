import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, FileText } from 'lucide-react';

export function PrivacyPolicyPage() {
    return (
        <div className="min-h-screen bg-[#F8FAFC] text-slate-800 px-4 py-10">
            <div className="max-w-2xl mx-auto bg-white rounded-3xl border border-slate-200 p-6 sm:p-10 shadow-sm">
                <Link
                    to="/"
                    className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-600 hover:text-indigo-700 mb-6"
                >
                    <ArrowLeft className="w-4 h-4" /> Kembali ke MathRush
                </Link>

                <div className="flex items-center gap-3 mb-4">
                    <ShieldCheck className="w-7 h-7 text-indigo-600" />
                    <h1 className="text-2xl font-extrabold text-slate-900">Kebijakan Privasi MathRush</h1>
                </div>
                <p className="text-xs text-slate-500 mb-6">Terakhir diperbarui: November 2026 · mathrush.nekos.my.id</p>

                <div className="space-y-4 text-sm leading-relaxed text-slate-600">
                    <p>
                        MathRush adalah aplikasi latihan hitung cepat gratis untuk semua kalangan usia. Kami menghargai privasi Anda dan hanya mengumpulkan data minimal yang diperlukan agar fitur sinkronisasi lintas perangkat dan papan peringkat berjalan dengan baik.
                    </p>
                    <h2 className="text-base font-bold text-slate-900 pt-2">1. Data yang Kami Kumpulkan</h2>
                    <ul className="list-disc pl-5 space-y-1">
                        <li><strong>Mode Tamu (Offline):</strong> Seluruh data skor, statistik, dan riwayat 30 permainan terakhir disimpan 100% secara lokal di perangkat Anda (IndexedDB) dan tidak dikirim ke server.</li>
                        <li><strong>Login Google (Opsional):</strong> Jika Anda memilih masuk menggunakan akun Google, kami menyimpan ID akun, Nama Tampilan, Foto Profil Google, Bio yang Anda tulis, statistik permainan, progres Misi (Quest XP), serta Rekor Skor Murni untuk Top 10 Leaderboard.</li>
                    </ul>
                    <h2 className="text-base font-bold text-slate-900 pt-2">2. Penggunaan Data</h2>
                    <p>
                        Data hanya digunakan untuk menyinkronkan progres antar perangkat (Web dan Android) serta menampilkan nama, level, dan skor pada Papan Peringkat Global. Kami tidak pernah menjual data pengguna dan aplikasi ini bebas iklan pelacak pihak ketiga.
                    </p>
                    <h2 className="text-base font-bold text-slate-900 pt-2">3. Penghapusan Akun & Data</h2>
                    <p>
                        Anda dapat menghapus seluruh data lokal maupun menghapus akun beserta seluruh rekaman data Anda di server secara permanen kapan saja melalui menu <strong>Profil → Pengaturan → Hapus Akun & Data Cloud</strong> di dalam aplikasi.
                    </p>
                </div>
            </div>
        </div>
    );
}

export function TermsOfServicePage() {
    return (
        <div className="min-h-screen bg-[#F8FAFC] text-slate-800 px-4 py-10">
            <div className="max-w-2xl mx-auto bg-white rounded-3xl border border-slate-200 p-6 sm:p-10 shadow-sm">
                <Link
                    to="/"
                    className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-600 hover:text-indigo-700 mb-6"
                >
                    <ArrowLeft className="w-4 h-4" /> Kembali ke MathRush
                </Link>

                <div className="flex items-center gap-3 mb-4">
                    <FileText className="w-7 h-7 text-indigo-600" />
                    <h1 className="text-2xl font-extrabold text-slate-900">Syarat & Ketentuan MathRush</h1>
                </div>
                <p className="text-xs text-slate-500 mb-6">Terakhir diperbarui: November 2026 · mathrush.nekos.my.id</p>

                <div className="space-y-4 text-sm leading-relaxed text-slate-600">
                    <h2 className="text-base font-bold text-slate-900">1. Permainan yang Adil (Fair Play)</h2>
                    <p>
                        Seluruh skor pada Mode Ranked diverifikasi secara otomatis oleh server. Penggunaan skrip otomatis (bot), manipulasi waktu perangkat, atau rekayasa permintaan jaringan untuk memalsukan skor dilarang dan akan ditolak secara otomatis oleh sistem anti-cheat.
                    </p>
                    <h2 className="text-base font-bold text-slate-900 pt-2">2. Etika Nama Pengguna & Bio</h2>
                    <p>
                        Karena MathRush digunakan oleh berbagai kalangan usia termasuk pelajar, pengguna dilarang menggunakan kata-kata kasar, mengandung SARA, atau tidak pantas pada Nama Pengguna dan Bio profil.
                    </p>
                    <h2 className="text-base font-bold text-slate-900 pt-2">3. Layanan Gratis</h2>
                    <p>
                        MathRush disediakan secara gratis sebagaimana adanya. Pengelola berhak memperbarui fitur, menyesuaikan sistem misi, atau menghapus skor yang terbukti melanggar aturan permainan yang adil.
                    </p>
                </div>
            </div>
        </div>
    );
}