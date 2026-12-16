/*
 * audiovolta.com: the home page's few moving parts.
 * - The headline lights word by word, once, the way the app's read-along lights a sentence.
 * - The read-along card plays three real lines from the app (app/src/helloClips.ts: the engine's own audio and word
 *   timings) and lights each word as it is spoken.
 * - Each voice plays the preview the app plays (app/assets/voice-samples).
 * - The film plays with sound only when asked.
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

  /* The read-along card. Timings are [start, end] in seconds for each word of `text` split on spaces. */
  var CLIPS = [
    {
      src: 'media/clips/oz-melt.m4a', voice: 'Juniper', voiceKey: 'juniper', book: 'The Wonderful Wizard of Oz',
      text: '“See what you have done!” she screamed. “In a minute I shall melt away.”',
      words: [[0, 0.43], [0.43, 0.63], [0.63, 0.79], [0.79, 0.99], [0.99, 1.83], [1.83, 2.07], [2.07, 3.15], [3.15, 3.27], [3.27, 3.39], [3.39, 3.67], [3.67, 3.91], [3.91, 4.19], [4.19, 4.59], [4.59, 5.08]],
      length: 5.34
    },
    {
      src: 'media/clips/ti-jim.m4a', voice: 'Rowan', voiceKey: 'rowan', book: 'Treasure Island',
      text: '“Jim,” he whispered, “take that, and stand by for trouble.”',
      words: [[0, 0.63], [0.63, 0.75], [0.75, 1.43], [1.43, 1.63], [1.63, 1.95], [1.95, 2.31], [2.31, 2.67], [2.67, 2.91], [2.91, 3.07], [3.07, 3.48]],
      length: 3.73
    },
    {
      src: 'media/clips/oz-witch-laugh.m4a', voice: 'Juniper', voiceKey: 'juniper', book: 'The Wonderful Wizard of Oz',
      text: '“I shall keep it, just the same,” said the Witch, laughing at her, “and someday I shall get the other one from you, too.”',
      words: [[0, 1.05], [1.05, 1.29], [1.29, 1.57], [1.57, 1.89], [1.89, 2.13], [2.13, 2.33], [2.33, 3.01], [3.01, 3.25], [3.25, 3.37], [3.37, 3.89], [3.89, 4.21], [4.21, 4.41], [4.41, 5.01], [5.01, 5.25], [5.25, 5.81], [5.81, 6.09], [6.09, 6.29], [6.29, 6.45], [6.45, 6.65], [6.65, 6.97], [6.97, 7.21], [7.21, 7.45], [7.45, 7.65], [7.65, 8.15]],
      length: 8.41
    }
  ];

  var reader = document.querySelector('[data-reader]');
  if (reader) {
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
    var lines = CLIPS.map(function (clip) {
      var p = document.createElement('p');
      p.className = 'reader__line';
      var spans = clip.text.split(' ').map(function (w, n, all) {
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
    var spans = lines[0].spans;

    function render(i) {
      var clip = CLIPS[i];
      lines.forEach(function (line, n) {
        if (n === i) line.el.removeAttribute('aria-hidden'); else line.el.setAttribute('aria-hidden', 'true');
        line.spans.forEach(function (s) { s.classList.remove('is-read', 'is-now'); });
      });
      spans = lines[i].spans;
      bookEl.textContent = clip.book;
      voiceEl.textContent = clip.voice;
      dotEl.textContent = clip.voice.charAt(0);
      dotEl.setAttribute('data-voice', clip.voiceKey);
      fill.style.transform = 'scaleX(0)';
      timeEl.textContent = clock(clip.length);
      playBtn.setAttribute('aria-label', 'Play the sample: ' + clip.voice + ' reading ' + clip.book);
    }

    function paint() {
      var clip = CLIPS[current];
      var t = audio.currentTime;
      clip.words.forEach(function (span, n) {
        var el = spans[n];
        if (!el) return;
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

    var readerPlayer = {
      stop: function () { if (!audio.paused) audio.pause(); }
    };
    players.push(readerPlayer);

    function start() {
      var clip = CLIPS[current];
      if (!audio.src || audio.src.indexOf(clip.src) === -1) audio.src = clip.src;
      if (audio.ended || audio.currentTime >= clip.length - 0.05) audio.currentTime = 0;
      claim(readerPlayer);
      setPlaying(true);
      playBtn.setAttribute('aria-busy', 'true');
      var p = audio.play();
      if (p && p.catch) p.catch(function () { setPlaying(false); });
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
      spans.forEach(function (el) { el.classList.remove('is-now'); el.classList.add('is-read'); });
      fill.style.transform = 'scaleX(1)';
      timeEl.textContent = clock(CLIPS[current].length);
    });

    picks.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var i = Number(btn.getAttribute('data-clip'));
        picks.forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
        var wasPlaying = !audio.paused;
        audio.pause();
        current = i;
        audio.src = CLIPS[i].src;
        render(i);
        if (wasPlaying) start();
      });
    });

    render(0);

    var heroPlay = document.querySelector('[data-hero-play]');
    if (heroPlay) {
      heroPlay.addEventListener('click', function () {
        var rect = reader.getBoundingClientRect();
        if (rect.top < 0 || rect.bottom > window.innerHeight) {
          reader.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
        }
        if (audio.paused) start();
        playBtn.focus({ preventScroll: true });
      });
    }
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
        sample.src = 'media/voices/' + btn.getAttribute('data-sample') + '.m4a';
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

  /* Hero film: the people shots play silently behind the headline. Upright phones get the upright cut. It never
     starts with reduced motion, and it pauses whenever the hero is off screen, so it costs nothing while reading. */
  var heroVideo = document.querySelector('[data-hero-video]');
  if (heroVideo) {
    var tall = window.matchMedia('(max-aspect-ratio: 4/5)').matches;
    heroVideo.poster = heroVideo.getAttribute(tall ? 'data-tall-poster' : 'data-wide-poster');
    if (!reduceMotion) {
      heroVideo.src = heroVideo.getAttribute(tall ? 'data-tall' : 'data-wide');
      heroVideo.preload = 'auto';
      var heroOn = function (on) {
        if (on) { var p = heroVideo.play(); if (p && p.catch) p.catch(function () {}); } else heroVideo.pause();
      };
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (entries) { heroOn(entries[0].isIntersecting); }, { threshold: 0.05 }).observe(heroVideo);
      } else {
        heroOn(true);
      }
    }
  }

  /* "Watch the film" brings the explainer into view and starts it with sound, as the film's own button does. */
  var watch = document.querySelector('[data-watch]');
  if (watch && filmPlay) {
    watch.addEventListener('click', function () {
      film.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
      filmPlay.click();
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
