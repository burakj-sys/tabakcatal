const SUPABASE_URL = "https://wgbpduebxldkpumjranl.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_TArsE_uHautJHg2QXj1f5g_qAOMemCA";
const DRIVE_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbzi2BbOOi-t6fwJ9HkP1yfdWy3-bUUJxBfC6SfnbCmjCZYzdWnJqeUOXRxX9f2rhuv2Sw/exec";

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let categories = [];
let products = [];
let selectedCategory = "all";
let currentProductId = null;
let adminCreds = JSON.parse(sessionStorage.getItem("tabakcatal_admin") || "null");
let likedIds = JSON.parse(localStorage.getItem("tabakcatal_likes") || "[]");

const $ = (id) => document.getElementById(id);
const openModal = (id) => $(id).classList.remove("hidden");
const closeModal = (id) => $(id).classList.add("hidden");

document.querySelectorAll("[data-close]").forEach((btn) => {
  btn.addEventListener("click", () => closeModal(btn.dataset.close));
});

// Fotoğrafı küçültüp sıkıştır (hem Drive hem site hızı için)
function compressImage(file, maxWidth = 640, quality = 0.65) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        resolve({ dataUrl, base64: dataUrl.split(",")[1] });
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Fotoğrafı otomatik Drive'a gönder (CORS hatası olsa bile no-cors ile Drive'a düşer, sitede anında görünür)
async function uploadToDrive(file) {
  if (!file) return "";
  const { dataUrl, base64 } = await compressImage(file);
  const payload = JSON.stringify({
    base64,
    mimeType: "image/jpeg",
    fileName: file.name.replace(/\.[^.]+$/, "") + ".jpg"
  });

  if (!DRIVE_SCRIPT_URL) return dataUrl;

  try {
    const res = await fetch(DRIVE_SCRIPT_URL, {
      method: "POST",
      redirect: "follow",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: payload
    });
    const text = await res.text();
    const json = JSON.parse(text);
    if (json.ok && json.url) return json.url;
  } catch (err) {
    // Tarayıcı CORS engeli varsa yine de dosyayı Drive'a gönder, sitede sıkıştırılmış kopyasını göster
    try {
      await fetch(DRIVE_SCRIPT_URL, {
        method: "POST",
        mode: "no-cors",
        body: payload
      });
    } catch (_) {}
  }
  return dataUrl;
}

// Canlı fotoğraf önizleme
$("productPhoto").addEventListener("change", (e) => {
  const file = e.target.files[0];
  const prev = $("photoPreview");
  if (!file) { prev.classList.add("hidden"); return; }
  prev.src = URL.createObjectURL(file);
  prev.classList.remove("hidden");
});

// Sınırsız yerel QR kod oluşturucu
function openQrModal() {
  const menuUrl = window.location.origin + window.location.pathname + "#menu";
  $("qrUrlText").textContent = menuUrl;
  const box = $("qrBox");
  box.innerHTML = "";
  new QRCode(box, {
    text: menuUrl,
    width: 220,
    height: 220,
    colorDark: "#262220",
    colorLight: "#ffffff",
    correctLevel: QRCode.CorrectLevel.H
  });
  openModal("qrModal");
}

$("openQrBtn").onclick = openQrModal;
$("heroQrBtn").onclick = openQrModal;
$("panelQrBtn").onclick = openQrModal;

$("downloadQrBtn").onclick = () => {
  const canvas = $("qrBox").querySelector("canvas");
  if (!canvas) return;
  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png");
  a.download = "tabakcatal-menu-qr.png";
  a.click();
};

// Verileri Supabase'den çek
async function loadMenu() {
  const [catRes, prodRes] = await Promise.all([
    db.from("kategoriler").select("*").order("sira").order("id"),
    db.from("urunler").select("*").order("id", { ascending: false })
  ]);
  categories = catRes.data || [];
  products = prodRes.data || [];
  renderTabs();
  renderMenu();
  renderCategorySelect();
  renderAdminPanelData();
}

function renderTabs() {
  const tabs = $("categoryTabs");
  tabs.innerHTML = `<button class="tab ${selectedCategory === "all" ? "active" : ""}" data-cat="all">Tümü</button>` +
    categories.map((c) => `<button class="tab ${selectedCategory == c.id ? "active" : ""}" data-cat="${c.id}">${c.ad}</button>`).join("");
  tabs.querySelectorAll(".tab").forEach((b) => {
    b.onclick = () => { selectedCategory = b.dataset.cat; renderTabs(); renderMenu(); };
  });
}

function renderMenu() {
  const list = selectedCategory === "all" ? products : products.filter((p) => p.kategori_id == selectedCategory);
  if (!list.length) {
    $("menuGrid").innerHTML = `<p class="muted">Bu kategoride henüz ürün yok.</p>`;
    return;
  }
  $("menuGrid").innerHTML = list.map((p) => {
    const isLiked = likedIds.includes(p.id);
    const likes = p.begeni_sayisi || 0;
    return `
      <article class="card">
        ${p.foto_url ? `<img class="card-img" src="${p.foto_url}" alt="${p.ad}" loading="lazy" />` : `<div class="card-img">${p.ad}</div>`}
        <div class="card-body">
          <div class="card-top">
            <h3 class="card-title">${p.ad}</h3>
            <span class="price">${Number(p.fiyat).toFixed(2)} TL</span>
          </div>
          <p class="muted">${p.aciklama || ""}</p>
          <div class="card-actions">
            <button class="like-btn ${isLiked ? "liked" : ""}" onclick="likeProduct(${p.id})">${isLiked ? "♥" : "♡"} <span>${likes}</span></button>
            <button class="btn-small" onclick="openComments(${p.id})">Yorumlar</button>
            ${adminCreds ? `<button class="btn-danger" onclick="deleteProduct(${p.id})">Sil</button>` : ""}
          </div>
        </div>
      </article>
    `;
  }).join("");
}

function renderCategorySelect() {
  $("productCategory").innerHTML = categories.map((c) => `<option value="${c.id}">${c.ad}</option>`).join("");
}

function renderAdminPanelData() {
  $("statProducts").textContent = products.length;
  $("statCategories").textContent = categories.length;
  $("statLikes").textContent = products.reduce((sum, p) => sum + (p.begeni_sayisi || 0), 0);

  $("adminProductList").innerHTML = products.length
    ? products.map((p) => `
      <div class="admin-item">
        <div><strong>${p.ad}</strong><small>${Number(p.fiyat).toFixed(2)} TL • ♥ ${p.begeni_sayisi || 0}</small></div>
        <button class="btn-danger" onclick="deleteProduct(${p.id})">Sil</button>
      </div>
    `).join("")
    : `<p class="muted">Henüz ürün eklenmemiş.</p>`;
}

// Beğeni Butonu
window.likeProduct = async (productId) => {
  if (likedIds.includes(productId)) return;
  likedIds.push(productId);
  localStorage.setItem("tabakcatal_likes", JSON.stringify(likedIds));
  const { data } = await db.rpc("urun_begen", { p_id: productId });
  const item = products.find((p) => p.id === productId);
  if (item) item.begeni_sayisi = typeof data === "number" ? data : (item.begeni_sayisi || 0) + 1;
  renderMenu();
  renderAdminPanelData();
};

// Yorumlar
window.openComments = async (productId) => {
  currentProductId = productId;
  const p = products.find((x) => x.id === productId);
  $("modalProductTitle").textContent = p ? p.ad : "Yorumlar";
  $("modalProductDesc").textContent = p ? `${Number(p.fiyat).toFixed(2)} TL — ${p.aciklama || ""}` : "";
  await loadComments(productId);
  openModal("commentModal");
};

async function loadComments(productId) {
  const { data } = await db.from("yorumlar").select("*").eq("urun_id", productId).order("id", { ascending: false });
  const list = data || [];
  $("commentsList").innerHTML = list.length
    ? list.map((y) => `
      <div class="comment-item">
        <div class="comment-head">
          <strong>${y.yazar}</strong>
          <span>${"★".repeat(y.puan)} ${adminCreds ? `<button class="btn-danger" onclick="deleteComment(${y.id})">Sil</button>` : ""}</span>
        </div>
        <p>${y.icerik}</p>
      </div>
    `).join("")
    : `<p class="muted">İlk yorumu sen bırak!</p>`;
}

$("commentForm").onsubmit = async (e) => {
  e.preventDefault();
  await db.from("yorumlar").insert({
    urun_id: currentProductId,
    yazar: $("commentAuthor").value.trim(),
    puan: Number($("commentRating").value),
    icerik: $("commentText").value.trim()
  });
  e.target.reset();
  await loadComments(currentProductId);
};

window.deleteComment = async (id) => {
  await db.rpc("yorum_sil", { p_kullanici: adminCreds.user, p_sifre: adminCreds.pass, p_id: id });
  await loadComments(currentProductId);
};

// Yönetici Girişi
function syncAdminUI() {
  $("adminLoginView").classList.toggle("hidden", !!adminCreds);
  $("adminPanelView").classList.toggle("hidden", !adminCreds);
  $("openAdminBtn").textContent = adminCreds ? "Yönetim Paneli" : "Yönetici Girişi";
}

$("openAdminBtn").onclick = () => { syncAdminUI(); openModal("adminModal"); };

$("loginForm").onsubmit = async (e) => {
  e.preventDefault();
  const user = $("loginUser").value.trim();
  const pass = $("loginPass").value;
  $("loginError").textContent = "";
  const { data, error } = await db.rpc("admin_giris", { p_kullanici: user, p_sifre: pass });
  if (error || data !== true) {
    $("loginError").textContent = "Kullanıcı adı veya şifre hatalı.";
    return;
  }
  adminCreds = { user, pass };
  sessionStorage.setItem("tabakcatal_admin", JSON.stringify(adminCreds));
  e.target.reset();
  syncAdminUI();
  renderMenu();
  renderAdminPanelData();
};

$("logoutBtn").onclick = () => {
  adminCreds = null;
  sessionStorage.removeItem("tabakcatal_admin");
  syncAdminUI();
  renderMenu();
  closeModal("adminModal");
};

$("categoryForm").onsubmit = async (e) => {
  e.preventDefault();
  await db.rpc("kategori_ekle", { p_kullanici: adminCreds.user, p_sifre: adminCreds.pass, p_ad: $("newCategoryName").value.trim() });
  e.target.reset();
  await loadMenu();
};

$("productForm").onsubmit = async (e) => {
  e.preventDefault();
  const btn = $("saveProductBtn");
  btn.disabled = true;
  $("adminStatus").textContent = "Fotoğraf işleniyor ve Drive'a gönderiliyor...";
  try {
    const file = $("productPhoto").files[0];
    const fotoUrl = file ? await uploadToDrive(file) : "";
    $("adminStatus").textContent = "Menüye kaydediliyor...";
    const { error } = await db.rpc("urun_ekle", {
      p_kullanici: adminCreds.user,
      p_sifre: adminCreds.pass,
      p_kategori_id: Number($("productCategory").value),
      p_ad: $("productName").value.trim(),
      p_aciklama: $("productDesc").value.trim(),
      p_fiyat: Number($("productPrice").value),
      p_foto_url: fotoUrl
    });
    if (error) throw error;
    e.target.reset();
    $("photoPreview").classList.add("hidden");
    $("adminStatus").textContent = "Kaydedildi! Ürün ve fotoğraf anında yayında.";
    await loadMenu();
  } catch (err) {
    $("adminStatus").textContent = "Hata: " + err.message;
  } finally {
    btn.disabled = false;
  }
};

window.deleteProduct = async (id) => {
  if (!confirm("Bu ürün silinsin mi?")) return;
  await db.rpc("urun_sil", { p_kullanici: adminCreds.user, p_sifre: adminCreds.pass, p_id: id });
  await loadMenu();
};

// Anlık Realtime güncelleme
db.channel("tabakcatal-live")
  .on("postgres_changes", { event: "*", schema: "public", table: "urunler" }, () => loadMenu())
  .on("postgres_changes", { event: "*", schema: "public", table: "kategoriler" }, () => loadMenu())
  .on("postgres_changes", { event: "*", schema: "public", table: "yorumlar" }, () => {
    if (currentProductId && !$("commentModal").classList.contains("hidden")) loadComments(currentProductId);
  })
  .subscribe();

syncAdminUI();
loadMenu();
