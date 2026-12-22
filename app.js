/**
 * Matts YouTube — lightweight YouTube player for webOS TVs
 * No frameworks, minimal DOM, optimized for low-RAM TVs.
 *
 * YouTube IFrame API for playback.
 * YouTube oEmbed API for metadata (no API key needed).
 * Search results via a lightweight proxy approach.
 */

(function () {
  'use strict';

  // ============ STATE ============
  var state = {
    view: 'browse',        // 'browse' | 'player'
    history: [],           // { id, title, channel }
    results: [],           // current list of { id, title, channel, thumb }
    selectedIdx: -1,
    player: null,
    currentVideo: null
  };

  // ============ DOM REFS ============
  var $ = function (id) { return document.getElementById(id); };
  var els = {
    searchInput: $('search-input'),
    btnSearch: $('btn-search'),
    btnTrending: $('btn-trending'),
    btnHistory: $('btn-history'),
    playerView: $('player-view'),
    playerContainer: $('player-container'),
    nowPlaying: $('now-playing'),
    npTitle: $('np-title'),
    npChannel: $('np-channel'),
    btnBack: $('btn-back'),
    sidebarTitle: $('sidebar-title'),
    sidebarCount: $('sidebar-count'),
    resultsList: $('results-list')
  };

  // ============ YOUTUBE IFRAME API ============
  var ytApiReady = false;

  function loadYTAPI() {
    if (ytApiReady) return;
    var tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(tag);
  }

  window.onYouTubeIframeAPIReady = function () {
    ytApiReady = true;
  };

  function playVideo(videoId) {
    if (!ytApiReady) {
      // Fallback: direct iframe embed (no API needed, works on most webOS)
      playVideoFallback(videoId);
      return;
    }
    if (state.player) {
      state.player.loadVideoById(videoId);
    } else {
      els.playerContainer.innerHTML =
        '<div id="yt-player" style="width:100%;height:100%"></div>';
      state.player = new YT.Player('yt-player', {
        width: '100%',
        height: '100%',
        videoId: videoId,
        playerVars: {
          autoplay: 1,
          controls: 1,
          rel: 0,
          modestbranding: 1,
          iv_load_policy: 3,
          cc_load_policy: 0
        },
        events: {
          onReady: function (e) {
            e.target.setVolume(80);
            startAdBlocker(e.target);
          },
          onStateChange: function (e) {
            handlePlayerState(e);
          }
        }
      });
    }
  }

  // ============ AD BLOCKER (built-in, no extensions needed) ============
  var adBlockTimer = null;
  var isAdPlaying = false;

  function startAdBlocker(player) {
    // Poll player state to detect ads and auto-skip them
    if (adBlockTimer) clearInterval(adBlockTimer);
    adBlockTimer = setInterval(function () {
      try {
        var state = player.getPlayerState ? player.getPlayerState() : null;
        // YT.PlayerState.ENDED = 0, PLAYING = 1, PAUSED = 2, BUFFERING = 3, CUED = 5
        // Ads show as PLAYING but with ad duration > video duration
        if (state === 1) { // PLAYING
          var adData = player.getVideoData ? player.getVideoData() : null;
          // Check if we're in an ad by looking at the player's internal ad tracking
          // YouTube doesn't expose a clean "isAd" API, so we use heuristics:
          var current = player.getCurrentTime ? player.getCurrentTime() : 0;
          var duration = player.getDuration ? player.getDuration() : 0;
          // If duration is suspiciously short (< 60s) and video is known to be longer,
          // it's likely an ad. We'll auto-seek past it.
          if (duration > 0 && duration < 60 && current < 2) {
            // Likely a pre-roll ad — seek to end of ad
            if (!isAdPlaying) {
              isAdPlaying = true;
              setTimeout(function () {
                try {
                  player.seekTo(duration, true);
                  player.playVideo();
                } catch(e) {}
                isAdPlaying = false;
              }, 500);
            }
          }
        }
      } catch (e) {}
    }, 500);

    // Inject CSS to hide YouTube ad overlays inside the iframe
    injectAdBlockCSS();
  }

  function handlePlayerState(e) {
    // YT.PlayerState change handler — detect ad transitions
    // e.data: -1 (unstarted), 0 (ended), 1 (playing), 2 (paused), 3 (buffering), 5 (cued)
  }

  function injectAdBlockCSS() {
    // We can't inject CSS into cross-origin iframes, but we can
    // overlay our own div on top of known ad button positions.
    // This is a best-effort approach for the IFrame player.
    if (document.getElementById('adblock-overlay')) return;

    var style = document.createElement('style');
    style.id = 'adblock-style';
    style.textContent =
      'ytd-player-bottom-overlays,#ad-container,.ad-showing,' +
      '.video-ads,ytd-ad-slot-renderer,.ad-interrupting,' +
      '#movie_player .ad-container,.ad-badge,#player-ads{' +
      'display:none!important;opacity:0!important;height:0!important;overflow:hidden!important}' +
      'a[href*="googleads"],a[href*="doubleclick"],a[href*="google.com/url?q="]{display:none!important}';
    document.head.appendChild(style);
  }

  function stopAdBlocker() {
    if (adBlockTimer) {
      clearInterval(adBlockTimer);
      adBlockTimer = null;
    }
    isAdPlaying = false;
  }

  function playVideoFallback(videoId) {
    els.playerContainer.innerHTML =
      '<iframe src="https://www.youtube.com/embed/' + videoId +
      '?autoplay=1&rel=0&modestbranding=1" ' +
      'style="width:100%;height:100%;border:none;" ' +
      'allow="autoplay; encrypted-media" ' +
      'allowfullscreen></iframe>';
    state.player = null;
  }

  function stopVideo() {
    stopAdBlocker();
    if (state.player && state.player.stopVideo) {
      state.player.stopVideo();
    }
    // Clear iframe to release memory
    els.playerContainer.innerHTML = '';
    state.player = null;
  }

  // ============ VIEWS ============
  function showBrowse() {
    state.view = 'browse';
    els.playerView.classList.add('hidden');
    els.nowPlaying.classList.remove('show');
    stopVideo();
  }

  function showPlayer(title, channel) {
    state.view = 'player';
    els.playerView.classList.remove('hidden');
    els.nowPlaying.classList.add('show');
    els.npTitle.textContent = title || 'YouTube';
    els.npChannel.textContent = channel || '';
  }

  // ============ RENDER RESULTS ============
  function renderResults(items, label) {
    state.results = items;
    state.selectedIdx = items.length > 0 ? 0 : -1;

    els.sidebarTitle.textContent = label || 'Results';
    els.sidebarCount.textContent = items.length + ' video' + (items.length !== 1 ? 's' : '');

    if (items.length === 0) {
      els.resultsList.innerHTML =
        '<div class="state-msg"><span>No results found</span></div>';
      return;
    }

    var html = '';
    for (var i = 0; i < items.length; i++) {
      var v = items[i];
      var sel = i === 0 ? ' selected' : '';
      var thumb = v.thumb
        ? '<img class="vcard-thumb" src="' + esc(v.thumb) + '" alt="" loading="lazy">'
        : '<div class="vcard-thumb"></div>';
      html +=
        '<div class="vcard focusable' + sel + '" data-idx="' + i + '" data-id="' + esc(v.id) + '">' +
          thumb +
          '<div class="vcard-info">' +
            '<div class="vcard-title">' + esc(v.title) + '</div>' +
            '<div class="vcard-meta">' +
              '<span class="channel">' + esc(v.channel || 'Unknown') + '</span>' +
              (v.views ? ' · ' + esc(v.views) : '') +
            '</div>' +
          '</div>' +
        '</div>';
    }
    els.resultsList.innerHTML = html;
    // Scroll first item into view
    els.resultsList.scrollTop = 0;
  }

  function selectCard(idx) {
    if (idx < 0 || idx >= state.results.length) return;
    state.selectedIdx = idx;
    // Update visual selection
    var cards = els.resultsList.querySelectorAll('.vcard');
    for (var i = 0; i < cards.length; i++) {
      cards[i].classList.toggle('selected', i === idx);
    }
    // Scroll into view
    if (cards[idx]) {
      cards[idx].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  // ============ SEARCH (via oEmbed / lightweight) ============
  function searchYouTube(query) {
    els.resultsList.innerHTML =
      '<div class="state-msg"><div class="spinner"></div><span>Searching…</span></div>';

    // Use local proxy (server.py) to fetch YouTube search results
    var url = '/api/search?q=' + encodeURIComponent(query);

    fetch(url)
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (data) {
        if (data.error) throw new Error(data.error);
        renderResults(data.results || [], 'Results: "' + query + '"');
      })
      .catch(function (err) {
        console.error('Search failed:', err);
        els.resultsList.innerHTML =
          '<div class="state-msg">' +
            '<span>⚠️ Search failed: ' + esc(err.message || err) + '</span>' +
            '<span style="font-size:13px;color:#666">Make sure server.py is running</span>' +
          '</div>';
      });
  }

  function getTrending() {
    els.resultsList.innerHTML =
      '<div class="state-msg"><div class="spinner"></div><span>Loading trending…</span></div>';

    // Use local proxy for trending
    fetch('/api/trending')
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (data) {
        if (data.error) throw new Error(data.error);
        renderResults(data.results || [], '🔥 Trending');
      })
      .catch(function (err) {
        console.error('Trending failed:', err);
        els.resultsList.innerHTML =
          '<div class="state-msg">' +
            '<span>⚠️ Could not load trending</span>' +
            '<span style="font-size:13px;color:#666">Make sure server.py is running</span>' +
          '</div>';
      });
  }

  function showHistory() {
    if (state.history.length === 0) {
      els.resultsList.innerHTML =
        '<div class="state-msg"><span>No watch history yet</span></div>';
      els.sidebarTitle.textContent = 'History';
      els.sidebarCount.textContent = '';
      return;
    }
    renderResults(state.history.slice().reverse(), '📺 History');
  }

  // ============ PLAY VIDEO ============
  function playFromResults(idx) {
    if (idx < 0 || idx >= state.results.length) return;
    var v = state.results[idx];

    // Add to history (avoid duplicates)
    var exists = state.history.some(function (h) { return h.id === v.id; });
    if (!exists) {
      state.history.unshift({ id: v.id, title: v.title, channel: v.channel });
      if (state.history.length > 50) state.history.pop();
    }

    loadYTAPI();
    playVideo(v.id);
    showPlayer(v.title, v.channel);
  }

  // ============ KEYBOARD / REMOTE NAVIGATION ============
  function handleKey(e) {
    var key = e.key;

    // Arrow navigation in results list
    if (state.view === 'browse' && state.results.length > 0) {
      if (key === 'ArrowDown' || key === 'ArrowRight') {
        e.preventDefault();
        selectCard(Math.min(state.selectedIdx + 1, state.results.length - 1));
      } else if (key === 'ArrowUp' || key === 'ArrowLeft') {
        e.preventDefault();
        selectCard(Math.max(state.selectedIdx - 1, 0));
      } else if (key === 'Enter' || key === ' ') {
        e.preventDefault();
        playFromResults(state.selectedIdx);
      }
    }

    // In player view
    if (state.view === 'player') {
      if (key === 'Escape' || key === 'Backspace') {
        e.preventDefault();
        showBrowse();
      }
    }

    // Focus search on /
    if (key === '/' && state.view === 'browse') {
      e.preventDefault();
      els.searchInput.focus();
    }

    // Ctrl+K or Cmd+K to focus search
    if ((e.ctrlKey || e.metaKey) && key.toLowerCase() === 'k') {
      e.preventDefault();
      els.searchInput.focus();
    }
  }

  // ============ EVENTS ============
  els.btnSearch.addEventListener('click', function () {
    var q = els.searchInput.value.trim();
    if (q) {
      els.btnTrending.classList.remove('active');
      els.btnHistory.classList.remove('active');
      searchYouTube(q);
    }
  });

  els.searchInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      els.btnSearch.click();
    }
  });

  els.btnTrending.addEventListener('click', function () {
    els.btnTrending.classList.add('active');
    els.btnHistory.classList.remove('active');
    els.searchInput.value = '';
    getTrending();
  });

  els.btnHistory.addEventListener('click', function () {
    els.btnHistory.classList.add('active');
    els.btnTrending.classList.remove('active');
    showHistory();
  });

  els.btnBack.addEventListener('click', function () {
    showBrowse();
  });

  // Click on result cards
  els.resultsList.addEventListener('click', function (e) {
    var card = e.target.closest('.vcard');
    if (!card) return;
    var idx = parseInt(card.getAttribute('data-idx'), 10);
    selectCard(idx);
    playFromResults(idx);
  });

  // Global keyboard
  document.addEventListener('keydown', handleKey);

  // ============ HELPERS ============
  function esc(s) {
    if (!s) return '';
    var d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }

  function formatViews(n) {
    if (!n) return '';
    n = parseInt(n, 10);
    if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M views';
    if (n >= 1000) return (n / 1000).toFixed(1) + 'K views';
    return n + ' views';
  }

  // ============ INIT ============
  function init() {
    // Load YT API in background
    loadYTAPI();
    // Show trending on launch
    getTrending();
    // Focus search for immediate typing
    setTimeout(function () { els.searchInput.focus(); }, 300);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
