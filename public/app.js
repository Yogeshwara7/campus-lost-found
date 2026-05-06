const SUPABASE_URL = 'https://gzlgufleaukelahqwofx.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd6bGd1ZmxlYXVrZWxhaHF3b2Z4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc0NjQ4MTgsImV4cCI6MjA5MzA0MDgxOH0.eQTq-kLKV7E9XYTOVZMosZuG41Gfgq5sJD8sZUaE778';
const ADMIN_API    = ''; // same origin — works locally and on Render
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let currentUser = null;

// ─── Nav ──────────────────────────────────────────────────────────────────────
function updateNav() {
  const u = currentUser;
  document.getElementById('loginLink').style.display    = u ? 'none' : '';
  document.getElementById('registerLink').style.display = u ? 'none' : '';
  document.getElementById('logoutLink').style.display   = u ? '' : 'none';
  document.getElementById('postLink').style.display     = u ? '' : 'none';
  document.getElementById('adminLink').style.display    = (u?.user_metadata?.role === 'admin') ? '' : 'none';
}

function showPage(name) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById(`page-${name}`).classList.add('active');
  if (name === 'browse') loadItems();
  if (name === 'home')   loadStats();
  if (name === 'admin')  adminTab('items');
}

async function logout() {
  await sb.auth.signOut();
  currentUser = null;
  updateNav();
  showPage('home');
}

// ─── Auth ─────────────────────────────────────────────────────────────────────
async function register() {
  const name    = document.getElementById('reg-name').value.trim();
  const email   = document.getElementById('reg-email').value.trim();
  const pass    = document.getElementById('reg-password').value;
  const dept    = document.getElementById('reg-dept').value.trim();
  const contact = document.getElementById('reg-contact').value.trim();
  const msg     = document.getElementById('reg-msg');

  const { data, error } = await sb.auth.signUp({
    email, password: pass,
    options: { data: { full_name: name, department: dept, contact } }
  });
  if (error) return setMsg(msg, error.message);
  setMsg(msg, 'Account created! Check your email to confirm.', true);
}

async function login() {
  const email = document.getElementById('login-email').value.trim();
  const pass  = document.getElementById('login-password').value;
  const msg   = document.getElementById('login-msg');

  const { data, error } = await sb.auth.signInWithPassword({ email, password: pass });
  if (error) return setMsg(msg, error.message);
  currentUser = data.user;
  updateNav();
  showPage('home');
}

// ─── Post Item ────────────────────────────────────────────────────────────────
async function postItem() {
  if (!currentUser) return showPage('login');
  const title = document.getElementById('item-title').value.trim();
  const desc  = document.getElementById('item-desc').value.trim();
  const cat   = document.getElementById('item-category').value;
  const loc   = document.getElementById('item-location').value.trim();
  const type  = document.getElementById('item-type').value;
  const file  = document.getElementById('item-image').files[0];
  const msg   = document.getElementById('post-msg');

  if (!title || !cat || !loc) return setMsg(msg, 'Please fill all required fields.');

  let imageUrl = '';
  if (file) {
    const ext  = file.name.split('.').pop();
    const path = `items/${Date.now()}.${ext}`;
    const { error: upErr } = await sb.storage.from('item-images').upload(path, file);
    if (upErr) return setMsg(msg, upErr.message);
    const { data: urlData } = sb.storage.from('item-images').getPublicUrl(path);
    imageUrl = urlData.publicUrl;
  }

  const { error } = await sb.from('items').insert({
    title, description: desc, category: cat,
    location: loc, type, image: imageUrl,
    status: 'open', posted_by: currentUser.id,
    poster_name: currentUser.user_metadata?.full_name || currentUser.email,
    poster_contact: currentUser.user_metadata?.contact || '',
    poster_dept: currentUser.user_metadata?.department || ''
  });

  if (error) return setMsg(msg, error.message);
  setMsg(msg, 'Item posted!', true);
  setTimeout(() => showPage('browse'), 1200);
}

// ─── Browse ───────────────────────────────────────────────────────────────────
async function loadItems() {
  const keyword  = document.getElementById('search-keyword').value.trim();
  const type     = document.getElementById('filter-type').value;
  const category = document.getElementById('filter-category').value;
  const grid     = document.getElementById('items-grid');
  grid.innerHTML = '<p style="color:#888">Loading...</p>';

  let query = sb.from('items').select('*').order('created_at', { ascending: false });
  if (type)     query = query.eq('type', type);
  if (category) query = query.eq('category', category);
  if (keyword)  query = query.or(`title.ilike.%${keyword}%,description.ilike.%${keyword}%,location.ilike.%${keyword}%`);

  const { data, error } = await query;
  if (error || !data.length) { grid.innerHTML = '<p style="color:#888">No items found.</p>'; return; }
  grid.innerHTML = data.map(itemCard).join('');
}

function itemCard(item) {
  const img = item.image
    ? `<img src="${item.image}" alt="${esc(item.title)}" />`
    : `<div class="no-img">No Image</div>`;
  return `
    <div class="item-card" onclick="openItem('${item.id}')">
      ${img}
      <div class="card-body">
        <span class="badge ${item.type}">${item.type}</span>
        ${item.status === 'claimed' ? '<span class="badge claimed">Claimed</span>' : ''}
        <h3>${esc(item.title)}</h3>
        <p>${esc(item.location)}</p>
        <p>${esc(item.category)}</p>
        <p style="font-size:0.78rem;color:#aaa">${new Date(item.created_at).toLocaleDateString()}</p>
      </div>
    </div>`;
}

// ─── Item Modal ───────────────────────────────────────────────────────────────
async function openItem(id) {
  const { data: item } = await sb.from('items').select('*').eq('id', id).single();
  if (!item) return;

  const isOwner = currentUser && item.posted_by === currentUser.id;

  let claimSection = '';
  if (currentUser && !isOwner && item.status !== 'claimed') {
    claimSection = `
      <div class="claim-form">
        <h3>Request to Claim</h3>
        <textarea id="claim-msg" placeholder="Describe why this is yours..."></textarea>
        <button onclick="submitClaim('${item.id}')">Submit Claim</button>
        <p id="claim-feedback" class="msg"></p>
      </div>`;
  }

  let ownerClaims = '';
  if (isOwner) {
    ownerClaims = `<div id="claims-box"><h3>Claim Requests</h3><p style="color:#aaa">Loading...</p></div>`;
  }

  document.getElementById('modal-content').innerHTML = `
    ${item.image ? `<img src="${item.image}" alt="${esc(item.title)}" />` : ''}
    <span class="badge ${item.type}">${item.type}</span>
    ${item.status === 'claimed' ? '<span class="badge claimed">Claimed</span>' : ''}
    <h2>${esc(item.title)}</h2>
    <p>${esc(item.description || '')}</p>
    <p><strong>Location:</strong> ${esc(item.location)}</p>
    <p><strong>Category:</strong> ${esc(item.category)}</p>
    <p><strong>Posted by:</strong> ${esc(item.poster_name)} (${esc(item.poster_dept)})</p>
    <p><strong>Contact:</strong> ${esc(item.poster_contact || 'N/A')}</p>
    ${claimSection}
    ${ownerClaims}
  `;

  document.getElementById('modal-overlay').classList.add('open');
  if (isOwner) loadClaims(item.id);
}

function closeModal() {
  document.getElementById('modal-overlay').classList.remove('open');
}

// ─── Claims ───────────────────────────────────────────────────────────────────
async function submitClaim(itemId) {
  const message  = document.getElementById('claim-msg').value;
  const feedback = document.getElementById('claim-feedback');
  const { error } = await sb.from('claims').insert({
    item_id: itemId,
    claimed_by: currentUser.id,
    claimer_name: currentUser.user_metadata?.full_name || currentUser.email,
    claimer_email: currentUser.email,
    message,
    status: 'pending'
  });
  if (error) return setMsg(feedback, error.message);
  setMsg(feedback, 'Claim submitted!', true);
}

async function loadClaims(itemId) {
  const { data } = await sb.from('claims').select('*').eq('item_id', itemId);
  const box = document.getElementById('claims-box');
  if (!data || !data.length) { box.innerHTML = '<h3>Claim Requests</h3><p style="color:#aaa">No claims yet.</p>'; return; }
  box.innerHTML = '<h3>Claim Requests</h3>' + data.map(c => `
    <div class="claim-item">
      <p><strong>${esc(c.claimer_name)}</strong> — ${esc(c.claimer_email)}</p>
      <p>${esc(c.message || 'No message')}</p>
      <p>Status: <strong>${c.status}</strong></p>
      ${c.status === 'pending' ? `
        <div class="claim-actions">
          <button class="btn-approve" onclick="respondClaim('${c.id}','${itemId}','approved')">Approve</button>
          <button class="btn-reject"  onclick="respondClaim('${c.id}','${itemId}','rejected')">Reject</button>
        </div>` : ''}
    </div>`).join('');
}

async function respondClaim(claimId, itemId, status) {
  await sb.from('claims').update({ status }).eq('id', claimId);
  if (status === 'approved') await sb.from('items').update({ status: 'claimed' }).eq('id', itemId);
  closeModal();
  loadItems();
}

// ─── Stats ────────────────────────────────────────────────────────────────────
async function loadStats() {
  const { data } = await sb.from('items').select('type, status');
  if (!data) return;
  const lost    = data.filter(i => i.type === 'lost').length;
  const found   = data.filter(i => i.type === 'found').length;
  const claimed = data.filter(i => i.status === 'claimed').length;
  document.getElementById('homeStats').innerHTML = `
    <div class="stat-card"><div class="num">${lost}</div><div class="label">Lost Items</div></div>
    <div class="stat-card"><div class="num">${found}</div><div class="label">Found Items</div></div>
    <div class="stat-card"><div class="num">${claimed}</div><div class="label">Reunited</div></div>
  `;
}

// ─── Admin ────────────────────────────────────────────────────────────────────
async function adminTab(tab) {
  const content = document.getElementById('admin-content');
  content.innerHTML = '<p style="color:#aaa">Loading...</p>';
  const { data: { session } } = await sb.auth.getSession();
  const token = session?.access_token;

  if (tab === 'users') {
    const res  = await fetch(`${ADMIN_API}/admin/users`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    const data = await res.json();
    if (!res.ok) { content.innerHTML = `<p style="color:red">${data.error}</p>`; return; }
    content.innerHTML = `<table class="admin-table">
      <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Joined</th><th>Action</th></tr></thead>
      <tbody>${data.map(u => `
        <tr>
          <td>${esc(u.name)}</td>
          <td>${esc(u.email)}</td>
          <td>${esc(u.role)}</td>
          <td>${new Date(u.created_at).toLocaleDateString()}</td>
          <td><button onclick="adminDeleteUser('${u.id}')">Delete</button></td>
        </tr>`).join('')}
      </tbody></table>`;
    return;
  }

  if (tab === 'items') {
    const { data } = await sb.from('items').select('*').order('created_at', { ascending: false });
    content.innerHTML = `<table class="admin-table">
      <thead><tr><th>Title</th><th>Type</th><th>Status</th><th>Posted By</th><th>Action</th></tr></thead>
      <tbody>${(data||[]).map(i => `
        <tr>
          <td>${esc(i.title)}</td><td>${i.type}</td><td>${i.status}</td>
          <td>${esc(i.poster_name)}</td>
          <td><button onclick="adminDeleteItem('${i.id}')">Delete</button></td>
        </tr>`).join('')}
      </tbody></table>`;
  }

  if (tab === 'claims') {
    const { data } = await sb.from('claims').select('*');
    content.innerHTML = `<table class="admin-table">
      <thead><tr><th>Item ID</th><th>Claimed By</th><th>Status</th><th>Message</th></tr></thead>
      <tbody>${(data||[]).map(c => `
        <tr>
          <td>${c.item_id}</td><td>${esc(c.claimer_name)}</td>
          <td>${c.status}</td><td>${esc(c.message||'-')}</td>
        </tr>`).join('')}
      </tbody></table>`;
  }
}

async function adminDeleteUser(id) {
  if (!confirm('Delete this user and all their data?')) return;
  const { data: { session } } = await sb.auth.getSession();
  const res = await fetch(`${ADMIN_API}/admin/users/${id}`, {
    method: 'DELETE',
    headers: { 'Authorization': `Bearer ${session?.access_token}` }
  });
  if (res.ok) adminTab('users');
  else alert('Failed to delete user');
}

async function adminDeleteItem(id) {
  if (!confirm('Delete this item?')) return;
  await sb.from('items').delete().eq('id', id);
  adminTab('items');
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function setMsg(el, text, success = false) {
  el.textContent = text;
  el.className = 'msg' + (success ? ' success' : '');
}
function esc(str) {
  return String(str||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ─── Init ─────────────────────────────────────────────────────────────────────
sb.auth.getSession().then(({ data }) => {
  if (data.session) { currentUser = data.session.user; }
  updateNav();
  loadStats();
});

sb.auth.onAuthStateChange((event, session) => {
  currentUser = session?.user || null;
  updateNav();
});
