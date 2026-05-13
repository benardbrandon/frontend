// ============================================
// XFIND - Main JavaScript
// Connects the "Dining Area" to the "Kitchen"
// ============================================

// API Configuration
// FIX: Use relative /api path — frontend and backend are on the SAME Render server
// This means no CORS issues and no hardcoded URLs needed
// Backend is on Render, frontend is on Netlify — point to the full URL
const API_URL = window.location.hostname === 'localhost'
    ? 'http://localhost:5000/api'
    : 'https://vibex2-production.up.railway.app/api';  // Update to new Railway PostgreSQL service URL

// Store auth token
let authToken = localStorage.getItem('token') || null;
let currentUser = JSON.parse(localStorage.getItem('user') || 'null');

// ============================================
// API Helper Functions (The "Waiters")
// ============================================

async function apiRequest(endpoint, options = {}) {
    const url = `${API_URL}${endpoint}`;

    const config = {
        headers: {
            'Content-Type': 'application/json',
            ...options.headers
        },
        ...options
    };

    // Add auth token if available
    if (authToken) {
        config.headers['Authorization'] = `Bearer ${authToken}`;
    }

    // Handle body
    if (config.body && typeof config.body === 'object') {
        config.body = JSON.stringify(config.body);
    }

    try {
        const response = await fetch(url, config);
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || 'Something went wrong');
        }

        return data;
    } catch (error) {
        console.error('API Error:', error);
        showToast(error.message || 'Network error');
        throw error;
    }
}

// Auth API
const AuthAPI = {
    login: (credentials) => apiRequest('/auth/login', { method: 'POST', body: credentials }),
    register: (userData) => apiRequest('/auth/register', { method: 'POST', body: userData }),
    verifyOTP: (otp) => apiRequest('/auth/verify-otp', { method: 'POST', body: { otp } }),
    resendOTP: () => apiRequest('/auth/resend-otp', { method: 'POST' }),
    getMe: () => apiRequest('/auth/me'),
    updateProfile: (data) => apiRequest('/auth/profile', { method: 'PUT', body: data })
};

// Providers API
const ProvidersAPI = {
    getAll: (params = {}) => {
        const query = new URLSearchParams(params).toString();
        return apiRequest(`/providers?${query}`);
    },
    getById: (id) => apiRequest(`/providers/${id}`),
    getFeatured: () => apiRequest('/providers?tier=vip'),
    getOnline: () => apiRequest('/providers?is_online=true'),
    recordCall: (id) => apiRequest(`/providers/${id}/call`, { method: 'POST' }),
    toggleFavorite: (id) => apiRequest(`/providers/${id}/favorite`, { method: 'POST' })
};

// Payments API
const PaymentsAPI = {
    getStatus: () => apiRequest('/payments/status'),
    initiate: (data) => apiRequest('/payments/initiate', { method: 'POST', body: data }),
    stkPush: (data) => apiRequest('/payments/stk-push', { method: 'POST', body: data }),
    poll: (trackingId) => apiRequest(`/payments/poll/${trackingId}`),
    subscription: () => apiRequest('/providers/me/subscription'),
    verify: (orderTrackingId) => apiRequest(`/payments/verify/${orderTrackingId}`)
};

// Admin API
const AdminAPI = {
    getDashboard: () => apiRequest('/admin/dashboard'),
    getProviders: (params = {}) => {
        const query = new URLSearchParams(params).toString();
        return apiRequest(`/admin/providers?${query}`);
    },
    approveProvider: (id) => apiRequest(`/admin/providers/${id}/approve`, { method: 'PUT' }),
    rejectProvider: (id, reason) => apiRequest(`/admin/providers/${id}/reject`, {
        method: 'PUT',
        body: { reason }
    }),
    banProvider: (id, reason) => apiRequest(`/admin/providers/${id}/suspend`, {
        method: 'PUT',
        body: { reason }
    }),
    getReports: () => apiRequest('/admin/reports'),
    resolveReport: (id, data) => apiRequest(`/admin/reports/${id}/resolve`, {
        method: 'PUT',
        body: data
    })
};

// ============================================
// UI Helper Functions
// ============================================

function showToast(message, duration = 3000) {
    const toast = document.getElementById('toast');
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add('show');

    setTimeout(() => {
        toast.classList.remove('show');
    }, duration);
}

function toggleSidebar() {
    const overlay = document.getElementById('sidebarOverlay');
    overlay?.classList.add('open');
}

function closeSidebar(event) {
    if (event.target === event.currentTarget) {
        document.getElementById('sidebarOverlay')?.classList.remove('open');
    }
}

function openLocationModal() {
    document.getElementById('locationModal')?.classList.add('open');
}

function closeLocationModal(event) {
    if (!event || event.target === document.getElementById('locationModal')) {
        document.getElementById('locationModal')?.classList.remove('open');
    }
}

function selectCity(element, city) {
    document.querySelectorAll('.city-item').forEach(c => c.classList.remove('selected'));
    element.classList.add('selected');

    setTimeout(() => closeLocationModal(), 200);
    showToast(`Location set to ${city}`);

    // Reload providers with new city
    loadProviders({ city });
}

// ============================================
// Provider Loading (The "Card" Logic!)
// ============================================

let activeFilter = 'all';
let providers = [];

// Build the correct API params for each filter type
function buildFilterParams() {
    switch (activeFilter) {
        case 'female':
        case 'male':
        case 'couple':
            return { gender: activeFilter };
        case 'premium':
            return { badge: 'premium' };
        case 'new':
            return { badge: 'new' };
        case 'online':
            return { isOnline: 'true' };
        default:
            return {};
    }
}

async function loadProviders(extraParams = {}) {
    const grid = document.getElementById('profileGrid');
    if (!grid) return;

    grid.innerHTML = '<div class="spinner"></div>';

    try {
        const filterParams = buildFilterParams();
        const response = await ProvidersAPI.getAll({ ...filterParams, ...extraParams });

        providers = response.data || [];
        renderProviders();
    } catch (error) {
        grid.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">😕</div>
        <div class="empty-state-title">Failed to load</div>
        <p>Please check your connection</p>
      </div>
    `;
    }
}

function renderProviders() {
    const grid = document.getElementById('profileGrid');
    if (!grid) return;

    if (providers.length === 0) {
        grid.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">🔍</div>
        <div class="empty-state-title">No providers found</div>
        <p>Try adjusting your filters</p>
      </div>
    `;
        return;
    }

    grid.innerHTML = providers.map(provider => createCardHTML(provider)).join('');

}

function createCardHTML(provider) {
    const photoCount = provider.photos?.length || 0;
    const videoCount = provider.videos?.length || 0;
    const isPremium = provider.badge === 'premium' || provider.tier === 'vip';


    const providerId = provider.provider_profile_id || provider.id;

    // Format phone for display
    const phone = provider.phone || '';

    return `
    <div class="profile-card" onclick="viewProfile('${providerId}')">
      ${isPremium ? '<div class="premium-ribbon">' + (provider.tier === 'vip' ? 'VIP' : 'PREMIUM') + '</div>' : ''}
      
      <div class="card-header">
        <div class="media-badges">
          <span class="media-badge">📷 ${photoCount}</span>
          <span class="media-badge">🎥 ${videoCount}</span>
        </div>
      </div>
      
      <div class="card-image-wrap">
        <div class="card-image" style="background-image: url('${provider.images?.[0]?.image_base64 || provider.images?.[0]?.image_url || provider.photos?.[0]?.url || ''}')"></div>
        
        <div class="card-badges">
          ${provider.badge === 'verified' ? '<span class="badge-verified">✓ VERIFIED</span>' : ''}
          ${provider.badge === 'new' ? '<span class="badge-new">NEW</span>' : ''}
          ${provider.is_online ? '<span class="badge-online">🟢 ONLINE</span>' : ''}
        </div>
        
        <div class="card-info">
          <div class="card-name">${provider.name}</div>
          <div class="card-location">📍 ${provider.area || ''}, ${provider.city || ''}</div>
        </div>
      </div>
      
      <div class="card-phone-section">
        <div class="phone-label">Phone:</div>
        <div class="phone-number">${phone}</div>
      </div>
      
      <a href="tel:${phone.replace(/\s/g, '')}" class="call-button" onclick="event.stopPropagation(); recordCall('${providerId}')">
        📞 Call Now
      </a>
    </div>
  `;
}

// When clicking a card, go to their profile page
function viewProfile(id) {
    window.location.href = `profile.html?id=${id}`;
}

// Record that someone clicked "Call"
async function recordCall(id) {
    try {
        await ProvidersAPI.recordCall(id);
    } catch (error) {
        console.error('Failed to record call:', error);
    }
}

// Filter pills — called by onclick in HTML
function setFilter(btn, filter) {
    document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    activeFilter = filter;
    loadProviders();
}

// Read ?filter= from URL (used by sidebar links like index.html?filter=female)
function applyUrlFilter() {
    const params = new URLSearchParams(window.location.search);
    const urlFilter = params.get('filter');
    if (urlFilter) {
        activeFilter = urlFilter;
        // Highlight the matching pill if it exists
        document.querySelectorAll('.filter-pill').forEach(pill => {
            const pillFilter = pill.getAttribute('onclick')?.match(/'([^']+)'\)$/)?.[1];
            if (pillFilter === urlFilter) {
                pill.classList.add('active');
            } else {
                pill.classList.remove('active');
            }
        });
    }
}

// ============================================
// Auth State Management
// ============================================

function setAuth(token, user) {
    authToken = token;
    currentUser = user;
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
}

function clearAuth() {
    authToken = null;
    currentUser = null;
    localStorage.removeItem('token');
    localStorage.removeItem('user');
}

function isLoggedIn() {
    return !!authToken;
}

function isAdmin() {
    return currentUser?.role === 'admin';
}

function isProvider() {
    return currentUser?.role === 'provider';
}

// Show or hide sidebar links based on who is logged in
function updateNavForRole() {
    const adminLink = document.getElementById('adminLink');
    const dashboardLink = document.getElementById('providerDashboardLink');
    const myAccountLink = document.getElementById('myAccountLink');
    const loginLink = document.getElementById('loginLink');

    if (adminLink) adminLink.style.display = isAdmin() ? 'flex' : 'none';
    if (dashboardLink) dashboardLink.style.display = isProvider() ? 'flex' : 'none';
    if (myAccountLink) myAccountLink.style.display = isLoggedIn() ? 'flex' : 'none';
    if (loginLink) loginLink.style.display = isLoggedIn() ? 'none' : 'flex';
}

// Navigate to profile or login
function goToProfile() {
    if (isLoggedIn()) {
        window.location.href = 'my-profile.html';
    } else {
        window.location.href = 'auth.html';
    }
}

// Check auth on page load — verifies token is still valid
async function checkAuth() {
    if (authToken) {
        try {
            const response = await AuthAPI.getMe();
            currentUser = response.user;
            localStorage.setItem('user', JSON.stringify(currentUser));
        } catch (error) {
            // Token expired or invalid — clear it
            clearAuth();
        }
    }
    updateNavForRole();
}

// ============================================
// Initialize
// ============================================

document.addEventListener('DOMContentLoaded', () => {
    applyUrlFilter();   // Read ?filter= from URL before loading
    checkAuth();        // Verify token and show correct nav links
    loadProviders();    // Fetch real providers from database
});
