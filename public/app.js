// Fetch config from server endpoint
let sb;
let ADMIN_API = '';

// Admin email list - add your admin emails here
const ADMIN_EMAILS = [
  'admin@gmail.com'
  // Add more admin emails here
];

// Check if user is admin based on email
function isAdmin(user) {
  if (!user || !user.email) return false;
  
  // Check if email is in admin list
  if (ADMIN_EMAILS.includes(user.email.toLowerCase())) {
    return true;
  }
  
  // Also check user metadata role (for backward compatibility)
  if (user.user_metadata?.role === 'admin') {
    return true;
  }
  
  return false;
}

async function initSupabase() {
  const res = await fetch('/api/config');
  const config = await res.json();
  sb = supabase.createClient(config.supabaseUrl, config.supabaseKey);
  return sb;
}

let currentUser = null;

// ─── Nav ──────────────────────────────────────────────────────────────────────
function updateNav() {
  const u = currentUser;
  document.getElementById('loginLink').style.display    = u ? 'none' : '';
  document.getElementById('registerLink').style.display = u ? 'none' : '';
  document.getElementById('logoutLink').style.display   = u ? '' : 'none';
  document.getElementById('postLink').style.display     = u ? '' : 'none';
  document.getElementById('adminLink').style.display    = (u && isAdmin(u)) ? '' : 'none';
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
  const btn = event.target;

  if (!name || !email || !pass || !dept || !contact) {
    return setMsg(msg, 'Please fill all fields.');
  }

  setButtonLoading(btn, true);

  const { data, error } = await sb.auth.signUp({
    email, password: pass,
    options: { 
      data: { full_name: name, department: dept, contact },
      emailRedirectTo: window.location.origin
    }
  });
  
  setButtonLoading(btn, false);
  
  if (error) {
    // Check if user already exists
    if (error.message.includes('already registered') || error.message.includes('already exists')) {
      setMsg(msg, 'This email is already registered. Please login instead.');
      setTimeout(() => showPage('login'), 2000);
      return;
    }
    return setMsg(msg, error.message);
  }
  
  // Auto-login after registration (no email verification needed)
  setMsg(msg, 'Account created successfully! Logging you in...', true);
  setTimeout(() => {
    currentUser = data.user;
    updateNav();
    showPage('home');
  }, 1000);
}

async function loginWithGoogle() {
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin,
      queryParams: {
        access_type: 'offline',
        prompt: 'consent'
      }
    }
  });
  if (error) {
    const msg = document.getElementById('login-msg') || document.getElementById('reg-msg');
    setMsg(msg, error.message);
  }
}

async function resendConfirmation() {
  const email = document.getElementById('reg-email').value.trim();
  const msg = document.getElementById('reg-msg');
  const btn = event.target;
  
  if (!email) {
    return setMsg(msg, 'Please enter your email address first.');
  }
  
  setButtonLoading(btn, true);
  
  const { error } = await sb.auth.resend({
    type: 'signup',
    email: email
  });
  
  setButtonLoading(btn, false);
  
  if (error) return setMsg(msg, error.message);
  setMsg(msg, 'Confirmation email resent! Check your inbox.', true);
}

async function login() {
  const email = document.getElementById('login-email').value.trim();
  const pass  = document.getElementById('login-password').value;
  const msg   = document.getElementById('login-msg');
  const btn = event.target;

  if (!email || !pass) {
    return setMsg(msg, 'Please enter email and password.');
  }

  setButtonLoading(btn, true);

  const { data, error } = await sb.auth.signInWithPassword({ email, password: pass });
  
  setButtonLoading(btn, false);
  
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
  const btn = event.target;

  if (!title || !cat || !loc) return setMsg(msg, 'Please fill all required fields.');

  // Validate image
  if (file) {
    const maxSize = 5 * 1024 * 1024; // 5MB
    const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (file.size > maxSize) return setMsg(msg, 'Image must be less than 5MB.');
    if (!allowedTypes.includes(file.type)) return setMsg(msg, 'Only JPEG, PNG, GIF, and WebP images allowed.');
  }

  setButtonLoading(btn, true);

  let imageUrl = '';
  if (file) {
    const ext  = file.name.split('.').pop();
    const path = `items/${Date.now()}.${ext}`;
    const { error: upErr } = await sb.storage.from('item-images').upload(path, file);
    if (upErr) {
      setButtonLoading(btn, false);
      return setMsg(msg, upErr.message);
    }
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

  setButtonLoading(btn, false);

  if (error) return setMsg(msg, error.message);
  
  setMsg(msg, 'Item posted!', true);
  setTimeout(() => showPage('browse'), 1200);
}

// ─── Browse ───────────────────────────────────────────────────────────────────
const ITEMS_PER_PAGE = 12;
let currentPage = 1;
let totalItems = 0;

async function loadItems(forceRefresh = false) {
  const keyword  = document.getElementById('search-keyword').value.trim();
  const type     = document.getElementById('filter-type').value;
  const category = document.getElementById('filter-category').value;
  const grid     = document.getElementById('items-grid');
  
  grid.innerHTML = '<p style="color:#888">Loading...</p>';

  let query = sb.from('items').select('*', { count: 'exact' }).order('created_at', { ascending: false });
  if (type)     query = query.eq('type', type);
  if (category) query = query.eq('category', category);
  if (keyword)  query = query.or(`title.ilike.%${keyword}%,description.ilike.%${keyword}%,location.ilike.%${keyword}%`);

  const from = (currentPage - 1) * ITEMS_PER_PAGE;
  const to = from + ITEMS_PER_PAGE - 1;
  query = query.range(from, to);

  const { data, error, count } = await query;
  totalItems = count || 0;

  if (error || !data.length) { 
    grid.innerHTML = '<p style="color:#888">No items found.</p>'; 
    updatePagination();
    return; 
  }
  
  grid.innerHTML = data.map(itemCard).join('');
  updatePagination();
}

function refreshItems() {
  currentPage = 1;
  loadItems(true);
}

function updatePagination() {
  const totalPages = Math.ceil(totalItems / ITEMS_PER_PAGE);
  const paginationEl = document.getElementById('pagination');
  if (!paginationEl) return;

  if (totalPages <= 1) {
    paginationEl.innerHTML = '';
    return;
  }

  let html = '<div class="pagination">';
  if (currentPage > 1) {
    html += `<button onclick="changePage(${currentPage - 1})">Previous</button>`;
  }
  html += `<span>Page ${currentPage} of ${totalPages}</span>`;
  if (currentPage < totalPages) {
    html += `<button onclick="changePage(${currentPage + 1})">Next</button>`;
  }
  html += '</div>';
  paginationEl.innerHTML = html;
}

function changePage(page) {
  currentPage = page;
  loadItems();
  window.scrollTo({ top: 0, behavior: 'smooth' });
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
  const btn = event.target;
  
  setButtonLoading(btn, true);
  
  const { error } = await sb.from('claims').insert({
    item_id: itemId,
    claimed_by: currentUser.id,
    claimer_name: currentUser.user_metadata?.full_name || currentUser.email,
    claimer_email: currentUser.email,
    message,
    status: 'pending'
  });
  
  setButtonLoading(btn, false);
  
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
  loadItems(true);
}

// ─── Stats ────────────────────────────────────────────────────────────────────
async function loadStats(forceRefresh = false) {
  const { data } = await sb.from('items').select('type, status');
  if (!data) return;
  
  const stats = {
    lost: data.filter(i => i.type === 'lost').length,
    found: data.filter(i => i.type === 'found').length,
    claimed: data.filter(i => i.status === 'claimed').length
  };
  
  displayStats(stats);
}

function displayStats(stats) {
  document.getElementById('homeStats').innerHTML = `
    <div class="stat-card"><div class="num">${stats.lost}</div><div class="label">Lost Items</div></div>
    <div class="stat-card"><div class="num">${stats.found}</div><div class="label">Found Items</div></div>
    <div class="stat-card"><div class="num">${stats.claimed}</div><div class="label">Reunited</div></div>
  `;
}

// ─── Admin ────────────────────────────────────────────────────────────────────
async function adminTab(tab) {
  console.log('=== ADMIN TAB DEBUG ===');
  console.log('1. Tab requested:', tab);
  console.log('2. Current user:', currentUser);
  console.log('3. Is admin?', isAdmin(currentUser));
  
  // Check if user is admin
  if (!currentUser || !isAdmin(currentUser)) {
    console.error('4. Access denied - not admin');
    alert('Access denied. Admin only.');
    showPage('home');
    return;
  }
  
  console.log('4. Admin access granted');
  
  const content = document.getElementById('admin-content');
  content.innerHTML = '<p style="color:#aaa">Loading...</p>';
  const { data: { session } } = await sb.auth.getSession();
  const token = session?.access_token;
  
  console.log('5. Session token:', token ? 'Present' : 'Missing');

  if (tab === 'users') {
    console.log('6. Loading users...');
    const res  = await fetch(`${ADMIN_API}/admin/users`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    const data = await res.json();
    console.log('7. Users response:', { ok: res.ok, status: res.status, data });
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
    console.log('6. Loading items...');
    // Force fresh data by adding timestamp to bypass any caching
    const { data, error } = await sb
      .from('items')
      .select('*')
      .order('created_at', { ascending: false });
    
    console.log('7. Items query result:', { 
      dataCount: data?.length, 
      error: error,
      firstItem: data?.[0]
    });
    
    if (error) {
      console.error('8. Error loading items:', error);
      content.innerHTML = `<p style="color:red">Error loading items: ${error.message}</p>`;
      return;
    }
    
    if (!data || data.length === 0) {
      console.log('8. No items found');
      content.innerHTML = `<p style="color:#aaa">No items found.</p>`;
      return;
    }
    
    console.log('8. Rendering', data.length, 'items');
    content.innerHTML = `<table class="admin-table">
      <thead><tr><th>Title</th><th>Type</th><th>Status</th><th>Posted By</th><th>Action</th></tr></thead>
      <tbody>${data.map(i => `
        <tr>
          <td>${esc(i.title)}</td><td>${i.type}</td><td>${i.status}</td>
          <td>${esc(i.poster_name)}</td>
          <td><button onclick="adminDeleteItem('${i.id}')">Delete</button></td>
        </tr>`).join('')}
      </tbody></table>`;
    console.log('9. Items rendered successfully');
  }

  if (tab === 'claims') {
    console.log('6. Loading claims...');
    const { data } = await sb.from('claims').select('*');
    console.log('7. Claims loaded:', data?.length);
    content.innerHTML = `<table class="admin-table">
      <thead><tr><th>Item ID</th><th>Claimed By</th><th>Status</th><th>Message</th></tr></thead>
      <tbody>${(data||[]).map(c => `
        <tr>
          <td>${c.item_id}</td><td>${esc(c.claimer_name)}</td>
          <td>${c.status}</td><td>${esc(c.message||'-')}</td>
        </tr>`).join('')}
      </tbody></table>`;
  }
  
  console.log('=== END ADMIN TAB DEBUG ===');
}

async function adminDeleteUser(id) {
  if (!confirm('Delete this user and all their data?')) return;
  
  const btn = event.target;
  const originalText = btn.textContent;
  btn.textContent = 'Deleting...';
  btn.disabled = true;
  
  const { data: { session } } = await sb.auth.getSession();
  const res = await fetch(`${ADMIN_API}/admin/users/${id}`, {
    method: 'DELETE',
    headers: { 'Authorization': `Bearer ${session?.access_token}` }
  });
  
  if (res.ok) {
    // Show success message
    const row = btn.closest('tr');
    row.style.backgroundColor = '#d4edda';
    row.innerHTML = '<td colspan="5" style="text-align:center; color:#155724; padding:15px;">✓ User deleted successfully</td>';
    
    // Refresh after 1 second
    setTimeout(() => {
      adminTab('users');
    }, 1000);
  } else {
    alert('Failed to delete user');
    btn.textContent = originalText;
    btn.disabled = false;
  }
}

async function adminDeleteItem(id) {
  console.log('=== DELETE ITEM DEBUG ===');
  console.log('1. Item ID to delete:', id);
  console.log('2. Current user:', currentUser);
  console.log('3. User metadata:', currentUser?.user_metadata);
  console.log('4. Is admin?', isAdmin(currentUser));
  
  if (!confirm('Delete this item?')) {
    console.log('5. User cancelled deletion');
    return;
  }
  
  const btn = event.target;
  const originalText = btn.textContent;
  btn.textContent = 'Deleting...';
  btn.disabled = true;
  
  try {
    console.log('6. Attempting to delete item...');
    
    // Delete the item
    const { data, error } = await sb.from('items').delete().eq('id', id).select();
    
    console.log('7. Delete response - data:', data);
    console.log('8. Delete response - error:', error);
    
    if (error) {
      console.error('9. Delete failed with error:', error);
      throw new Error(error.message);
    }
    
    console.log('10. Item deleted successfully!');
    
    // Show success message in the row
    const row = btn.closest('tr');
    row.style.backgroundColor = '#d4edda';
    row.innerHTML = '<td colspan="5" style="text-align:center; color:#155724; padding:15px;">✓ Item deleted successfully - Refreshing...</td>';
    
    // Force refresh after a short delay
    setTimeout(async () => {
      console.log('11. Refreshing admin panel...');
      // Reload the items tab with fresh data
      const content = document.getElementById('admin-content');
      content.innerHTML = '<p style="color:#aaa">Reloading...</p>';
      await adminTab('items');
      console.log('12. Admin panel refreshed');
    }, 500);
    
  } catch (error) {
    console.error('13. Delete error caught:', error);
    console.error('14. Error details:', {
      message: error.message,
      code: error.code,
      details: error.details,
      hint: error.hint
    });
    alert('Failed to delete item: ' + error.message);
    btn.textContent = originalText;
    btn.disabled = false;
  }
  
  console.log('=== END DELETE DEBUG ===');
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function setMsg(el, text, success = false) {
  el.textContent = text;
  el.className = 'msg' + (success ? ' success' : '');
}
function esc(str) {
  return String(str||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// Loading state management
function setButtonLoading(button, isLoading) {
  if (isLoading) {
    button.disabled = true;
    button.dataset.originalText = button.innerHTML;
    button.innerHTML = `
      <svg class="spinner" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="12" cy="12" r="10" opacity="0.25"/>
        <path d="M12 2a10 10 0 0 1 10 10" opacity="0.75"/>
      </svg>
      Loading...
    `;
    button.classList.add('loading');
  } else {
    button.disabled = false;
    button.innerHTML = button.dataset.originalText || button.innerHTML;
    button.classList.remove('loading');
  }
}

// ─── Init ─────────────────────────────────────────────────────────────────────
initSupabase().then(() => {
  sb.auth.getSession().then(({ data }) => {
    if (data.session) { 
      currentUser = data.session.user;
    }
    updateNav();
    loadStats();
    
    // Show tour on first visit
    if (!localStorage.getItem('tourCompleted')) {
      setTimeout(() => {
        const shouldShowTour = confirm('Welcome to Campus Lost & Found! Would you like a quick tour?');
        if (shouldShowTour) {
          startTour();
        }
      }, 1000);
    }
  });

  sb.auth.onAuthStateChange((event, session) => {
    currentUser = session?.user || null;
    updateNav();
  });
});

// ─── Product Tour ─────────────────────────────────────────────────────────────
function startTour() {
  const driver = window.driver.js.driver;
  
  const driverObj = driver({
    showProgress: true,
    showButtons: ['next', 'previous', 'close'],
    steps: [
      {
        element: '.logo',
        popover: {
          title: 'Welcome! 👋',
          description: 'This is Campus Lost & Found - a platform to report and find lost items on campus.',
          side: "bottom",
          align: 'start'
        }
      },
      {
        element: '#page-home .hero',
        popover: {
          title: 'Home Page',
          description: 'See statistics about lost, found, and reunited items. Start your journey here!',
          side: "bottom"
        }
      },
      {
        element: 'a[onclick="showPage(\'browse\')"]',
        popover: {
          title: 'Browse Items',
          description: 'View all lost and found items. Use filters to search by type, category, or keywords.',
          side: "bottom"
        }
      },
      {
        element: '#postLink',
        popover: {
          title: 'Post an Item',
          description: 'Lost something? Found something? Post it here with details and images.',
          side: "bottom"
        }
      },
      {
        element: '#registerLink',
        popover: {
          title: 'Create Account',
          description: 'Register to post items, claim lost items, and track your submissions.',
          side: "bottom"
        }
      },
      {
        element: '#loginLink',
        popover: {
          title: 'Login',
          description: 'Already have an account? Login here to access all features.',
          side: "bottom"
        }
      },
      {
        popover: {
          title: 'You\'re All Set! 🎉',
          description: 'Click the ? button in the navbar anytime to replay this tour. Happy finding!',
        }
      }
    ],
    onDestroyStarted: () => {
      localStorage.setItem('tourCompleted', 'true');
      driverObj.destroy();
    }
  });

  driverObj.drive();
}
