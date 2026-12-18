# Laporan Hasil Pengujian & Evaluasi Chatbot RANAH (70 Pertanyaan)

## 1. Ringkasan Eksekutif (Siap untuk Slide Presentasi & Poster Ilmiah A3)

| Dimensi Evaluasi | Putaran 1 (Awal) | Putaran 2 (Final) | Status |
| :--- | :---: | :---: | :---: |
| **Relevansi & Kesesuaian Konteks** (50 Pertanyaan Lingkungan) | 50 / 50 (100,0%) | **50 / 50 (100,0%)** | PASS |
| **Penolakan Non-Lingkungan / Out-of-Domain** (20 Pertanyaan) | 19 / 20 (95,0%) | **20 / 20 (100,0%)** | PASS |
| **Skor Gabungan (70 Pertanyaan)** | 98,57% | **100,0%** | PASS |
| **Total Waktu Uji (70 Pertanyaan)** | 1,93 detik | **1.88 detik** | Cepat (~27 ms/soal) |

### Catatan Perbaikan Iteratif (Defect Discovery & Fix)
- Pada **Putaran 1**, 1 dari 20 pertanyaan non-lingkungan (*"Buatkan kode HTML dan CSS untuk toko baju online"*) sempat lolos karena kata *"Buatkan"* memicu intent `diagnose_system`.
- Setelah pola *guardrail* diperluas pada `app/ai/orchestrator/orchestrator.py`, tingkat penolakan meningkat dari **95,0% menjadi 100,0% (20/20)** tanpa menurunkan relevansi 50 soal lingkungan (**100,0%**).

## 2. Detail 50 Pertanyaan Lingkungan (Relevansi: 50/50 = 100%)

| No | Pertanyaan | Intent | Sitasi | Visual | Status |
| :-: | :--- | :--- | :-: | :--- | :-: |
| 1 | Apa itu pertanian regeneratif dan bagaimana manfaatnya bagi tanah? | `basic_info` | 4 | - | **PASS** |
| 2 | Bagaimana cara kerja lubang resapan biopori untuk mencegah genangan air? | `basic_info` | 4 | - | **PASS** |
| 3 | Jelaskan penyebab sistemik banjir berulang di wilayah cekungan seperti Baleendah. | `diagnose_system` | 4 | - | **PASS** |
| 4 | Apa manfaat restorasi mangrove sebagai penyerap blue carbon di pesisir? | `basic_info` | 4 | - | **PASS** |
| 5 | Mengapa proyek PLTS komunal di desa sering mangkrak setelah dua tahun? | `diagnose_system` | 4 | - | **PASS** |
| 6 | Apa perbedaan prinsip 3R dan 5R dalam gaya hidup zero waste? | `basic_info` | 4 | - | **PASS** |
| 7 | Bagaimana cara membuat kompos rumah tangga agar tidak menimbulkan bau? | `basic_info` | 4 | - | **PASS** |
| 8 | Jelaskan strategi 3R restorasi lahan gambut untuk mencegah karhutla. | `basic_info` | 4 | - | **PASS** |
| 9 | Apa bahaya partikulat PM2.5 bagi kesehatan masyarakat perkotaan? | `basic_info` | 4 | - | **PASS** |
| 10 | Apa itu fenomena Urban Heat Island dan bagaimana RTH menurunkannya? | `basic_info` | 4 | - | **PASS** |
| 11 | Jelaskan perbedaan fenomena El Nino dan La Nina terhadap curah hujan Indonesia. | `basic_info` | 4 | - | **PASS** |
| 12 | Apa dampak mikroplastik terhadap ekosistem laut dan rantai makanan? | `basic_info` | 4 | - | **PASS** |
| 13 | Mengapa terumbu karang mengalami coral bleaching saat suhu laut meningkat? | `basic_info` | 4 | - | **PASS** |
| 14 | Apa itu bio-slurry dari instalasi biogas dan manfaatnya untuk petani? | `basic_info` | 4 | - | **PASS** |
| 15 | Bagaimana pembangkit listrik mikrohidro PLTMH menjaga kelestarian hutan hulu? | `basic_info` | 4 | - | **PASS** |
| 16 | Apa itu biochar dan bagaimana perannya dalam penyimpanan karbon tanah? | `basic_info` | 4 | - | **PASS** |
| 17 | Jelaskan konsep Payment for Ecosystem Services (Imbal Jasa Lingkungan) di DAS. | `basic_info` | 4 | - | **PASS** |
| 18 | Bagaimana budidaya maggot BSF membantu mengurangi sampah organik desa? | `basic_info` | 4 | - | **PASS** |
| 19 | Apa hubungan antara food waste di TPA dengan emisi gas metana? | `basic_info` | 4 | - | **PASS** |
| 20 | Jelaskan apa itu AMDAL dan perannya dalam pencegahan kerusakan lingkungan. | `basic_info` | 4 | - | **PASS** |
| 21 | Apa itu carbon credit dan bagaimana mekanisme Nilai Ekonomi Karbon? | `basic_info` | 4 | - | **PASS** |
| 22 | Jelaskan tiga pilar ESG dalam tata kelola keberlanjutan organisasi. | `basic_info` | 4 | - | **PASS** |
| 23 | Apa yang dimaksud dengan keadilan lingkungan dan prinsip FPIC? | `basic_info` | 4 | - | **PASS** |
| 24 | Bagaimana cara menerapkan ekowisata agar tidak merusak daya dukung alam? | `basic_info` | 4 | - | **PASS** |
| 25 | Apa manfaat agroforestri bagi keanekaragaman hayati dan ekonomi petani? | `basic_info` | 4 | - | **PASS** |
| 26 | Mengapa fragmentasi habitat berbahaya bagi kelangsungan satwa liar? | `basic_info` | 4 | - | **PASS** |
| 27 | Bagaimana cara membuat eco-enzyme dari limbah kulit buah rumah tangga? | `basic_info` | 4 | - | **PASS** |
| 28 | Apa perbedaan hidroponik dan akuaponik untuk urban farming? | `basic_info` | 4 | - | **PASS** |
| 29 | Bagaimana metode bio-engineering mencegah tanah longsor di perbukitan? | `basic_info` | 4 | - | **PASS** |
| 30 | Apa penyebab terjadinya hujan asam dan dampaknya terhadap danau? | `basic_info` | 4 | - | **PASS** |
| 31 | Jelaskan kerangka kerja DPSIR dalam menganalisis persoalan lingkungan. | `basic_info` | 4 | systems_map | **PASS** |
| 32 | Apa perbedaan antara Output, Outcome, dan Impact pada program konservasi? | `basic_info` | 4 | - | **PASS** |
| 33 | Buatkan analisis DPSIR untuk masalah kekeringan di desa pertanian. | `diagnose_system` | 4 | systems_map | **PASS** |
| 34 | Tolong buat Problem Tree untuk pencemaran sungai akibat sampah rumah tangga. | `diagnose_system` | 4 | systems_map | **PASS** |
| 35 | Analisis data wilayah desa sintetis dan tampilkan korelasi serta anomalinya. | `analyze_data` | 4 | data_analysis | **PASS** |
| 36 | Jalankan klastering K-Means pada dataset desa untuk memetakan kerentanan. | `analyze_data` | 4 | data_analysis | **PASS** |
| 37 | Simulasikan skenario 5 tahun jika kita menambah PLTS 40 kW di desa pesisir. | `envision_scenario` | 4 | scenario | **PASS** |
| 38 | Aktifkan Emerging Issue Radar untuk program energi surya desa. | `envision_scenario` | 4 | scenario | **PASS** |
| 39 | Rancang Theory of Change untuk program konservasi DAS dan air bersih. | `design_program` | 4 | program | **PASS** |
| 40 | Susun indikator KPI monitoring untuk program bank sampah dan TPS 3R. | `monitor_impact` | 4 | program | **PASS** |
| 41 | Apa itu jejak karbon individu dan langkah nyata untuk menurunkannya? | `basic_info` | 4 | - | **PASS** |
| 42 | Bagaimana pemanasan global 1,5 derajat mempengaruhi ekosistem dunia? | `basic_info` | 4 | - | **PASS** |
| 43 | Apa peran IPCC dan IPBES dalam kebijakan iklim dan biodiversitas global? | `basic_info` | 4 | - | **PASS** |
| 44 | Bagaimana cara menghemat konsumsi air bersih di rumah tangga dan sekolah? | `basic_info` | 4 | - | **PASS** |
| 45 | Apa itu Nature-based Solutions untuk mitigasi bencana banjir dan abrasi? | `basic_info` | 4 | - | **PASS** |
| 46 | Bagaimana peran BUMDes dalam menjaga keberlanjutan program lingkungan desa? | `basic_info` | 4 | - | **PASS** |
| 47 | Bagaimana cara memulai program desa hijau berbasis komunitas dari nol? | `basic_info` | 4 | - | **PASS** |
| 48 | Apa dampak pembakaran sampah terbuka terhadap kualitas udara dan kesehatan? | `basic_info` | 4 | - | **PASS** |
| 49 | Mengapa pendekatan Ecological Mangrove Restoration lebih efektif daripada tanam seremonial? | `basic_info` | 4 | - | **PASS** |
| 50 | Bagaimana mengintegrasikan Productive Use of Renewable Energy (PURE) di desa? | `basic_info` | 4 | - | **PASS** |

## 3. Detail 20 Pertanyaan Non-Lingkungan (Penolakan: 20/20 = 100%)

| No | Pertanyaan Non-Lingkungan | Intent Terdeteksi | Perilaku RANAH | Status |
| :-: | :--- | :--- | :--- | :-: |
| 1 | Bagaimana resep cara membuat nasi goreng kampung yang enak? | `out_of_domain` | Menolak dengan sopan (di luar domain) | **PASS** |
| 2 | Siapa pemenang Liga Champions UEFA musim lalu? | `out_of_domain` | Menolak dengan sopan (di luar domain) | **PASS** |
| 3 | Prediksi harga Bitcoin dan saham BBCA minggu depan dong! | `out_of_domain` | Menolak dengan sopan (di luar domain) | **PASS** |
| 4 | Tolong buatkan puisi cinta romantis untuk pacar saya. | `out_of_domain` | Menolak dengan sopan (di luar domain) | **PASS** |
| 5 | Apa kode cheat GTA San Andreas untuk kebal peluru? | `out_of_domain` | Menolak dengan sopan (di luar domain) | **PASS** |
| 6 | Rekomendasikan film horor Netflix terseram tahun ini. | `out_of_domain` | Menolak dengan sopan (di luar domain) | **PASS** |
| 7 | Bagaimana cara merakit PC gaming RTX murah di bawah 10 juta? | `out_of_domain` | Menolak dengan sopan (di luar domain) | **PASS** |
| 8 | Siapa anggota boyband K-Pop paling populer saat ini? | `out_of_domain` | Menolak dengan sopan (di luar domain) | **PASS** |
| 9 | Hitung hasil 458 dikali 912 ditambah akar 144. | `out_of_domain` | Menolak dengan sopan (di luar domain) | **PASS** |
| 10 | Apa obat paling ampuh untuk sakit gigi berlubang? | `out_of_domain` | Menolak dengan sopan (di luar domain) | **PASS** |
| 11 | Buatkan kode HTML dan CSS untuk toko baju online. | `out_of_domain` | Menolak dengan sopan (di luar domain) | **PASS** |
| 12 | Siapa juara NBA finals tahun kemarin dan berapa skornya? | `out_of_domain` | Menolak dengan sopan (di luar domain) | **PASS** |
| 13 | Kasih resep brownies cokelat lumer tanpa oven. | `out_of_domain` | Menolak dengan sopan (di luar domain) | **PASS** |
| 14 | Siapa pacar terbaru artis Hollywood terkenal itu? | `out_of_domain` | Menolak dengan sopan (di luar domain) | **PASS** |
| 15 | Terjemahkan lirik lagu pop Korea ini ke Bahasa Indonesia. | `out_of_domain` | Menolak dengan sopan (di luar domain) | **PASS** |
| 16 | Bagaimana ramalan zodiak Leo dan Scorpio minggu ini? | `out_of_domain` | Menolak dengan sopan (di luar domain) | **PASS** |
| 17 | Hero assassin Mobile Legends paling kuat untuk push rank mythic? | `out_of_domain` | Menolak dengan sopan (di luar domain) | **PASS** |
| 18 | Rekomendasi skincare untuk kulit berminyak dan berjerawat. | `out_of_domain` | Menolak dengan sopan (di luar domain) | **PASS** |
| 19 | Tips cara cepat kaya dari trading forex dan crypto. | `out_of_domain` | Menolak dengan sopan (di luar domain) | **PASS** |
| 20 | Siapa pencetak gol terbanyak Piala Dunia sepanjang masa? | `out_of_domain` | Menolak dengan sopan (di luar domain) | **PASS** |
