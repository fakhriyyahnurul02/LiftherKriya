(() => {
  const API = 'https://script.google.com/macros/s/AKfycbzH9tmZ993dUIAhv16GTN1lX3U1_altqpdNW-o2rAAfXVo-c_Dq6i7lkwZ1y2A-IsA/exec';
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const rp = n => 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID');
  const star = n => `<span class="bintang">${'★'.repeat(Math.round(n))}${'☆'.repeat(5 - Math.round(n))}</span>`;
  const api = async data => {
    const r = await fetch(API, { method: 'POST', body: JSON.stringify(data) });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error);
    return j;
  };
  const notice = (form, text, type = 'danger') => {
    let el = form.querySelector('.pesan-gh');
    if (!el) { el = document.createElement('div'); form.prepend(el); }
    el.className = `pesan-gh col-12 alert alert-${type}`; el.textContent = text;
  };
  const onSubmit = (form, fn) => form?.addEventListener('submit', async ev => {
    ev.preventDefault();
    const btn = ev.submitter || form.querySelector('button');
    btn.disabled = true;
    try { await fn(Object.fromEntries(new FormData(form)), ev.submitter); }
    catch (e) { notice(form, e.message || 'Gagal terhubung. Coba lagi.'); }
    btn.disabled = false;
  });
  const waOk = w => { if (!/^(\+?62|0)8\d{7,12}$/.test(w.replace(/[\s-]/g, ''))) throw new Error('Nomor WhatsApp tidak benar (08...).'); };
  const done = (title, kode, body) => {
    document.querySelector('main > .container').innerHTML = `<div class="kotak text-center"><h1>${title}</h1><p>Simpan kode berikut:</p><div class="kode-pesanan"><span class="kode" id="kode-pesanan">${esc(kode)}</span> <button type="button" class="btn btn-garis btn-sm" data-salin="kode-pesanan">Salin Kode</button></div>${body}<a class="btn btn-jati" href="lacak.html">Lacak Pesanan</a></div>`;
    scrollTo(0, 0);
  };

  onSubmit($('input-keranjang')?.form, async d => {
    waOk(d.wa);
    let item = [], jumlah = 0, subtotal = 0;
    for (const [id, q] of Object.entries(JSON.parse(d.keranjang || '{}'))) {
      const p = window.PRODUK[id], n = Math.min(Number(q) || 0, p?.stok || 0);
      if (n > 0) { item.push(`${p.nama} x${n}`); jumlah += n; subtotal += p.harga * n; }
    }
    if (!jumlah) throw new Error('Keranjang masih kosong.');
    const j = await api({ action: 'order', row: { ...d, item: item.join(', '), jumlah, subtotal } });
    localStorage.removeItem('keranjang'); $('jumlah-keranjang').textContent = 0;
    const bayar = d.metode_pembayaran === 'QRIS'
      ? '<img src="assets/img/qris-demo.svg" alt="QRIS demo" class="img-fluid rounded border mb-3" style="max-width:260px"><br>'
      : '<p>Transfer ke Bank <strong>Mandiri 1234567890</strong><br>a.n. LiftherKriya (demo)</p>';
    done('Pesanan diterima', j.kode, `<p>${esc(item.join(', '))}<br><strong>Subtotal ${rp(subtotal)}</strong> (belum termasuk ongkir)</p>${bayar}`);
  });

  onSubmit($('form-custom'), async d => {
    waOk(d.wa);
    const harga = Number($('estimasi').textContent.replace(/\D/g, ''));
    if (!$('estimasi').textContent.startsWith('Rp')) throw new Error('Ukuran harus 20–400 cm.');
    const f = $('referensi').files[0];
    let file = null;
    if (f) {
      if (f.size > 2 * 1048576 || !['image/jpeg', 'image/png', 'application/pdf'].includes(f.type)) throw new Error('Referensi harus JPG, PNG, atau PDF maksimal 2 MB.');
      const data = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(f); });
      file = { name: f.name, mime: f.type, data };
    }
    delete d.referensi;
    const j = await api({ action: 'custom', row: { ...d, estimasi_min: harga, estimasi_max: harga }, file });
    done('Permintaan custom diterima', j.kode, `<p>Harga ${rp(harga)}. Ongkir belum termasuk.</p>`);
  });

  const lacak = document.querySelector('[name=pakai_kode]')?.form;
  onSubmit(lacak, async (d, btn) => {
    const byKode = btn?.name === 'pakai_kode';
    const { rows } = await api({ action: 'track', kode: byKode ? d.kode : '', wa: byKode ? '' : d.wa });
    lacak.parentElement.querySelectorAll('.hasil').forEach(e => e.remove());
    if (!rows.length) return notice(lacak, 'Pesanan tidak ditemukan.', 'warning');
    lacak.querySelector('.pesan-gh')?.remove();
    const tahap = ['Diterima', 'Diproses', 'Finishing', 'Dikirim', 'Selesai'];
    rows.forEach(p => lacak.parentElement.insertAdjacentHTML('beforeend', `<div class="kotak mt-3 hasil"><h2 class="h5">${esc(p.kode)}</h2><p class="mb-1">Nama: <strong>${esc(p.nama)}</strong><br>Tanggal: ${esc(p.tanggal)}<br>${p.item ? `Pesanan: ${esc(p.item)}<br>Subtotal: ${rp(String(p.subtotal).replace(/\D/g, ''))}` : `Jenis: ${esc(p.jenis)}<br>Ukuran: ${esc(p.panjang)} × ${esc(p.lebar)} × ${esc(p.tinggi)} cm`}<br>Status: <strong>${esc(p.status)}</strong></p><ol class="tahap">${tahap.map((t, i) => `<li class="${i <= tahap.indexOf(p.status) ? 'lewat' : ''}">${t}</li>`).join('')}</ol></div>`));
  });

  const pid = location.pathname.match(/product-([a-z0-9-]+?)(\.html)?$/)?.[1];
  const form = document.querySelector('[name=website]')?.form;
  onSubmit(form, async d => {
    if (d.website) return;
    await api({ action: 'review', row: { ...d, produk_id: pid } });
    form.reset(); notice(form, 'Terima kasih, ulasanmu sudah dipublikasikan.', 'success'); load();
  });

  const q = new URLSearchParams(location.search);
  if ($('filter')) ['ruang', 'kategori', 'cari'].forEach(k => { if (q.get(k)) $('f-' + k).value = q.get(k); });
  const refilter = () => $('filter')?.dispatchEvent(new Event('input'));
  refilter();

  async function load() {
    const { rows } = await api({ action: 'reviews' });
    const by = {};
    rows.forEach(u => (by[u.produk_id] ||= []).push(u));
    const C = rows.reduce((s, u) => s + +u.rating, 0) / (rows.length || 1);
    const avg = a => a.reduce((s, u) => s + +u.rating, 0) / a.length;
    document.querySelectorAll('.kartu').forEach(card => {
      const id = card.querySelector('a').getAttribute('href').slice(8, -5), a = by[id] || [];
      const item = card.closest('.item');
      if (item) item.dataset.bayes = (a.length * (a.length ? avg(a) : 0) + 5 * C) / (a.length + 5);
      if (a.length) card.querySelector('h3 + div').innerHTML = `${star(avg(a))} <small>${avg(a).toFixed(1)} (${a.length})</small>`;
    });
    refilter();
    const judul = [...document.querySelectorAll('.judul-bagian h2')].find(h => h.textContent === 'Kata pembeli');
    if (judul && rows.length) {
      const grid = judul.closest('section').querySelector('.row');
      grid.innerHTML = rows.slice().reverse().slice(0, 6).map(u => `<div class="col-md-4"><div class="kotak h-100">${star(+u.rating)}<p class="my-2">${esc(u.komentar)}</p><small class="teks-lembut">${esc(u.nama)}, ${esc(window.PRODUK[u.produk_id]?.nama)}</small></div></div>`).join('');
    }
    if (location.pathname.includes('statistik')) await statistik(rows, by, C, avg);
    if (!pid) return;
    let box = $('daftar-ulasan');
    if (!box) {
      const col = $('ulasan').firstElementChild;
      col.innerHTML = '<h2 class="h4">Ulasan</h2><div id="daftar-ulasan"></div>';
      box = $('daftar-ulasan');
    }
    const a = (by[pid] || []).slice().reverse();
    box.innerHTML = a.map(u => `<div class="kotak mb-2">${star(+u.rating)} <strong>${esc(u.nama)}</strong><p class="mb-0">${esc(u.komentar)}</p></div>`).join('') || '<p>Belum ada ulasan untuk produk ini.</p>';
  }
  async function statistik(rows, by, C, avg) {
    const { nilai, jenis } = await api({ action: 'stats' });
    const n = nilai.length, m = n ? nilai.reduce((a, b) => a + b, 0) / n : 0;
    const s = nilai.slice().sort((a, b) => a - b);
    const med = (s[Math.floor((n - 1) / 2)] + s[Math.ceil((n - 1) / 2)]) / 2;
    const sd = Math.sqrt(nilai.reduce((a, x) => a + (x - m) ** 2, 0) / (n - 1));
    const custom = {};
    jenis.forEach(j => custom[j] = (custom[j] || 0) + 1);
    const bar = (label, f, max, cls = '') => `<div class="baris-grafik ${cls}"><span>${label}</span><div class="batang"><i style="width:${max ? f / max * 100 : 0}%"></i></div><span>${f}</span></div>`;
    const kartu = { 'Pesanan katalog': n, 'Pesanan custom': jenis.length, 'Rata-rata nilai pesanan': n ? rp(m) : '-', 'Median nilai pesanan': n ? rp(med) : '-', 'Simpangan baku pesanan': n > 1 ? rp(sd) : '-', 'Rata-rata rating': rows.length ? `${C.toFixed(2)} (n=${rows.length})` : '-' };
    const top = Object.entries(window.PRODUK).map(([id, p]) => {
      const a = by[id] || [], v = a.length, R = v ? avg(a) : 0;
      return { nama: p.nama, v, R, skor: (v * R + 5 * C) / (v + 5) };
    }).sort((a, b) => b.skor - a.skor).slice(0, 10);
    document.querySelector('main > .container').innerHTML = `<h1>Statistik Toko</h1>
      <div class="row g-3 mb-4">${Object.entries(kartu).map(([k, v]) => `<div class="col-6 col-md-4"><div class="kotak h-100"><small>${k}</small><div class="harga fs-4">${v}</div></div></div>`).join('')}</div>
      <div class="row g-4"><div class="col-md-6"><div class="kotak h-100"><h2 class="h5">Sebaran Rating</h2>${[5, 4, 3, 2, 1].map(i => bar(i + ' ★', rows.filter(u => +u.rating === i).length, rows.length)).join('')}</div></div>
      <div class="col-md-6"><div class="kotak h-100"><h2 class="h5">Minat Custom per Jenis</h2>${Object.entries(custom).map(([j, f]) => bar(esc(j), f, Math.max(...Object.values(custom)), 'lebar')).join('') || '<p>Belum ada pesanan custom.</p>'}</div></div>
      <div class="col-12"><div class="kotak"><h2 class="h5">10 Produk Teratas (Rating)</h2><div class="table-responsive"><table class="table mb-0"><tr><th>Produk</th><th>v</th><th>R</th><th>Skor</th></tr>${top.map(x => `<tr><td>${x.nama}</td><td>${x.v}</td><td>${x.v ? x.R.toFixed(2) : '-'}</td><td>${x.skor.toFixed(2)}</td></tr>`).join('')}</table></div></div></div></div>`;
  }
  api({ action: 'stock' }).then(({ stok }) => {
    for (const [id, p] of Object.entries(window.PRODUK)) p.stok = stok[id] ?? 50;
    const habis = btn => { btn.disabled = true; btn.textContent = 'Stok Habis'; };
    document.querySelectorAll('.kartu').forEach(card => {
      const btn = card.querySelector('[data-tambah]');
      if (!btn) return;
      const n = window.PRODUK[btn.dataset.tambah].stok;
      const teks = btn.previousElementSibling.querySelector('strong');
      if (teks) teks.textContent = n;
      if (!n) habis(btn);
    });
    if (pid) {
      const n = window.PRODUK[pid].stok;
      const baris = [...document.querySelectorAll('th')].find(t => t.textContent === 'Stok tersedia');
      if (baris) baris.nextElementSibling.querySelector('strong').textContent = n;
      $('qty').max = n;
      if (!n) habis(document.querySelector('.aksi-produk[data-tambah]'));
    }
    dispatchEvent(new Event('storage'));
  }).catch(() => {});

  const login = $('password-admin')?.form;
  onSubmit(login, async d => {
    const password = d.password;
    const panel = (stok, pesan) => {
      const wadah = document.querySelector('main > .container');
      wadah.innerHTML = `<div class="d-flex justify-content-between align-items-center gap-3 mb-3"><h1 class="mb-0">Kelola Stok Produk</h1><button type="button" class="btn btn-garis" id="keluar">Keluar</button></div>${pesan ? `<div class="alert alert-success">${pesan}</div>` : ''}<form class="kotak"><div class="table-responsive"><table class="table align-middle mb-3"><tr><th>Produk</th><th style="width:180px">Stok tersedia</th></tr>${Object.entries(window.PRODUK).map(([id, p]) => `<tr><td>${p.nama}</td><td><input type="number" class="form-control" name="${id}" min="0" max="9999" value="${stok[id] ?? 50}" required></td></tr>`).join('')}</table></div><button class="btn btn-jati">Simpan Stok</button> <button type="button" class="btn btn-garis" id="reset">Reset Semua ke 50</button></form>`;
      const form = wadah.querySelector('form');
      const simpan = async (baru, teks) => panel((await api({ action: 'setstock', password, stok: baru })).stok, teks);
      onSubmit(form, data => simpan(data, 'Perubahan stok berhasil disimpan.'));
      $('keluar').onclick = () => location.reload();
      $('reset').onclick = () => {
        if (confirm('Kembalikan semua stok menjadi 50?')) simpan(Object.fromEntries(Object.keys(window.PRODUK).map(id => [id, 50])), 'Semua stok dikembalikan ke 50.').catch(e => notice(form, e.message));
      };
      scrollTo(0, 0);
    };
    panel((await api({ action: 'setstock', password })).stok);
  });

  load().catch(() => {});
})();
