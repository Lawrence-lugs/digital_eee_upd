// Only accept height updates from one of this page's own simulator iframes.
(() => {
  if (window.introComputingEmbedsReady) return;
  window.introComputingEmbedsReady = true;
  window.addEventListener('message', event => {
    if (event.origin !== location.origin || event.data?.type !== 'intro-computing:resize') return;
    const frame = [...document.querySelectorAll('iframe.computing-interactive')]
      .find(candidate => candidate.contentWindow === event.source);
    const height = event.data.height;
    if (frame && Number.isFinite(height) && height > 0) {
      frame.style.height = Math.min(3000, Math.max(280, height)) + 'px';
    }
  });
  for (const frame of document.querySelectorAll('iframe.computing-interactive')) {
    const measure = () => {
      // Same-origin fallback if the first resize message arrived before this script.
      try {
        const main = frame.contentDocument?.querySelector('main');
        if (main) frame.style.height = Math.min(3000, Math.max(280, Math.ceil(main.getBoundingClientRect().height) + 2)) + 'px';
      } catch { /* Cross-origin embeds retain their specified fallback height. */ }
    };
    frame.addEventListener('load', measure);
    measure();
  }

  // Promote the existing dialog to the top layer. Reparenting the iframe would
  // restart the exercise and discard the student's current working state.
  for (const lab of document.querySelectorAll('dialog.chapter-lab')) {
    const frame = lab.querySelector('iframe');
    const expand = lab.querySelector('button');
    const restore = () => {
      lab.open = true;
      expand.textContent = 'Expand';
      expand.focus({preventScroll:true});
    };
    expand.hidden = false;
    expand.onclick = () => {
      if (lab.matches(':modal')) {
        lab.close();
        restore();
      } else {
        lab.close();
        lab.showModal();
        expand.textContent = 'Back to chapter';
      }
    };
    lab.addEventListener('cancel', event => {
      event.preventDefault();
      lab.close();
      restore();
    });

    // The site publishes the same standalone trainers at its root. Keep the
    // trainer controls while removing duplicate course banners.
    const fit = () => {
      const doc = frame.contentDocument;
      if (!doc?.body || doc.URL === 'about:blank' || doc.getElementById('course-fit')) return;
      const style = doc.createElement('style');
      style.id = 'course-fit';
      style.textContent = `
        body > header.masthead {display:none}
        header.simulator-banner {padding:10px 14px}
        .simulator-banner .banner-copy {display:none}
        header.simulator-banner:not(:has(.banner-controls)) {display:none}
        header.simulator-banner .banner-wrap {padding:0;gap:6px}
        header.simulator-banner .banner-controls {width:auto}
        body > main:has(.practice-settings) {padding:12px}
        .practice-settings {padding:12px;gap:10px;margin-bottom:12px}
        .practice-layout {gap:12px}
        .practice-layout > .card {padding:clamp(10px,2vw,20px)}
        @media(max-width:900px){
          .practice-layout {grid-template-columns:minmax(0,1fr)}
          .practice-right-column {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))}
          .practice-settings [data-mode] {padding:7px}
        }
        @media(max-width:480px){
          #tutorialToolbar .subtabs {flex-wrap:wrap;justify-content:center}
          #tutorialToolbar .subtabs button {white-space:normal;flex:1;min-width:72px}
          body > main:has(.practice-settings) {padding:5px}
          .practice-settings {padding:8px}
          .practice-settings [data-mode] {padding:6px;font-size:12px}
        }`;
      doc.head.append(style);
      // Start with the task described in this chapter. Leave the normal
      // standalone defaults and the learner's subsequent choices alone.
      const presets = {
        'number_systems_simulator.html': {bits:'4'},
        'boolean_algebra_simulator.html': {difficulty:'2', exercise:'table-to-expression'},
        'mux_decoder_simulator.html': {level:'2'},
        'flipflops_registers_simulator.html': {exercise:'gate'}
      };
      const preset = presets[doc.location.pathname.split('/').pop()];
      if (preset) {
        for (const [id, value] of Object.entries(preset)) {
          const input = doc.getElementById(id);
          if (input && input.value !== value) {
            input.value = value;
            input.dispatchEvent(new Event('change', {bubbles:true}));
          }
        }
      }
      doc.defaultView.dispatchEvent(new Event('resize'));
    };
    frame.addEventListener('load', fit);
    fit();
  }
})();
