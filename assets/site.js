/*
 * audiovolta.com: the few moving parts, shared by every page.
 * - The home page's headline lights word by word, once, the way the app's read-along lights a sentence.
 * - Read-along cards play real narration from the app's engine (site/voices) and light each word as it is spoken.
 * - Recordings of the app play silently while on screen; films play with sound only when asked.
 * - The page of type and the three clocks respond to the visitor.
 * - The launch sign-up adds an address to the list, and says so only once it is saved.
 * Only one thing makes sound at a time. With reduced motion, nothing moves on its own; with no script, everything is
 * still on the page and readable.
 */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // One sound at a time: whatever starts playing stops the others.
  var players = [];
  function claim(owner) {
    players.forEach(function (p) { if (p !== owner) p.stop(); });
  }

  function clock(seconds) {
    var s = Math.max(0, Math.round(seconds));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  /* Headline: wrap each word, then light them in turn. Words the page sets in <em> (the brass italic) stay in it. */
  var display = document.querySelector('.display[data-light]');
  if (display) {
    var full = display.textContent.trim();
    var words = [];
    Array.prototype.forEach.call(display.childNodes, function (node) {
      var italic = node.nodeName === 'EM';
      node.textContent.split(/\s+/).forEach(function (w) { if (w) words.push({ w: w, italic: italic }); });
    });
    display.textContent = '';
    var said = document.createElement('span');
    said.className = 'visually-hidden';
    said.textContent = full;
    display.appendChild(said);
    words.forEach(function (item, i) {
      var span = document.createElement(item.italic ? 'em' : 'span');
      span.className = 'lw';
      span.setAttribute('aria-hidden', 'true');
      span.textContent = item.w;
      display.appendChild(span);
      if (i < words.length - 1) display.appendChild(document.createTextNode(' '));
    });
    var lit = display.querySelectorAll('.lw');
    if (reduceMotion) {
      lit.forEach(function (el) { el.classList.add('is-lit'); });
    } else {
      var step = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--stagger')) || 110;
      lit.forEach(function (el, i) {
        setTimeout(function () { el.classList.add('is-lit'); }, 350 + i * step * 3);
      });
    }
  }

  /* Read-along cards. Each names its clips (data-reader); the words and the engine's own timings, [start, end] in
     seconds for each word split on spaces, are in the page (#clips, written by build.py). */
  var clipData = document.getElementById('clips');
  var CLIPS = clipData ? JSON.parse(clipData.textContent) : {};

  function readAlong(reader) {
    var ids = reader.getAttribute('data-reader').split(',');
    var textEl = reader.querySelector('[data-reader-text]');
    var playBtn = reader.querySelector('[data-reader-play]');
    var fill = reader.querySelector('[data-reader-fill]');
    var timeEl = reader.querySelector('[data-reader-time]');
    var bookEl = reader.querySelector('[data-reader-book]');
    var voiceEl = reader.querySelector('[data-reader-voice]');
    var dotEl = reader.querySelector('[data-reader-dot]');
    var picks = reader.querySelectorAll('[data-clip]');
    var audio = new Audio();
    audio.preload = 'none';
    var current = 0;
    var frame = 0;

    // Every line is on the page at once, stacked in one cell, so the card keeps the height of the longest; only the
    // chosen one shows. Each word is its own span, lit by the clip's timings.
    textEl.textContent = '';
    var lines = ids.map(function (id) {
      var p = document.createElement('p');
      p.className = 'reader__line';
      var spans = CLIPS[id].text.split(' ').map(function (w, n, all) {
        var s = document.createElement('span');
        s.className = 'w';
        s.textContent = w;
        p.appendChild(s);
        if (n < all.length - 1) p.appendChild(document.createTextNode(' '));
        return s;
      });
      textEl.appendChild(p);
      return { el: p, spans: spans };
    });

    function render(i) {
      var clip = CLIPS[ids[i]];
      lines.forEach(function (line, n) {
        if (n === i) line.el.removeAttribute('aria-hidden'); else line.el.setAttribute('aria-hidden', 'true');
        line.spans.forEach(function (s) { s.classList.remove('is-read', 'is-now'); });
      });
      bookEl.textContent = clip.book;
      voiceEl.textContent = clip.voice;
      dotEl.textContent = clip.voice.charAt(0);
      fill.style.transform = 'scaleX(0)';
      timeEl.textContent = clock(clip.length);
      playBtn.setAttribute('aria-label', 'Play: ' + clip.voice + ' reading ' + clip.book);
    }

    function paint() {
      var clip = CLIPS[ids[current]];
      var t = audio.currentTime;
      clip.words.forEach(function (span, n) {
        var el = lines[current].spans[n];
        el.classList.toggle('is-read', t >= span[0]);
        el.classList.toggle('is-now', t >= span[0] && t < span[1]);
      });
      fill.style.transform = 'scaleX(' + Math.min(1, t / clip.length) + ')';
      timeEl.textContent = clock(clip.length - t);
      if (!audio.paused) frame = requestAnimationFrame(paint);
    }

    function setPlaying(on) {
      playBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (!on) playBtn.removeAttribute('aria-busy');
    }

    var player = { stop: function () { if (!audio.paused) audio.pause(); } };
    players.push(player);

    function start() {
      var clip = CLIPS[ids[current]];
      var src = 'media/voices/' + ids[current] + '.m4a?v=1227';
      if (!audio.src || audio.src.indexOf(src) === -1) audio.src = src;
      if (audio.ended || audio.currentTime >= clip.length - 0.05) audio.currentTime = 0;
      claim(player);
      reader.classList.add('is-reading');
      setPlaying(true);
      playBtn.setAttribute('aria-busy', 'true');
      var p = audio.play();
      if (p && p.catch) p.catch(function () { setPlaying(false); reader.classList.remove('is-reading'); });
    }

    playBtn.addEventListener('click', function () {
      if (audio.paused) start(); else audio.pause();
    });
    audio.addEventListener('playing', function () {
      playBtn.removeAttribute('aria-busy');
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(paint);
    });
    audio.addEventListener('waiting', function () { playBtn.setAttribute('aria-busy', 'true'); });
    audio.addEventListener('pause', function () { setPlaying(false); cancelAnimationFrame(frame); paint(); });
    audio.addEventListener('ended', function () {
      setPlaying(false);
      reader.classList.remove('is-reading');
      render(current);
    });

    picks.forEach(function (btn) {
      btn.addEventListener('click', function () {
        picks.forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
        var wasPlaying = !audio.paused;
        audio.pause();
        reader.classList.remove('is-reading');
        current = Number(btn.getAttribute('data-clip'));
        audio.removeAttribute('src');
        render(current);
        if (wasPlaying) start();
      });
    });

    render(0);
    return { el: reader, start: function () { if (audio.paused) start(); }, button: playBtn };
  }

  var readers = Array.prototype.map.call(document.querySelectorAll('[data-reader]'), readAlong);
  var heroPlay = document.querySelector('[data-hero-play]');
  if (heroPlay && readers.length) {
    heroPlay.addEventListener('click', function () {
      var first = readers[0];
      var rect = first.el.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight) {
        first.el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
      }
      first.start();
      first.button.focus({ preventScroll: true });
    });
  }

  /* Voice previews. */
  var voiceButtons = document.querySelectorAll('[data-sample]');
  if (voiceButtons.length) {
    var sample = new Audio();
    sample.preload = 'none';
    var active = null;
    var voicePlayer = {
      stop: function () { if (!sample.paused) sample.pause(); }
    };
    players.push(voicePlayer);

    function reset(btn) {
      if (!btn) return;
      btn.setAttribute('aria-pressed', 'false');
      btn.removeAttribute('aria-busy');
      var label = btn.querySelector('.visually-hidden');
      if (label) label.textContent = label.textContent.replace(/^Stop/, 'Play');
    }

    voiceButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (active === btn && !sample.paused) { sample.pause(); return; }
        reset(active);
        active = btn;
        claim(voicePlayer);
        sample.src = 'media/voices/' + btn.getAttribute('data-sample') + '.m4a?v=1227';
        btn.setAttribute('aria-pressed', 'true');
        btn.setAttribute('aria-busy', 'true');
        var label = btn.querySelector('.visually-hidden');
        if (label) label.textContent = label.textContent.replace(/^Play/, 'Stop');
        var p = sample.play();
        if (p && p.catch) p.catch(function () { reset(btn); });
      });
    });
    sample.addEventListener('playing', function () { if (active) active.removeAttribute('aria-busy'); });
    sample.addEventListener('pause', function () { reset(active); });
    sample.addEventListener('ended', function () { reset(active); active = null; });
  }

  /* Film: a large play button over the poster; the video's own controls take over once it starts. */
  var film = document.querySelector('[data-film]');
  var filmPlay = document.querySelector('[data-film-play]');
  if (film && filmPlay) {
    var filmPlayer = { stop: function () { if (!film.paused) film.pause(); } };
    players.push(filmPlayer);
    filmPlay.addEventListener('click', function () {
      claim(filmPlayer);
      film.controls = true;
      filmPlay.hidden = true;
      var p = film.play();
      if (p && p.catch) p.catch(function () { filmPlay.hidden = false; film.controls = false; });
      film.focus({ preventScroll: true });
    });
    film.addEventListener('play', function () { claim(filmPlayer); });
  }

  /* Silent films and recordings: they play only while on screen, never by themselves with reduced motion, and each has
     its own button to stop or start it. Pressing the button is remembered over scrolling. */
  function silent(video, holder, button, name) {
    var wanted = !reduceMotion;
    var seen = false;
    function apply() {
      if (wanted && seen) { var p = video.play(); if (p && p.catch) p.catch(function () {}); } else video.pause();
    }
    function show() {
      holder.classList.toggle('is-playing', !video.paused);
      button.setAttribute('aria-label', (video.paused ? 'Play ' : 'Pause ') + name);
    }
    video.addEventListener('play', show);
    video.addEventListener('pause', show);
    button.addEventListener('click', function () { wanted = video.paused; seen = true; apply(); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) { seen = entries[0].isIntersecting; apply(); }, { threshold: 0.2 }).observe(video);
    }
    show();
  }
  document.querySelectorAll('[data-loop]').forEach(function (d) {
    silent(d.querySelector('video'), d, d.querySelector('[data-loop-toggle]'), 'the recording');
  });

  /* Upright phones get the upright cut of the hero film. */
  var heroVideo = document.querySelector('[data-hero-video]');
  if (heroVideo) {
    var tall = window.matchMedia('(max-aspect-ratio: 4/5)').matches;
    heroVideo.poster = heroVideo.getAttribute(tall ? 'data-tall-poster' : 'data-wide-poster');
    heroVideo.src = heroVideo.getAttribute(tall ? 'data-tall' : 'data-wide');
    var heroToggle = document.querySelector('[data-hero-toggle]');
    heroToggle.hidden = false;
    silent(heroVideo, heroVideo.closest('.hero'), heroToggle, 'the background film');
  }

  /* Recordings with sound start only when asked. */
  document.querySelectorAll('[data-sound]').forEach(function (d) {
    var video = d.querySelector('video');
    var button = d.querySelector('[data-sound-play]');
    var player = { stop: function () { if (!video.paused) video.pause(); } };
    players.push(player);
    button.addEventListener('click', function () {
      if (!video.paused) { video.pause(); return; }
      claim(player);
      if (video.ended) video.currentTime = 0;
      var p = video.play();
      if (p && p.catch) p.catch(function () {});
    });
    video.addEventListener('click', function () { if (!video.paused) video.pause(); });
    ['play', 'pause', 'ended'].forEach(function (e) {
      video.addEventListener(e, function () { d.classList.toggle('is-playing', !video.paused && !video.ended); });
    });
  });

  /* The page visitors can change: font, line spacing, size. */
  document.querySelectorAll('[data-typeset]').forEach(function (form) {
    var page = form.querySelector('.typeset__page');
    var out = form.querySelector('output');
    function set() {
      page.setAttribute('data-font', form.elements.font.value);
      page.setAttribute('data-space', form.elements.space.value);
      page.style.setProperty('--size', form.elements.size.value);
      out.textContent = form.elements.size.value;
    }
    form.addEventListener('input', set);
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    set();
  });

  /* Three clocks, in real time: how much narration each has made since Start. A bar is one hour. */
  document.querySelectorAll('[data-race]').forEach(function (race) {
    var button = race.querySelector('[data-race-start]');
    var label = button.querySelector('span');
    var note = race.querySelector('[data-race-note]');
    var rows = Array.prototype.map.call(race.querySelectorAll('[data-speed]'), function (row) {
      return { speed: Number(row.getAttribute('data-speed')), bar: row.querySelector('i'), time: row.querySelector('[data-race-time]') };
    });
    var from = 0;
    var timer = 0;
    var HOUR = 3600;
    function draw(t) {
      rows.forEach(function (r) {
        var made = Math.min(HOUR, t * r.speed);
        r.bar.style.transform = 'scaleX(' + made / HOUR + ')';
        r.time.textContent = made >= HOUR ? '1:00:00' : clock(Math.floor(made));
      });
    }
    function tick() {
      var t = (performance.now() - from) / 1000;
      var end = HOUR / rows[0].speed;
      draw(Math.min(t, end));
      if (t < end) { timer = requestAnimationFrame(tick); return; }
      label.textContent = 'Run it again';
      note.textContent = 'An hour of narration in ' + end.toFixed(1) + ' seconds. In that time the iPhone 13 made ' + Math.floor(end * rows[1].speed) + ' seconds of it, and you would have heard ' + Math.floor(end) + '.';
    }
    button.addEventListener('click', function () {
      cancelAnimationFrame(timer);
      from = performance.now();
      label.textContent = 'Start over';
      note.textContent = 'Each number is the narration made so far.';
      tick();
    });
  });

  /* The menu closes when you choose a page, press Escape or tap elsewhere. */
  var menu = document.querySelector('.menu');
  if (menu) {
    document.addEventListener('click', function (e) { if (menu.open && !menu.querySelector('summary').contains(e.target)) menu.open = false; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); } });
  }

  /* "Watch the film" brings the explainer into view and starts it with sound, as the film's own button does. */
  var watch = document.querySelector('[data-watch]');
  if (watch && filmPlay) {
    watch.addEventListener('click', function () {
      film.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
      filmPlay.click();
    });
  }

  /* The launch sign-up. The address and key below are public by design (the app carries them too): all they allow here
     is adding an address through join_launch_list, never reading the list (supabase/launch_list.sql). */
  var LIST = { url: 'https://ugyjtchhujrzjppyslrb.supabase.co', key: 'sb_publishable_9hmBwOcHzI0Ze0W63Nq9_A_s2hOu6BJ' };
  var notify = document.querySelector('[data-notify]');
  if (notify) {
    var email = notify.querySelector('[name="email"]');
    var send = notify.querySelector('[type="submit"]');
    var errorEl = notify.querySelector('.notify__error');
    var done = document.querySelector('[data-notify-done]');
    var sendLabel = send.textContent;
    var showError = function (message, field) {
      errorEl.textContent = message;
      if (field) { email.setAttribute('aria-invalid', 'true'); email.focus(); } else { email.removeAttribute('aria-invalid'); }
    };
    email.addEventListener('input', function () { if (errorEl.textContent) showError(''); });
    notify.addEventListener('submit', function (event) {
      event.preventDefault();
      if (send.getAttribute('aria-busy') === 'true') return;
      var address = email.value.trim();
      if (!address) { showError('Enter your email address.', true); return; }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s.]+$/.test(address)) { showError('That address looks incomplete. It should look like name@example.com.', true); return; }
      showError('');
      var device = notify.querySelector('[name="device"]:checked').value;
      var updates = notify.querySelector('[name="updates"]').checked;
      send.setAttribute('aria-busy', 'true');
      send.textContent = 'Adding you…';
      var gaveUp = new AbortController();
      var timer = setTimeout(function () { gaveUp.abort(); }, 15000);
      fetch(LIST.url + '/rest/v1/rpc/join_launch_list', {
        method: 'POST',
        headers: { apikey: LIST.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_email: address, p_device: device, p_updates: updates }),
        signal: gaveUp.signal
      }).then(function (res) {
        if (!res.ok) throw new Error('status ' + res.status);
        notify.hidden = true;
        done.textContent = 'You’re on the list. We’ll email you '
          + (device === 'android' ? 'when the Android app is out' : 'on January 5')
          + (updates ? ', and whenever there’s an update.' : '.');
        done.focus();
      }).catch(function () {
        showError('Your address wasn’t saved. Check your connection and try again, or write to contact@audiovolta.com.');
      }).then(function () {
        clearTimeout(timer);
        send.removeAttribute('aria-busy');
        send.textContent = sendLabel;
      });
    });
  }

  /* Gentle reveals as sections arrive. */
  var reveals = document.querySelectorAll('[data-reveal]');
  if (reduceMotion || !('IntersectionObserver' in window)) {
    reveals.forEach(function (el) { el.classList.add('is-in'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveals.forEach(function (el) { io.observe(el); });
  }
})();
