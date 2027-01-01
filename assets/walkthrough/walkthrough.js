/* Lead Central walkthrough: tap or click the video, or use the control below it. */
(function () {
  'use strict';
  var video = document.getElementById('lc-walkthrough-video');
  var button = document.getElementById('lc-walkthrough-toggle');
  if (!video || !button) return;
  var label = button.querySelector('.lc-toggle-label');
  var status = document.getElementById('lc-walkthrough-status');

  function fullscreen() {
    return document.fullscreenElement === video || document.webkitFullscreenElement === video || !!video.webkitDisplayingFullscreen;
  }
  function sync() {
    var playing = !video.paused && !video.ended;
    // Disabling native controls while stopped prevents mobile browsers from
    // drawing their own large play button over the middle of the video.
    video.controls = playing || fullscreen();
    button.hidden = false;
    button.classList.toggle('is-playing', playing);
    label.textContent = playing ? 'Pause' : video.ended ? 'Replay walkthrough' : video.currentTime > 0 ? 'Resume' : 'Play walkthrough';
  }
  function toggle() {
    if (!video.paused && !video.ended) {
      video.pause();
      sync();
      return;
    }
    if (status) status.textContent = '';
    if (video.ended) video.currentTime = 0;
    var result = video.play();
    if (result && result.catch) {
      result.catch(function (err) {
        if (err && err.name === 'AbortError') return;
        if (status) status.textContent = 'The video could not start. Please try again.';
        sync();
      });
    }
  }
  button.addEventListener('click', toggle);
  video.addEventListener('click', function (e) {
    if (video.controls) {
      var rect = video.getBoundingClientRect();
      // Leave the native control bar at the bottom to the browser.
      if (e.detail !== 0 && e.clientY >= rect.bottom - 80) return;
    }
    toggle();
  });
  ['play','playing','pause','ended','emptied'].forEach(function (name) {
    video.addEventListener(name, sync);
  });
  document.addEventListener('fullscreenchange', sync);
  video.addEventListener('webkitbeginfullscreen', sync);
  video.addEventListener('webkitendfullscreen', sync);
  video.addEventListener('keydown', function (e) {
    if (e.target === video && (e.key === 'Enter' || (!video.controls && e.key === ' '))) {
      e.preventDefault();
      toggle();
    }
  });
  sync();
})();
