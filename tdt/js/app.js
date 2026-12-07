// TDT Lledoner - Channel Browser & Buffered HLS Video Player

const M3U_REMOTE_URL = 'https://www.tdtchannels.com/lists/tv.m3u';
const JSON_REMOTE_URL = 'https://www.tdtchannels.com/lists/tv.json';
const ATRESMEDIA_JSON_URL = 'https://raw.githubusercontent.com/scomunas/lg_apps/main/tdt/atresmedia.json';
const ATRESMEDIA_LOCAL_FALLBACK = 'atresmedia.json';
const M3U_LOCAL_FALLBACK = 'channels.m3u';
const GRID_COLUMNS = 4;
const DEVMODE_TOKEN = localStorage.getItem('lg_dev_token') || '90fe5a1bc20e3ed101e71123277b323ba03556eefca79db32b5d8ccca5558972';

// =========================================
// PLAYLIST STORAGE HELPERS
// =========================================
const DEFAULT_PLAYLIST = { id: 'default', name: 'TDT Channels M3U (por defecto)', url: M3U_REMOTE_URL, format: 'm3u', isDefault: true };
const DEFAULT_JSON_PLAYLIST = { id: 'default_json', name: 'TDT Channels JSON (con enlaces web)', url: JSON_REMOTE_URL, format: 'json', isDefault: true };
const DEFAULT_ATRESMEDIA_PLAYLIST = { id: 'default_atresmedia', name: 'Atresmedia Web (GitHub)', url: ATRESMEDIA_JSON_URL, format: 'json', isDefault: true };
const DEFAULT_PLAYLISTS = [DEFAULT_PLAYLIST, DEFAULT_JSON_PLAYLIST, DEFAULT_ATRESMEDIA_PLAYLIST];

function getPlaylists() {
  try {
    const stored = localStorage.getItem('tdt_playlists');
    if (stored) {
      const list = JSON.parse(stored);
      if (Array.isArray(list) && list.length > 0) {
        // Ensure all default playlists exist when upgrading from older versions
        const merged = [...list];
        if (!merged.some(p => p.id === DEFAULT_PLAYLIST.id)) {
          merged.unshift(DEFAULT_PLAYLIST);
        }
        if (!merged.some(p => p.id === DEFAULT_JSON_PLAYLIST.id)) {
          const defIdx = merged.findIndex(p => p.id === DEFAULT_PLAYLIST.id);
          merged.splice(defIdx + 1, 0, DEFAULT_JSON_PLAYLIST);
        }
        if (!merged.some(p => p.id === DEFAULT_ATRESMEDIA_PLAYLIST.id)) {
          const jsonIdx = merged.findIndex(p => p.id === DEFAULT_JSON_PLAYLIST.id);
          merged.splice(jsonIdx + 1, 0, DEFAULT_ATRESMEDIA_PLAYLIST);
        }
        return merged;
      }
    }
  } catch (e) {}
  return [...DEFAULT_PLAYLISTS];
}

function savePlaylists(list) {
  try {
    localStorage.setItem('tdt_playlists', JSON.stringify(list));
  } catch (e) {}
}

function getActivePlaylistId() {
  return localStorage.getItem('tdt_active_playlist') || 'default';
}

function setActivePlaylistId(id) {
  localStorage.setItem('tdt_active_playlist', id);
}

function getActivePlaylist() {
  const id = getActivePlaylistId();
  const playlists = getPlaylists();
  return playlists.find(p => p.id === id) || playlists[0] || DEFAULT_PLAYLIST;
}

document.addEventListener('DOMContentLoaded', () => {
  // Initialize History state for webOS remote Back button handling
  try {
    window.history.replaceState({ view: 'home' }, 'Home');
  } catch (e) {}

  // DOM Elements - Main App
  const appView = document.getElementById('app-view');
  const clockEl = document.getElementById('clock');
  const channelCountEl = document.getElementById('channel-count');
  const categoriesBarEl = document.getElementById('categories-bar');
  const categoriesScrollWrapper = document.getElementById('categories-scroll-wrapper');
  const btnCatPrev = document.getElementById('btn-cat-prev');
  const btnCatNext = document.getElementById('btn-cat-next');
  const channelsGridEl = document.getElementById('channels-grid');
  const loadingOverlay = document.getElementById('loading-state');
  const loadingTitle = document.getElementById('loading-title');
  const loadingSub = document.getElementById('loading-sub');

  // DOM Elements - Search
  const btnFind = document.getElementById('btn-find');
  const searchBox = document.getElementById('search-box');
  const searchInput = document.getElementById('search-input');
  const btnSearchClear = document.getElementById('btn-search-clear');
  const btnSearchClose = document.getElementById('btn-search-close');

  // DOM Elements - Config
  const btnConfig = document.getElementById('btn-config');
  const configModal = document.getElementById('config-modal');
  const configPlaylistList = document.getElementById('config-playlist-list');
  const configNewName = document.getElementById('config-new-name');
  const configNewUrl = document.getElementById('config-new-url');
  const btnConfigAdd = document.getElementById('btn-config-add');
  const btnConfigClose = document.getElementById('btn-config-close');

  // DOM Elements - DevMode
  const btnDevMode = document.getElementById('btn-devmode');
  const devmodeDot = document.getElementById('devmode-dot');
  const devmodeText = document.getElementById('devmode-text');
  const devmodeModal = document.getElementById('devmode-modal');
  const modalDevTime = document.getElementById('modal-dev-time');
  const btnDevRenew = document.getElementById('btn-dev-renew');
  const btnDevClose = document.getElementById('btn-dev-close');

  // DOM Elements - Player
  const playerView = document.getElementById('player-view');
  const videoEl = document.getElementById('tv-video');
  const playerBufferingEl = document.getElementById('player-buffering');
  const bufferingTextEl = document.getElementById('buffering-text');
  const playerErrorEl = document.getElementById('player-error');
  const errorMessageEl = document.getElementById('error-message');
  const playerControlsEl = document.getElementById('player-controls');
  const playerClockEl = document.getElementById('player-clock');
  const playerChannelLogo = document.getElementById('player-channel-logo');
  const playerChannelName = document.getElementById('player-channel-name');
  const playerCategory = document.getElementById('player-category');
  const bufferTextEl = document.getElementById('buffer-text');

  // Player Buttons
  const btnPlayerBack = document.getElementById('btn-player-back');
  const btnPlayerPrev = document.getElementById('btn-player-prev');
  const btnPlayerToggle = document.getElementById('btn-player-toggle');
  const btnPlayerNext = document.getElementById('btn-player-next');
  const btnPlayerMute = document.getElementById('btn-player-mute');
  const iconPlayerPlay = document.getElementById('icon-player-play');
  const labelPlayerPlay = document.getElementById('label-player-play');
  const iconPlayerMute = document.getElementById('icon-player-mute');
  const labelPlayerMute = document.getElementById('label-player-mute');

  // Error Buttons
  const btnErrorRetry = document.getElementById('btn-error-retry');
  const btnErrorNext = document.getElementById('btn-error-next');
  const btnErrorBack = document.getElementById('btn-error-back');

  // App State
  const FAVORITE_CATEGORY = 'Generalistas + Cataluña';
  let allChannels = [];
  let filteredChannels = [];
  let currentCategory = FAVORITE_CATEGORY;
  let categories = [FAVORITE_CATEGORY, 'Todos'];
  let currentFocusZone = 'grid'; // 'categories', 'grid', 'header'
  let searchQuery = '';
  let isSearchActive = false;
  let devModeRemainingHours = 1000;
  let isDevModeModalOpen = false;
  let isConfigModalOpen = false;
  let configEditingId = null; // tracks which playlist is being edited inline
  let playlistsChangedInConfig = false;

  // Player State
  let isPlayingMode = false;
  let currentChannelIndex = -1;
  let currentUrlIndex = 0;
  let hlsInstance = null;
  let controlsHideTimeout = null;
  let bufferInterval = null;

  // =========================================
  // 1. Digital Clocks
  // =========================================
  function updateClocks() {
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (clockEl) clockEl.textContent = timeStr;
    if (playerClockEl) playerClockEl.textContent = timeStr;
  }
  setInterval(updateClocks, 1000);
  updateClocks();

  // =========================================
  // 2. Filter Bar Horizontal Scroll Buttons
  // =========================================
  if (btnCatPrev) {
    btnCatPrev.addEventListener('click', () => {
      categoriesScrollWrapper.scrollBy({ left: -340, behavior: 'smooth' });
    });
  }
  if (btnCatNext) {
    btnCatNext.addEventListener('click', () => {
      categoriesScrollWrapper.scrollBy({ left: 340, behavior: 'smooth' });
    });
  }

  // =========================================
  // 3. Search Bar Functionality
  // =========================================
  function openSearch() {
    isSearchActive = true;
    btnFind.style.display = 'none';
    searchBox.style.display = 'flex';
    searchInput.focus();
  }

  function closeSearch() {
    isSearchActive = false;
    searchBox.style.display = 'none';
    btnFind.style.display = 'flex';
    if (searchQuery !== '') {
      searchQuery = '';
      searchInput.value = '';
      filterAndRenderChannels(currentCategory);
    }
    btnFind.focus();
  }

  btnFind.addEventListener('click', openSearch);
  btnSearchClose.addEventListener('click', closeSearch);

  btnSearchClear.addEventListener('click', () => {
    searchInput.value = '';
    searchQuery = '';
    performSearch('');
    searchInput.focus();
  });

  searchInput.addEventListener('input', (e) => {
    searchQuery = e.target.value.trim().toLowerCase();
    performSearch(searchQuery);
  });

  function performSearch(query) {
    if (!query) {
      filterAndRenderChannels(currentCategory);
      return;
    }

    filteredChannels = allChannels.filter(c => 
      c.name.toLowerCase().includes(query) || 
      c.group.toLowerCase().includes(query)
    );

    channelCountEl.textContent = `${filteredChannels.length} canales`;
    renderChannelCards(filteredChannels);
  }

  // =========================================
  // 4. Dev Mode Auto-Renew & Timer Controller
  // =========================================
  async function checkDevModeSession(autoRenewIfLow = true) {
    try {
      const url = `https://developer.lge.com/secure/CheckDevModeSession.dev?sessionToken=${DEVMODE_TOKEN}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      console.log('[DevMode] Check response:', data);

      if (data && data.result === 'success') {
        const timeStr = data.errorMsg; // e.g. "999:22:13"
        if (modalDevTime) modalDevTime.textContent = timeStr;
        const parts = timeStr.split(':');
        const hours = parseInt(parts[0], 10);
        devModeRemainingHours = isNaN(hours) ? 999 : hours;
        if (devmodeText) devmodeText.textContent = `Dev: ${devModeRemainingHours}h`;

        if (devmodeDot) {
          devmodeDot.className = 'devmode-dot';
          if (devModeRemainingHours <= 50) {
            devmodeDot.classList.add('danger');
          } else if (devModeRemainingHours <= 200) {
            devmodeDot.classList.add('warning');
          }
        }

        // Auto-renew if below 200 hours
        if (autoRenewIfLow && devModeRemainingHours < 200) {
          console.log('[DevMode] Session below 200h. Auto-renewing session now...');
          await renewDevModeSession();
        }
      } else {
        if (devmodeText) devmodeText.textContent = 'Dev: Activo';
      }
    } catch (err) {
      console.warn('[DevMode] Check error (using offline estimation):', err);
      if (devmodeText) devmodeText.textContent = 'Dev: Activo';
    }
  }

  async function renewDevModeSession() {
    if (btnDevRenew) btnDevRenew.textContent = 'Renovando sesión...';
    try {
      const url = `https://developer.lge.com/secure/ResetDevModeSession.dev?sessionToken=${DEVMODE_TOKEN}`;
      const res = await fetch(url);
      const data = await res.json();
      console.log('[DevMode] Reset response:', data);

      if (data && data.result === 'success') {
        if (btnDevRenew) btnDevRenew.textContent = '✓ Renovado a 1000h';
        setTimeout(() => {
          if (btnDevRenew) btnDevRenew.textContent = 'Renovar ahora a 1000h';
        }, 3000);
        await checkDevModeSession(false);
      } else {
        if (btnDevRenew) btnDevRenew.textContent = 'Error al renovar';
      }
    } catch (err) {
      console.error('[DevMode] Renew failed:', err);
      if (btnDevRenew) btnDevRenew.textContent = 'Error de conexión';
    }
  }

  function openDevModeModal() {
    isDevModeModalOpen = true;
    devmodeModal.style.display = 'flex';
    btnDevRenew.focus();
    checkDevModeSession(false);
  }

  function closeDevModeModal() {
    isDevModeModalOpen = false;
    devmodeModal.style.display = 'none';
    btnDevMode.focus();
  }

  if (btnDevMode) btnDevMode.addEventListener('click', openDevModeModal);
  if (btnDevClose) btnDevClose.addEventListener('click', closeDevModeModal);
  if (btnDevRenew) btnDevRenew.addEventListener('click', renewDevModeSession);

  // =========================================
  // CONFIG / PLAYLIST MANAGER
  // =========================================
  function openConfigModal() {
    isConfigModalOpen = true;
    configEditingId = null;
    playlistsChangedInConfig = false;
    configNewName.value = '';
    configNewUrl.value = '';
    configModal.style.display = 'flex';
    renderConfigPlaylists();
    // Focus first row btn or add button
    setTimeout(() => {
      const firstBtn = configPlaylistList.querySelector('.config-row-btn');
      if (firstBtn) firstBtn.focus();
      else btnConfigAdd.focus();
    }, 60);
  }

  function closeConfigModal() {
    isConfigModalOpen = false;
    configEditingId = null;
    configModal.style.display = 'none';
    if (playlistsChangedInConfig) {
      playlistsChangedInConfig = false;
      loadChannels();
    } else {
      btnConfig.focus();
    }
  }

  function renderConfigPlaylists() {
    configPlaylistList.innerHTML = '';
    const playlists = getPlaylists();

    playlists.forEach((pl) => {
      const isEnabled = pl.enabled !== false;
      const row = document.createElement('div');
      row.className = `config-playlist-row${isEnabled ? ' active-playlist' : ''}`;
      row.setAttribute('data-playlist-id', pl.id);

      const isJson = pl.format === 'json' || /\.json(\?|$)/i.test(pl.url);
      row.innerHTML = `
        <div class="config-playlist-info">
          <div class="config-playlist-name">
            ${isEnabled ? '<span class="config-playlist-active-star">✓</span>' : ''}
            ${escapeHtml(pl.name)}
            <span class="config-playlist-type">${isJson ? 'JSON' : 'M3U'}</span>
          </div>
          <div class="config-playlist-url">${escapeHtml(pl.url)}</div>
        </div>
        <div class="config-row-actions">
          <button class="config-row-btn load-btn focusable" data-action="toggle" data-id="${pl.id}" tabindex="0">${isEnabled ? '✓ Activa' : '○ Inactiva'}</button>
          ${!pl.isDefault ? `<button class="config-row-btn edit-btn focusable" data-action="edit" data-id="${pl.id}" tabindex="0">✏ Editar</button>` : ''}
          ${!pl.isDefault ? `<button class="config-row-btn delete-btn focusable" data-action="delete" data-id="${pl.id}" tabindex="0">🗑 Borrar</button>` : ''}
        </div>
      `;

      row.querySelectorAll('[data-action]').forEach(btn => {
        btn.addEventListener('click', () => handlePlaylistRowAction(btn.getAttribute('data-action'), btn.getAttribute('data-id')));
      });

      configPlaylistList.appendChild(row);
    });
  }

  function handlePlaylistRowAction(action, id) {
    const playlists = getPlaylists();
    const idx = playlists.findIndex(p => p.id === id);
    if (idx === -1) return;

    if (action === 'toggle') {
      const currentlyEnabled = playlists[idx].enabled !== false;
      const enabledCount = playlists.filter(p => p.enabled !== false).length;
      if (currentlyEnabled && enabledCount <= 1) return; // keep at least one active
      playlists[idx].enabled = !currentlyEnabled;
      savePlaylists(playlists);
      playlistsChangedInConfig = true;
      renderConfigPlaylists();
      setTimeout(() => {
        const btn = configPlaylistList.querySelector(`[data-action="toggle"][data-id="${id}"]`);
        if (btn) btn.focus();
      }, 40);
    } else if (action === 'delete') {
      if (playlists[idx].isDefault) return;
      playlists.splice(idx, 1);
      savePlaylists(playlists);
      playlistsChangedInConfig = true;
      renderConfigPlaylists();
      // Focus first available button
      setTimeout(() => {
        const firstBtn = configPlaylistList.querySelector('.config-row-btn');
        if (firstBtn) firstBtn.focus(); else btnConfigAdd.focus();
      }, 60);
    } else if (action === 'edit') {
      configEditingId = id;
      configNewName.value = playlists[idx].name;
      configNewUrl.value = playlists[idx].url;
      configNewName.focus();
    }
  }

  function addOrSavePlaylist() {
    const name = configNewName.value.trim();
    const url = configNewUrl.value.trim();
    if (!name || !url) {
      configNewName.focus();
      return;
    }

    const playlists = getPlaylists();

    if (configEditingId) {
      const idx = playlists.findIndex(p => p.id === configEditingId);
      if (idx !== -1) {
        playlists[idx].name = name;
        playlists[idx].url = url;
        savePlaylists(playlists);
        playlistsChangedInConfig = true;
        configEditingId = null;
        configNewName.value = '';
        configNewUrl.value = '';
        renderConfigPlaylists();
      }
    } else {
      const newId = 'pl_' + Date.now();
      playlists.push({ id: newId, name, url, enabled: true, isDefault: false });
      savePlaylists(playlists);
      playlistsChangedInConfig = true;
      configNewName.value = '';
      configNewUrl.value = '';
      renderConfigPlaylists();
      // Focus the new row's toggle button
      setTimeout(() => {
        const rows = configPlaylistList.querySelectorAll('.config-playlist-row');
        const lastRow = rows[rows.length - 1];
        if (lastRow) {
          const loadBtn = lastRow.querySelector('.config-row-btn');
          if (loadBtn) loadBtn.focus();
        }
      }, 60);
    }
  }

  function escapeHtml(str) {
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  if (btnConfig) btnConfig.addEventListener('click', openConfigModal);
  if (btnConfigClose) btnConfigClose.addEventListener('click', closeConfigModal);
  if (btnConfigAdd) btnConfigAdd.addEventListener('click', addOrSavePlaylist);

  // =========================================
  // 5. Load & Parse M3U / JSON (All Enabled Lists)
  // =========================================
  async function fetchPlaylistChannels(playlist) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    try {
      const response = await fetch(playlist.url, { signal: controller.signal });
      clearTimeout(timeoutId);
      if (!response.ok) throw new Error(`HTTP error ${response.status}`);

      const rawText = await response.text();
      const trimmed = rawText.trim();
      const isJson = playlist.format === 'json' || trimmed.startsWith('{') || trimmed.startsWith('[');
      console.log('Loaded channels from:', playlist.url);
      return isJson ? parseJSONPlaylist(trimmed) : parseM3U(rawText);
    } catch (err) {
      clearTimeout(timeoutId);
      console.warn('Failed to fetch playlist:', playlist.url, err);
      if (playlist.id === DEFAULT_ATRESMEDIA_PLAYLIST.id) {
        try {
          const localRes = await fetch(ATRESMEDIA_LOCAL_FALLBACK);
          if (localRes.ok) {
            return parseJSONPlaylist(await localRes.text());
          }
        } catch (localErr) {
          console.warn('Failed to load local Atresmedia fallback:', localErr);
        }
      }
      return [];
    }
  }

  function mergeChannelLists(lists) {
    const mergedMap = new Map();
    lists.forEach(channels => {
      channels.forEach(ch => {
        const key = `${(ch.group || 'General').trim()}_${(ch.name || '').trim().toLowerCase()}`;
        if (mergedMap.has(key)) {
          const existing = mergedMap.get(key);
          (ch.urls || []).forEach(u => {
            if (!existing.urls.includes(u)) existing.urls.push(u);
          });
          if (!existing.logo && ch.logo) existing.logo = ch.logo;
          if (!existing.webUrl && ch.webUrl) existing.webUrl = ch.webUrl;
        } else {
          mergedMap.set(key, {
            name: ch.name,
            logo: ch.logo || '',
            group: ch.group || 'General',
            urls: [...(ch.urls || [])],
            webUrl: ch.webUrl || ''
          });
        }
      });
    });
    return Array.from(mergedMap.values());
  }

  async function loadChannels() {
    const playlists = getPlaylists();
    const enabled = playlists.filter(p => p.enabled !== false);
    const targets = enabled.length > 0 ? enabled : playlists;

    showLoading('Cargando listas...', `Descargando ${targets.length} lista(s) configurada(s)`);

    const results = await Promise.all(targets.map(fetchPlaylistChannels));
    let merged = mergeChannelLists(results);

    if (merged.length === 0) {
      console.warn('All remote playlists failed or returned 0 channels, loading bundled local fallback.');
      showLoading('Cargando canales TDT...', 'Cargando lista local de respaldo');
      try {
        const localRes = await fetch(M3U_LOCAL_FALLBACK);
        const localText = await localRes.text();
        merged = parseM3U(localText);
      } catch (localErr) {
        console.error('Failed to load local fallback:', localErr);
      }
    }

    if (merged.length === 0) {
      showLoading('Error', 'No se pudo cargar ninguna lista de canales.');
      return;
    }

    allChannels = merged;
    extractCategories();
    renderCategories();
    filterAndRenderChannels(FAVORITE_CATEGORY);

    // Check dev mode session on launch
    checkDevModeSession(true);
  }

  function parseJSONPlaylist(text) {
    const channelsMap = new Map();
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      console.error('Invalid JSON playlist:', e);
      return [];
    }

    const addChannel = (name, group, logo, urls, webUrl) => {
      const cleanName = (name || 'Canal').trim();
      const cleanGroup = (group || 'General').trim();
      const cleanLogo = (logo || '').trim();
      const cleanWeb = (webUrl || '').trim();
      const cleanUrls = (urls || []).filter(Boolean);
      if (cleanUrls.length === 0 && !cleanWeb) return;

      const key = `${cleanGroup}_${cleanName.toLowerCase()}`;
      if (channelsMap.has(key)) {
        const existing = channelsMap.get(key);
        cleanUrls.forEach(u => {
          if (!existing.urls.includes(u)) existing.urls.push(u);
        });
        if (!existing.webUrl && cleanWeb) existing.webUrl = cleanWeb;
      } else {
        channelsMap.set(key, {
          name: cleanName,
          logo: cleanLogo,
          group: cleanGroup,
          urls: cleanUrls,
          webUrl: cleanWeb
        });
      }
    };

    if (data && Array.isArray(data.countries)) {
      data.countries.forEach(country => {
        (country.ambits || []).forEach(ambit => {
          const group = ambit.name || 'General';
          (ambit.channels || []).forEach(ch => {
            const urls = (ch.options || [])
              .filter(o => o && o.url && (!o.format || o.format === 'm3u8' || o.format === 'mp4'))
              .map(o => o.url.trim());
            addChannel(ch.name, group, ch.logo, urls, ch.web);
          });
        });
      });
    } else {
      const list = Array.isArray(data) ? data : (Array.isArray(data && data.channels) ? data.channels : []);
      list.forEach(ch => {
        if (!ch) return;
        const urls = Array.isArray(ch.urls) ? ch.urls : (ch.url ? [ch.url] : []);
        addChannel(ch.name, ch.group, ch.logo, urls, ch.web || ch.webUrl);
      });
    }

    return Array.from(channelsMap.values());
  }

  function parseM3U(text) {
    const lines = text.split(/\r?\n/);
    const channelsMap = new Map();
    let currentMetadata = null;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      if (line.startsWith('#EXTINF:')) {
        const logoMatch = line.match(/tvg-logo="([^"]*)"/);
        const nameMatch = line.match(/tvg-name="([^"]*)"/);
        const groupMatch = line.match(/group-title="([^"]*)"/);
        const titleMatch = line.match(/,(.+)$/);

        const displayName = (nameMatch && nameMatch[1]) || (titleMatch && titleMatch[1]) || 'Canal';
        const logo = (logoMatch && logoMatch[1]) || '';
        const group = (groupMatch && groupMatch[1]) || 'General';

        currentMetadata = {
          name: displayName.trim(),
          logo: logo.trim(),
          group: group.trim()
        };
      } else if (line.startsWith('http://') || line.startsWith('https://')) {
        if (currentMetadata) {
          const key = `${currentMetadata.group}_${currentMetadata.name.toLowerCase()}`;
          if (channelsMap.has(key)) {
            channelsMap.get(key).urls.push(line);
          } else {
            channelsMap.set(key, {
              ...currentMetadata,
              urls: [line]
            });
          }
          currentMetadata = null;
        }
      }
    }

    return Array.from(channelsMap.values());
  }

  function extractCategories() {
    const groupSet = new Set();
    allChannels.forEach(c => {
      if (c.group) groupSet.add(c.group);
    });

    const priority = ['Generalistas', 'Cataluña', 'Informativos', 'Deportivos', 'Autonómicos', 'Infantiles'];
    const otherGroups = Array.from(groupSet).filter(g => !priority.includes(g)).sort();
    const ordered = priority.filter(g => groupSet.has(g)).concat(otherGroups);

    categories = [FAVORITE_CATEGORY, 'Todos', ...ordered];
  }

  // =========================================
  // 6. Render Categories Bar
  // =========================================
  function renderCategories() {
    categoriesBarEl.innerHTML = '';
    categories.forEach((cat) => {
      const pill = document.createElement('button');
      pill.className = `cat-pill focusable ${cat === currentCategory ? 'active' : ''}`;
      pill.textContent = cat;
      pill.setAttribute('data-category', cat);
      pill.setAttribute('tabindex', '0');

      pill.addEventListener('click', () => {
        if (searchQuery !== '') {
          searchQuery = '';
          searchInput.value = '';
          if (isSearchActive) closeSearch();
        }
        filterAndRenderChannels(cat);
      });

      pill.addEventListener('focus', () => {
        currentFocusZone = 'categories';
        pill.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      });

      categoriesBarEl.appendChild(pill);
    });
  }

  // =========================================
  // 7. Loading Overlay Helpers
  // =========================================
  function showLoading(title, sub) {
    if (loadingTitle) loadingTitle.textContent = title;
    if (loadingSub) loadingSub.textContent = sub;
    loadingOverlay.style.display = 'flex';
  }

  function hideLoading() {
    loadingOverlay.style.display = 'none';
  }

  // =========================================
  // 8. Filter & Render Channels
  // =========================================
  function filterAndRenderChannels(category) {
    currentCategory = category;
    showLoading(`Cargando ${category}...`, 'Preparando canales');

    document.querySelectorAll('.cat-pill').forEach(pill => {
      const isActive = pill.getAttribute('data-category') === category;
      pill.classList.toggle('active', isActive);
      if (isActive) {
        pill.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }
    });

    if (category === FAVORITE_CATEGORY) {
      filteredChannels = allChannels.filter(c => c.group === 'Generalistas' || c.group === 'Cataluña');
    } else if (category === 'Todos') {
      filteredChannels = allChannels;
    } else {
      filteredChannels = allChannels.filter(c => c.group === category);
    }

    channelCountEl.textContent = `${filteredChannels.length} canales`;

    setTimeout(() => {
      renderChannelCards(filteredChannels);
      hideLoading();

      if (currentFocusZone === 'grid' && !isPlayingMode) {
        const firstCard = channelsGridEl.querySelector('.channel-card');
        if (firstCard) firstCard.focus();
      }
    }, 40);
  }

  function renderChannelCards(channelsList) {
    channelsGridEl.innerHTML = '';
    const fragment = document.createDocumentFragment();

    if (channelsList.length === 0) {
      const emptyMsg = document.createElement('div');
      emptyMsg.style.cssText = 'grid-column: 1 / -1; text-align: center; padding: 60px; font-size: 28px; color: var(--text-secondary);';
      emptyMsg.textContent = 'No se encontraron canales que coincidan con la búsqueda.';
      channelsGridEl.appendChild(emptyMsg);
      return;
    }

    channelsList.forEach((channel, idx) => {
      const card = document.createElement('div');
      card.className = 'channel-card focusable';
      card.setAttribute('tabindex', '0');
      card.setAttribute('data-index', idx);

      const monogram = channel.name.substring(0, 3).toUpperCase();
      const isWebOnly = (!channel.urls || channel.urls.length === 0) && !!channel.webUrl;

      card.innerHTML = `
        <div class="channel-logo-wrap">
          ${channel.logo 
            ? `<img class="channel-logo" src="${channel.logo}" alt="${escapeHtml(channel.name)}" onerror="this.style.display='none'; this.nextElementSibling.style.display='block';">
                 <span class="channel-logo-placeholder" style="display:none;">${monogram}</span>`
              : `<span class="channel-logo-placeholder">${monogram}</span>`
            }
        </div>
        <div class="channel-info">
          <div class="channel-name">${escapeHtml(channel.name)}</div>
          <div class="channel-group-row">
            <div class="channel-group-tag">${escapeHtml(channel.group)}</div>
            ${isWebOnly ? '<span class="channel-web-badge">WEB</span>' : ''}
          </div>
        </div>
      `;

      card.addEventListener('click', () => {
        openChannelPlayer(idx);
      });

      card.addEventListener('focus', () => {
        currentFocusZone = 'grid';
        card.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
      });

      fragment.appendChild(card);
    });

    channelsGridEl.appendChild(fragment);
  }

  // =========================================
  // 9. VIDEO PLAYER & BUFFERED HLS CONTROLLER
  // =========================================
  function openInLGBrowser(url) {
    if (window.webOS && window.webOS.service && window.webOS.service.request) {
      window.webOS.service.request('luna://com.webos.applicationManager', {
        method: 'launch',
        parameters: { id: 'com.webos.app.browser', params: { target: url } },
        onFailure: () => window.open(url, '_blank')
      });
      return;
    }
    if (window.PalmServiceBridge) {
      try {
        const bridge = new PalmServiceBridge();
        bridge.call(
          'luna://com.webos.applicationManager/launch',
          JSON.stringify({ id: 'com.webos.app.browser', params: { target: url } })
        );
        return;
      } catch (e) {
        console.warn('PalmServiceBridge launch failed:', e);
      }
    }
    window.open(url, '_blank');
  }

  function openChannelPlayer(channelIndex) {
    if (channelIndex < 0 || channelIndex >= filteredChannels.length) return;

    const channel = filteredChannels[channelIndex];
    if ((!channel.urls || channel.urls.length === 0) && channel.webUrl) {
      openInLGBrowser(channel.webUrl);
      return;
    }

    currentChannelIndex = channelIndex;
    currentUrlIndex = 0;
    isPlayingMode = true;

    try {
      window.history.pushState({ view: 'player' }, 'Player');
    } catch (e) {}

    appView.style.display = 'none';
    playerView.style.display = 'block';

    playerChannelName.textContent = channel.name;
    playerCategory.textContent = channel.group;

    if (channel.logo) {
      playerChannelLogo.src = channel.logo;
      playerChannelLogo.style.display = 'block';
    } else {
      playerChannelLogo.style.display = 'none';
    }

    showPlayerControls();
    btnPlayerToggle.focus();

    playCurrentStream();
  }

  function playCurrentStream() {
    stopCurrentStream();
    playerErrorEl.style.display = 'none';
    showBuffering('Conectando y precargando buffer...');

    const channel = filteredChannels[currentChannelIndex];
    if (!channel || !channel.urls || !channel.urls[currentUrlIndex]) {
      showPlayerError('No hay URL de stream disponible para este canal');
      return;
    }

    const streamUrl = channel.urls[currentUrlIndex];
    console.log(`[Player] Playing ${channel.name} (URL ${currentUrlIndex + 1}/${channel.urls.length}):`, streamUrl);

    const HLS_CONFIG = {
      enableWorker: true,
      lowLatencyMode: false,
      backBufferLength: 60,
      maxBufferLength: 30,
      maxMaxBufferLength: 60,
      maxBufferSize: 60 * 1000 * 1000,
      liveSyncDurationCount: 3,
      liveMaxLatencyDurationCount: 10,
      maxBufferHole: 0.5,
      manifestLoadingTimeOut: 14000,
      manifestLoadingMaxRetry: 4,
      levelLoadingTimeOut: 14000,
      levelLoadingMaxRetry: 4,
      fragLoadingTimeOut: 18000,
      fragLoadingMaxRetry: 5,
    };

    if (window.Hls && Hls.isSupported()) {
      hlsInstance = new Hls(HLS_CONFIG);
      hlsInstance.loadSource(streamUrl);
      hlsInstance.attachMedia(videoEl);

      hlsInstance.on(Hls.Events.MANIFEST_PARSED, () => {
        console.log('[Player] HLS Manifest parsed. Starting buffered playback.');
        videoEl.play().catch(e => console.warn('AutoPlay deferred:', e));
      });

      hlsInstance.on(Hls.Events.BUFFER_APPENDED, () => {
        updateBufferStatus();
      });

      hlsInstance.on(Hls.Events.ERROR, (event, data) => {
        console.warn('[Player] Hls.js error:', data.type, data.details, data.fatal);
        if (data.fatal) {
          switch (data.type) {
            case Hls.ErrorTypes.NETWORK_ERROR:
              if (currentUrlIndex + 1 < channel.urls.length) {
                currentUrlIndex++;
                console.log(`[Player] Switching to alternative mirror URL (${currentUrlIndex + 1}/${channel.urls.length})`);
                playCurrentStream();
              } else {
                hlsInstance.startLoad();
              }
              break;
            case Hls.ErrorTypes.MEDIA_ERROR:
              hlsInstance.recoverMediaError();
              break;
            default:
              tryNativePlayback(streamUrl);
              break;
          }
        }
      });
    } else {
      tryNativePlayback(streamUrl);
    }

    startBufferMonitoring();
  }

  function tryNativePlayback(url) {
    stopCurrentStream();
    videoEl.src = url;
    videoEl.load();
    videoEl.play().catch(e => {
      console.warn('[Player] Native play error:', e);
      handlePlaybackFailure();
    });
  }

  function handlePlaybackFailure() {
    const channel = filteredChannels[currentChannelIndex];
    if (channel && currentUrlIndex + 1 < channel.urls.length) {
      currentUrlIndex++;
      playCurrentStream();
    } else {
      hideBuffering();
      showPlayerError('Error de señal o emisión no disponible en este momento');
    }
  }

  function stopCurrentStream() {
    if (hlsInstance) {
      try {
        hlsInstance.destroy();
      } catch (e) {}
      hlsInstance = null;
    }
    videoEl.pause();
    videoEl.removeAttribute('src');
    videoEl.load();
    stopBufferMonitoring();
  }

  function closePlayer(popHistory = true) {
    if (!isPlayingMode) return;
    isPlayingMode = false;

    stopCurrentStream();
    playerView.style.display = 'none';
    appView.style.display = 'flex';

    if (popHistory) {
      try {
        if (window.history.state && window.history.state.view === 'player') {
          window.history.back();
        }
      } catch (e) {}
    }

    setTimeout(() => {
      const activeCard = channelsGridEl.querySelector(`[data-index="${currentChannelIndex}"]`) ||
                         channelsGridEl.querySelector('.channel-card');
      if (activeCard) {
        activeCard.focus();
        activeCard.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
      }
    }, 60);
  }

  window.addEventListener('popstate', (e) => {
    if (isPlayingMode) {
      closePlayer(false);
    }
  });

  // =========================================
  // 10. Buffering & Status Monitoring
  // =========================================
  function showBuffering(text) {
    if (bufferingTextEl) bufferingTextEl.textContent = text;
    playerBufferingEl.style.display = 'flex';
  }

  function hideBuffering() {
    playerBufferingEl.style.display = 'none';
  }

  function showPlayerError(msg) {
    errorMessageEl.textContent = msg;
    playerErrorEl.style.display = 'flex';
    btnErrorRetry.focus();
  }

  function startBufferMonitoring() {
    stopBufferMonitoring();
    bufferInterval = setInterval(updateBufferStatus, 1000);
  }

  function stopBufferMonitoring() {
    if (bufferInterval) {
      clearInterval(bufferInterval);
      bufferInterval = null;
    }
  }

  function updateBufferStatus() {
    if (!videoEl || !videoEl.buffered.length) {
      bufferTextEl.textContent = 'Buffer: 0s';
      return;
    }

    const currentTime = videoEl.currentTime;
    let bufferedForward = 0;
    for (let i = 0; i < videoEl.buffered.length; i++) {
      if (videoEl.buffered.start(i) <= currentTime && currentTime <= videoEl.buffered.end(i)) {
        bufferedForward = videoEl.buffered.end(i) - currentTime;
        break;
      }
    }

    const rounded = Math.round(bufferedForward);
    bufferTextEl.textContent = `Buffer: ${rounded}s`;

    if (rounded >= 2 && !videoEl.paused) {
      hideBuffering();
    }
  }

  videoEl.addEventListener('playing', () => {
    hideBuffering();
    iconPlayerPlay.textContent = '⏸';
    labelPlayerPlay.textContent = 'Pausar';
  });

  videoEl.addEventListener('pause', () => {
    iconPlayerPlay.textContent = '▶';
    labelPlayerPlay.textContent = 'Reproducir';
  });

  videoEl.addEventListener('waiting', () => {
    showBuffering('Rellenando buffer...');
  });

  videoEl.addEventListener('canplay', () => {
    hideBuffering();
  });

  // =========================================
  // 11. Player Controls & Auto-Hide
  // =========================================
  function showPlayerControls() {
    playerControlsEl.classList.remove('hidden');
    resetControlsTimer();
  }

  function hidePlayerControls() {
    playerControlsEl.classList.add('hidden');
  }

  function resetControlsTimer() {
    if (controlsHideTimeout) clearTimeout(controlsHideTimeout);
    controlsHideTimeout = setTimeout(() => {
      if (!videoEl.paused && playerErrorEl.style.display !== 'flex') {
        hidePlayerControls();
      }
    }, 5000);
  }

  btnPlayerBack.addEventListener('click', () => closePlayer(true));

  btnPlayerToggle.addEventListener('click', () => {
    if (videoEl.paused) {
      videoEl.play();
    } else {
      videoEl.pause();
    }
    resetControlsTimer();
  });

  function findAdjacentStreamIndex(step) {
    const len = filteredChannels.length;
    for (let offset = 1; offset <= len; offset++) {
      const idx = (currentChannelIndex + step * offset + len) % len;
      const ch = filteredChannels[idx];
      if (ch && ch.urls && ch.urls.length > 0) return idx;
    }
    return currentChannelIndex;
  }

  btnPlayerPrev.addEventListener('click', () => {
    openChannelPlayer(findAdjacentStreamIndex(-1));
  });

  btnPlayerNext.addEventListener('click', () => {
    openChannelPlayer(findAdjacentStreamIndex(1));
  });

  btnPlayerMute.addEventListener('click', () => {
    videoEl.muted = !videoEl.muted;
    if (videoEl.muted) {
      iconPlayerMute.textContent = '🔇';
      labelPlayerMute.textContent = 'Silenciado';
    } else {
      iconPlayerMute.textContent = '🔊';
      labelPlayerMute.textContent = 'Sonido';
    }
    resetControlsTimer();
  });

  btnErrorRetry.addEventListener('click', () => {
    playCurrentStream();
  });

  btnErrorNext.addEventListener('click', () => {
    btnPlayerNext.click();
  });

  btnErrorBack.addEventListener('click', () => closePlayer(true));

  playerView.addEventListener('mousemove', () => {
    if (isPlayingMode) showPlayerControls();
  });

  function isBackKey(e) {
    return (
      e.keyCode === 461 ||
      e.keyCode === 27 ||
      e.keyCode === 8 ||
      e.keyCode === 10009 ||
      e.key === 'Back' ||
      e.key === 'GoBack' ||
      e.key === 'Escape'
    );
  }

  window.addEventListener('keyup', (e) => {
    if (isBackKey(e)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  // =========================================
  // 12. TV REMOTE CONTROL NAVIGATION
  // =========================================
  window.addEventListener('keydown', (e) => {
    const keyCode = e.keyCode;

    // ----------------------------------------
    // BACK BUTTON PRESSED
    // ----------------------------------------
    if (isBackKey(e)) {
      e.preventDefault();
      e.stopPropagation();

      if (isDevModeModalOpen) {
        closeDevModeModal();
        return;
      }

      if (isConfigModalOpen) {
        closeConfigModal();
        return;
      }

      if (isPlayingMode) {
        closePlayer(true);
        return;
      }

      if (isSearchActive) {
        closeSearch();
        return;
      }

      if (searchQuery !== '' || currentCategory !== FAVORITE_CATEGORY) {
        searchQuery = '';
        searchInput.value = '';
        filterAndRenderChannels(FAVORITE_CATEGORY);
        const allPill = categoriesBarEl.querySelector('[data-category="Todos"]');
        if (allPill) allPill.focus();
      } else {
        if (window.webOS && window.webOS.platformBack) {
          window.webOS.platformBack();
        } else if (window.close) {
          window.close();
        }
      }
      return;
    }

    // ----------------------------------------
    // IN DEVMODE MODAL
    // ----------------------------------------
    if (isDevModeModalOpen) {
      if (keyCode === 37) { // Left
        btnDevRenew.focus();
        e.preventDefault();
        return;
      }
      if (keyCode === 39) { // Right
        btnDevClose.focus();
        e.preventDefault();
        return;
      }
      if (keyCode === 13) { // OK
        if (document.activeElement) document.activeElement.click();
        e.preventDefault();
        return;
      }
      return;
    }

    // ----------------------------------------
    // IN CONFIG MODAL
    // ----------------------------------------
    if (isConfigModalOpen) {
      const configFocusables = Array.from(configModal.querySelectorAll(
        '.config-row-btn[tabindex="0"], .config-input, #btn-config-add, #btn-config-close'
      ));
      const cfIdx = configFocusables.indexOf(document.activeElement);

      if (keyCode === 40) { // Down
        const next = configFocusables[cfIdx + 1];
        if (next) next.focus();
        e.preventDefault();
        return;
      }
      if (keyCode === 38) { // Up
        const prev = configFocusables[cfIdx - 1];
        if (prev) prev.focus();
        e.preventDefault();
        return;
      }
      if (keyCode === 37) { // Left — navigate between row buttons
        const prev = configFocusables[cfIdx - 1];
        if (prev && prev.classList.contains('config-row-btn')) { prev.focus(); e.preventDefault(); }
        return;
      }
      if (keyCode === 39) { // Right — navigate between row buttons
        const next = configFocusables[cfIdx + 1];
        if (next && next.classList.contains('config-row-btn')) { next.focus(); e.preventDefault(); }
        return;
      }
      if (keyCode === 13) { // OK
        const focused = document.activeElement;
        if (focused && focused !== configNewName && focused !== configNewUrl) {
          focused.click();
          e.preventDefault();
        }
        return;
      }
      return;
    }

    // ----------------------------------------
    // A) IN PLAYER MODE
    // ----------------------------------------
    if (isPlayingMode) {
      showPlayerControls();

      if (keyCode === 415) {
        videoEl.play();
        e.preventDefault();
        return;
      }
      if (keyCode === 19) {
        videoEl.pause();
        e.preventDefault();
        return;
      }

      if (keyCode === 33 || keyCode === 427) {
        btnPlayerPrev.click();
        e.preventDefault();
        return;
      }
      if (keyCode === 34 || keyCode === 428) {
        btnPlayerNext.click();
        e.preventDefault();
        return;
      }

      const focused = document.activeElement;
      const playerControls = [btnPlayerBack, btnPlayerPrev, btnPlayerToggle, btnPlayerNext, btnPlayerMute];

      if (keyCode === 37) { // Left
        const idx = playerControls.indexOf(focused);
        if (idx > 0) playerControls[idx - 1].focus();
        e.preventDefault();
      } else if (keyCode === 39) { // Right
        const idx = playerControls.indexOf(focused);
        if (idx >= 0 && idx < playerControls.length - 1) playerControls[idx + 1].focus();
        e.preventDefault();
      } else if (keyCode === 38) { // Up
        btnPlayerBack.focus();
        e.preventDefault();
      } else if (keyCode === 40) { // Down
        btnPlayerToggle.focus();
        e.preventDefault();
      } else if (keyCode === 13) { // OK
        if (playerControlsEl.classList.contains('hidden')) {
          showPlayerControls();
        } else if (focused && typeof focused.click === 'function') {
          focused.click();
        }
        e.preventDefault();
      }
      return;
    }

    // ----------------------------------------
    // B) IN SEARCH BOX CONTROLS
    // ----------------------------------------
    const focused = document.activeElement;
    if (isSearchActive && (focused === searchInput || focused === btnSearchClear || focused === btnSearchClose)) {
      if (keyCode === 40) { // Down -> Jump to channel results
        const firstCard = channelsGridEl.querySelector('.channel-card');
        if (firstCard) {
          firstCard.focus();
        } else {
          const firstPill = categoriesBarEl.querySelector('.cat-pill');
          if (firstPill) firstPill.focus();
        }
        e.preventDefault();
        return;
      }

      if (keyCode === 37) { // Left
        if (focused === btnSearchClose) btnSearchClear.focus();
        else if (focused === btnSearchClear) searchInput.focus();
        e.preventDefault();
        return;
      }

      if (keyCode === 39) { // Right
        if (focused === searchInput) btnSearchClear.focus();
        else if (focused === btnSearchClear) btnSearchClose.focus();
        e.preventDefault();
        return;
      }

      if (keyCode === 13) { // Enter / OK
        if (focused === searchInput) {
          const firstCard = channelsGridEl.querySelector('.channel-card');
          if (firstCard) firstCard.focus();
          e.preventDefault();
        }
        return;
      }
    }

    // Focus on Find Button
    if (focused === btnFind) {
      if (keyCode === 39) { // Right -> Focus Config button
        btnConfig.focus();
        e.preventDefault();
        return;
      }
      if (keyCode === 40) { // Down -> Jump to categories
        const activePill = categoriesBarEl.querySelector('.cat-pill.active') || categoriesBarEl.querySelector('.cat-pill');
        if (activePill) activePill.focus();
        e.preventDefault();
        return;
      }
      if (keyCode === 13) { // OK -> Open search
        openSearch();
        e.preventDefault();
        return;
      }
    }

    // Focus on Config Button
    if (focused === btnConfig) {
      if (keyCode === 37) { // Left -> Focus Find button
        if (btnFind.style.display !== 'none') {
          btnFind.focus();
        } else if (searchInput) {
          searchInput.focus();
        }
        e.preventDefault();
        return;
      }
      if (keyCode === 39) { // Right -> Focus DevMode badge
        btnDevMode.focus();
        e.preventDefault();
        return;
      }
      if (keyCode === 40) { // Down -> Jump to categories
        const activePill = categoriesBarEl.querySelector('.cat-pill.active') || categoriesBarEl.querySelector('.cat-pill');
        if (activePill) activePill.focus();
        e.preventDefault();
        return;
      }
      if (keyCode === 13) { // OK -> Open Config modal
        openConfigModal();
        e.preventDefault();
        return;
      }
    }

    // Focus on DevMode Badge
    if (focused === btnDevMode) {
      if (keyCode === 37) { // Left -> Focus Config button
        btnConfig.focus();
        e.preventDefault();
        return;
      }
      if (keyCode === 40) { // Down -> Jump to categories
        const activePill = categoriesBarEl.querySelector('.cat-pill.active') || categoriesBarEl.querySelector('.cat-pill');
        if (activePill) activePill.focus();
        e.preventDefault();
        return;
      }
      if (keyCode === 13) { // OK -> Open DevMode details modal
        openDevModeModal();
        e.preventDefault();
        return;
      }
    }

    // ----------------------------------------
    // C) IN CATEGORIES BAR
    // ----------------------------------------
    if (focused && focused.classList.contains('cat-pill')) {
      currentFocusZone = 'categories';
      const pills = Array.from(categoriesBarEl.querySelectorAll('.cat-pill'));
      const idx = pills.indexOf(focused);

      if (keyCode === 37) { // Left
        if (idx > 0) {
          const prev = pills[idx - 1];
          prev.focus();
          prev.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        }
        e.preventDefault();
      } else if (keyCode === 39) { // Right
        if (idx < pills.length - 1) {
          const next = pills[idx + 1];
          next.focus();
          next.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        }
        e.preventDefault();
      } else if (keyCode === 38) { // Up -> Focus Find button or DevMode badge
        if (idx > 3 && btnDevMode) {
          btnDevMode.focus();
        } else if (btnFind.style.display !== 'none') {
          btnFind.focus();
        } else if (searchInput) {
          searchInput.focus();
        }        e.preventDefault();
      } else if (keyCode === 40) { // Down -> Jump to channel grid
        const firstCard = channelsGridEl.querySelector('.channel-card');
        if (firstCard) firstCard.focus();
        e.preventDefault();
      } else if (keyCode === 13) { // OK
        focused.click();
        e.preventDefault();
      }
      return;
    }

    // ----------------------------------------
    // D) IN CHANNELS GRID
    // ----------------------------------------
    if (focused && focused.classList.contains('channel-card')) {
      currentFocusZone = 'grid';
      const cards = Array.from(channelsGridEl.querySelectorAll('.channel-card'));
      const idx = cards.indexOf(focused);

      if (keyCode === 37) { // Left
        if (idx > 0) cards[idx - 1].focus();
        e.preventDefault();
      } else if (keyCode === 39) { // Right
        if (idx < cards.length - 1) cards[idx + 1].focus();
        e.preventDefault();
      } else if (keyCode === 38) { // Up
        if (idx >= GRID_COLUMNS) {
          cards[idx - GRID_COLUMNS].focus();
        } else {
          const activePill = categoriesBarEl.querySelector('.cat-pill.active') || categoriesBarEl.querySelector('.cat-pill');
          if (activePill) {
            activePill.focus();
            activePill.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
          }
        }
        e.preventDefault();
      } else if (keyCode === 40) { // Down
        if (idx + GRID_COLUMNS < cards.length) {
          cards[idx + GRID_COLUMNS].focus();
        }
        e.preventDefault();
      } else if (keyCode === 13) { // OK -> Open stream
        focused.click();
        e.preventDefault();
      }
      return;
    }

    const firstCard = channelsGridEl.querySelector('.channel-card');
    if (firstCard && !isPlayingMode) firstCard.focus();
  }, true);

  // Start initialization
  loadChannels();
});
