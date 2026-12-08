// Resizing or moving a box until it touches a guide shows a pink snap line; that line (and the blue ruler guides) must not make the
// work area grow scroll bars, which would shift the page under the mouse.
const { run } = require('./harness');

run(async (t, check) => {
  await t.ready();
  const size = () => t.js(`(() => { const w = document.getElementById('workspace');
    return { sw: w.scrollWidth, cw: w.clientWidth, sh: w.scrollHeight, ch: w.clientHeight, lines: document.querySelectorAll('#overlay .snapline').length }; })()`);
  const before = await size();

  // a ruler guide down the page and one across it
  await t.js(`(() => { const S = window.__bohpumApp.state; S.doc.guides.v.push(S.doc.pageW / 3); S.doc.guides.h.push(S.doc.pageH / 3);
    window.__bohpumApp.cmd('toggle-guides'); window.__bohpumApp.cmd('toggle-guides'); })()`);
  await t.sleep(200);
  const guides = await size();
  check('Ruler guides do not make the work area scroll', guides.sw === before.sw && guides.sh === before.sh, { before, guides });

  // a frame that moves when dragged from its middle (not a text box, where a click types)
  const sel = await t.js(`(() => { const el = [...document.querySelectorAll('#page-holder .kcontent > .kobj')].find(el => !el.classList.contains('typein') && !el.classList.contains('locked') && (() => {
      const b = el.getBoundingClientRect(); return b.width > 4 && el.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)); })());
    return el ? '#page-holder .kcontent > .kobj[data-id="' + el.dataset.id + '"]' : null; })()`);
  check('The page has a frame to move', !!sel, sel);
  if (!sel) return;

  // press at c and drag slowly; at each step note the snap lines and the scroll size
  const slowDrag = async (c, steps) => {
    t.wc.sendInputEvent({ type: 'mouseMove', x: c.x, y: c.y }); await t.sleep(100);
    t.wc.sendInputEvent({ type: 'mouseDown', x: c.x, y: c.y, button: 'left', clickCount: 1 });
    let snapped = 0; const grew = [];
    for (let i = 1; i <= steps; i++) {
      t.wc.sendInputEvent({ type: 'mouseMove', x: c.x + i * 4, y: c.y + i * 3, modifiers: ['leftButtonDown'] }); await t.sleep(30);
      const s = await size();
      if (s.lines) snapped++;
      if (s.sw !== before.sw || s.sh !== before.sh) grew.push({ i, ...s });
    }
    t.wc.sendInputEvent({ type: 'mouseUp', x: c.x + steps * 4, y: c.y + steps * 3, button: 'left', clickCount: 1 }); await t.sleep(250);
    return { snapped, grew };
  };

  // resize it by its bottom-right handle until its corner touches the guides
  await t.click(sel);
  const handle = '#overlay .handle[data-h="se"]';
  const hc = await t.center(handle);
  check('The frame shows its bottom-right size handle', !!hc, hc);
  if (hc) {
    const r = await slowDrag(hc, 40);
    check('A snap line showed while resizing', r.snapped > 0, r);
    check('The work area did not grow scroll bars while resizing', r.grew.length === 0, r.grew.slice(0, 3));
  }
  await t.key('Z', ['control']);

  // move it slowly across the page
  const m = await slowDrag(await t.center(sel), 60);
  check('A snap line showed while moving', m.snapped > 0, m);
  check('The work area did not grow scroll bars while moving', m.grew.length === 0, m.grew.slice(0, 3));
});
