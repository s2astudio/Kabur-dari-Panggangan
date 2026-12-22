// Papan skor: login Google + Cloud Firestore
import { firebaseConfig } from './firebase-config.js';
const V = '13.5.1', CDN = `https://www.gstatic.com/firebasejs/${V}/`;
const $ = s => document.querySelector(s), KEY = 'jagung-skor';
const NAMA = /^[A-Za-z0-9_. -]{3,16}$/, fmt = n => Number(n || 0).toLocaleString('id-ID');
const siap = !Object.values(firebaseConfig).some(v => /ISI_DI_SINI/.test(v));

let lokal = [0, 0, 0, 0, 0];
try { const a = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(a)) lokal = lokal.map((_, i) => Math.floor(Number(a[i])) || 0); } catch (e) {}
const ingat = v => { try { v ? localStorage.setItem('jagung-login', '1') : localStorage.removeItem('jagung-login'); } catch (e) {} };
const pernah = () => { try { return !!localStorage.getItem('jagung-login'); } catch (e) { return false; } };
const simpanLokal = () => { try { localStorage.setItem(KEY, JSON.stringify(lokal)); } catch (e) {} };

let fb = null, user = null, saya = null, tab = 'total', muat = null, antre = Promise.resolve(), urut = 0;

/* Firebase baru dimuat saat dibutuhkan, supaya game tetap cepat terbuka. */
function mulai() {
  if (!siap) return Promise.reject(new Error('belum-diatur'));
  return muat ||= (async () => {
    const [A, U, F] = await Promise.all(['app', 'auth', 'firestore'].map(n => import(`${CDN}firebase-${n}.js`)));
    const { emulator, ...cfg } = firebaseConfig, app = A.initializeApp(cfg);
    fb = { U, F, auth: U.getAuth(app), db: F.getFirestore(app) };
    if (emulator) { U.connectAuthEmulator(fb.auth, 'http://127.0.0.1:9099', { disableWarnings: true }); F.connectFirestoreEmulator(fb.db, '127.0.0.1', 8080); }
    await fb.auth.authStateReady();
    user = fb.auth.currentUser;
    if (user) await bacaSaya();
    U.onAuthStateChanged(fb.auth, async u => { if (u?.uid === user?.uid) return; user = u; saya = null; if (u) await bacaSaya().catch(() => {}); if (!$('#papan').hidden) gambar(); });
  })().catch(e => { muat = null; throw e; });
}
const dok = () => fb.F.doc(fb.db, 'scores', user.uid);
async function bacaSaya() { const s = await fb.F.getDoc(dok()); saya = s.exists() ? s.data() : null; }

/* Gabungkan skor terbaik di perangkat dengan yang di server, lalu simpan bila ada yang naik. */
function kirim(nama) {
  return antre = antre.catch(() => {}).then(async () => {
    if (!user) return;
    const name = nama || saya?.name; if (!name) return;
    const d = { name, total: 0, updatedAt: fb.F.serverTimestamp() }; let naik = !saya || name !== saya.name;
    lokal.forEach((v, i) => { const k = 's' + (i + 1), lama = saya?.[k] || 0, b = Math.max(lama, Math.min(12000, v)); if (b > lama) naik = true; if (b > 0) d[k] = b; d.total += b; });
    if (!naik) return;
    const jeda = saya?.updatedAt?.toMillis ? 5500 - (Date.now() - saya.updatedAt.toMillis()) : 0;
    if (jeda > 0) await new Promise(r => setTimeout(r, Math.min(jeda, 5500)));
    await fb.F.setDoc(dok(), d); await bacaSaya();
  });
}
const pesan = e => ({
  'belum-diatur': 'Papan skor segera hadir. Skormu tetap tersimpan di perangkat ini.',
  'auth/popup-blocked': 'Jendela login diblokir browser. Izinkan pop-up, lalu coba lagi.',
  'auth/unauthorized-domain': 'Alamat situs ini belum didaftarkan di Firebase (Authorized domains).',
  'auth/operation-not-allowed': 'Login Google belum diaktifkan di Firebase.',
  'auth/network-request-failed': 'Koneksi terputus. Coba lagi.',
  'permission-denied': 'Ditolak server. Tunggu beberapa detik lalu coba lagi.',
  'resource-exhausted': 'Kuota harian papan skor habis. Coba lagi besok.',
  'unavailable': 'Koneksi terputus. Coba lagi.'
}[e?.code || e?.message] || 'Papan skor belum bisa dimuat. Coba lagi.');

const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const baris = (no, d, k, aku) => { const r = el('li', aku ? 'aku' : ''); r.append(el('b', '', no), el('span', '', d.name), el('i', '', fmt(d[k]))); return r; };
const info = t => { $('#pInfo').textContent = t || ''; };

async function gambar() {
  const no = ++urut, k = tab === 'total' ? 'total' : 's' + tab, ol = $('#pList');
  document.querySelectorAll('#pTab button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === tab));
  ol.replaceChildren(el('li', 'kosong', 'Memuat...')); $('#pAku').replaceChildren();
  try {
    await mulai(); if (no !== urut) return; akun();
    const { F, db } = fb, c = F.collection(db, 'scores');
    const s = await F.getDocs(F.query(c, F.orderBy(k, 'desc'), F.limit(10))); if (no !== urut) return;
    let n = 0, lalu = null, ada = false;
    const isi = s.docs.map((x, i) => { const d = x.data(); if (d[k] !== lalu) { n = i + 1; lalu = d[k]; } if (x.id === user?.uid) ada = true; return baris(n, d, k, x.id === user?.uid); });
    ol.replaceChildren(...(isi.length ? isi : [el('li', 'kosong', 'Belum ada skor. Jadilah yang pertama!')]));
    if (saya?.[k] && !ada) {
      const p = await F.getCountFromServer(F.query(c, F.where(k, '>', saya[k]), F.orderBy(k, 'desc'), F.limit(500))).catch(() => null); if (no !== urut) return;
      const r = p ? p.data().count + 1 : '-'; $('#pAku').replaceChildren(baris(r > 500 ? '500+' : r, saya, k, true));
    }
  } catch (e) { if (no !== urut) return; console.warn(e); ol.replaceChildren(el('li', 'kosong', pesan(e))); $('#pTamu').hidden = !siap; }
}
function akun() {
  $('#pTamu').hidden = !!user; $('#pMasuk').hidden = !user;
  if (user) { const n = $('#pNama'); if (document.activeElement !== n) n.value = saya?.name || ''; $('#pSimpan').textContent = saya ? 'Ganti nama' : 'Simpan skor'; if (!saya) info('Pilih nama panggilan yang akan tampil di papan skor.'); }
}
async function aksi(f) { info(''); const b = [...document.querySelectorAll('#papan .akun button')]; b.forEach(x => x.disabled = true); try { await f(); } catch (e) { if (!/popup-closed|cancelled-popup/.test(e?.code)) { console.warn(e); info(pesan(e)); } } finally { b.forEach(x => x.disabled = false); } }

$('#pLogin').onclick = () => aksi(async () => {
  if (/FBAN|FBAV|Instagram|Barcelona|Line\/|TikTok|musical_ly|; wv\)/i.test(navigator.userAgent)) { info('Google menolak login dari browser di dalam aplikasi. Buka halaman ini di Chrome atau Safari.'); return; }
  if (!fb) await mulai();
  const p = new fb.U.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
  const r = await fb.U.signInWithPopup(fb.auth, p); user = r.user; ingat(1); await bacaSaya(); if (saya) await kirim(); gambar();
});
$('#pForm').onsubmit = e => { e.preventDefault(); const n = $('#pNama').value.trim().replace(/\s+/g, ' '); if (!NAMA.test(n)) { info('Nama 3 sampai 16 karakter: huruf, angka, spasi, titik, - atau _.'); return; }
  if (!lokal.some(Boolean) && !saya) { info('Tamatkan minimal satu level dulu, baru skornya bisa disimpan.'); return; }
  aksi(async () => { await kirim(n); await gambar(); info('Tersimpan!'); }); };
$('#pKeluar').onclick = () => aksi(async () => { await fb.U.signOut(fb.auth); user = saya = null; ingat(0); lokal = [0, 0, 0, 0, 0]; simpanLokal(); gambar(); });
let yakin = 0; $('#pHapus').onclick = e => { const b = e.currentTarget; if (Date.now() - yakin > 4000) { yakin = Date.now(); b.textContent = 'Yakin? Ketuk lagi'; setTimeout(() => b.textContent = 'Hapus skorku', 4000); return; } yakin = 0;
  aksi(async () => { await fb.F.deleteDoc(dok()); saya = null; lokal = [0, 0, 0, 0, 0]; simpanLokal(); await gambar(); info('Skormu sudah dihapus dari papan.'); }); };
$('#pTab').onclick = e => { const t = e.target.dataset.t; if (t) { tab = t; gambar(); } };
const buka = t => { if (t) tab = String(t); $('#papan').hidden = false; info(''); if (fb) akun(); gambar(); };
$('#pTutup').onclick = () => { $('#papan').hidden = true; };
$('#btnPapan').onclick = () => buka('total');
$('#btnSkor').onclick = () => buka(window.skorTerakhir?.level || 'total');

/* Dipanggil game setiap kali level tamat. */
addEventListener('level-tamat', async e => {
  const { level, skor } = e.detail, t = $('#skorKet'), rekor = skor > lokal[level - 1];
  if (rekor) { lokal[level - 1] = skor; simpanLokal(); }
  t.textContent = rekor ? 'Rekor barumu!' : `Rekormu ${fmt(lokal[level - 1])}`;
  if (!siap || !pernah()) return;
  try { await mulai(); if (user && saya) { await kirim(); if (rekor && window.skorTerakhir === e.detail) t.textContent = 'Rekor barumu, tersimpan di papan skor!'; } } catch (x) { console.warn(x); }
});
/* Pemain yang pernah login langsung tersambung lagi. */
if (siap && pernah()) mulai().catch(() => {});
