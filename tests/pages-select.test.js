// Pages panel: Ctrl+click and Shift+click select several pages; dragging one of them moves them all (one undo step),
// and the right-click menu's Move, Duplicate and Delete act on all of them. A plain click goes back to one page.
const { run } = require('./harness');

run(async (t, check) => {
  await t.ready();
  for (let i = 0; i < 5; i++) await t.js('window.__bohpumApp.cmd("page-add")'); // 6 pages
  await t.js(`document.getElementById('page-list').scrollTop = 0`);
  await t.sleep(400);
  const ids0 = await t.js('window.__bohpumApp.state.doc.pages.map(p => p.id)');
  const order = async () => (await t.js('window.__bohpumApp.state.doc.pages.map(p => p.id)')).map(id => ids0.indexOf(id) + 1).join(',');
  const thumb = (n) => `#page-list .pthumb[data-page="${n - 1}"]`;
  // the highlighted places (1 = first in the list), and the page that is open
  const picked = async () => (await t.js(`[...document.querySelectorAll('#page-list .pthumb.active, #page-list .pthumb.picked')].map(x => +x.dataset.page + 1)`)).join(',');
  const open = () => t.js('window.__bohpumApp.state.page + 1');
  const at = (sel) => t.js(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); el.scrollIntoView({ block: 'nearest' }); const b = el.getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2), top: b.top, bottom: b.bottom }; })()`);
  const mouse = (type, x, y, extra = {}) => t.wc.sendInputEvent({ type, x, y, button: 'left', clickCount: 1, ...extra });
  const click = async (n, modifiers = [], button = 'left') => {
    const p = await at(thumb(n));
    mouse('mouseMove', p.x, p.y, { modifiers }); mouse('mouseDown', p.x, p.y, { modifiers, button }); mouse('mouseUp', p.x, p.y, { modifiers, button });
    await t.sleep(250);
  };
  // drag page n to just above (or, after = true, just below) page m; mid() runs before the button is let go
  const drag = async (n, m, { after = false, modifiers = [], mid } = {}) => {
    const a = await at(thumb(n)), b = await t.js(`(() => { const r = document.querySelector(${JSON.stringify(thumb(m))}).getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; })()`);
    const y = Math.round(after ? b.bottom + 6 : b.top - 6);
    mouse('mouseMove', a.x, a.y, { modifiers }); mouse('mouseDown', a.x, a.y, { modifiers });
    for (let i = 1; i <= 10; i++) { mouse('mouseMove', a.x, Math.round(a.y + (y - a.y) * i / 10), { modifiers: ['leftButtonDown', ...modifiers] }); await t.sleep(30); }
    await t.sleep(100);
    const r = mid ? await mid() : null;
    mouse('mouseUp', a.x, y, { modifiers }); await t.sleep(300);
    return r;
  };
  const menu = () => t.js(`[...document.querySelectorAll('#ctxmenu .mi')].map(m => m.querySelector('span').textContent + (m.classList.contains('dis') ? ' (off)' : ''))`);
  const choose = async (c) => { await t.js(`document.querySelector('#ctxmenu .mi[data-c="${c}"]').click()`); await t.sleep(250); };

  // ---- selecting
  await click(1);
  check('A plain click selects one page', (await picked()) === '1' && (await open()) === 1, await picked());
  await click(3, ['control']);
  check('Ctrl+click adds a page, and it opens', (await picked()) === '1,3' && (await open()) === 3, { picked: await picked(), open: await open() });
  await click(3, ['control']);
  check('Ctrl+click on it again takes it out; the page left opens', (await picked()) === '1' && (await open()) === 1, { picked: await picked(), open: await open() });
  await click(1, ['control']);
  check('The last selected page can not be taken out', (await picked()) === '1' && (await open()) === 1, await picked());
  await click(2); await click(4, ['shift']);
  check('Shift+click selects everything in between', (await picked()) === '2,3,4' && (await open()) === 4, { picked: await picked(), open: await open() });
  await click(1, ['shift']);
  check('Shift+click again starts from the same page', (await picked()) === '1,2', await picked());
  await click(4, ['control']); await click(6, ['control', 'shift']);
  check('Ctrl+Shift+click adds a run to the selection', (await picked()) === '1,2,4,5,6', await picked());
  await click(4);
  check('A plain click goes back to one page', (await picked()) === '4' && (await open()) === 4, await picked());

  // ---- moving by dragging
  await click(1); await click(3, ['control']);
  const faded = await drag(3, 5, { after: true, mid: () => t.js(`[...document.querySelectorAll('#page-list .pthumb.dragged')].map(x => +x.dataset.page + 1).join(',')`) });
  check('While dragging, every selected page is faded', faded === '1,3', faded);
  check('Dragging one selected page moves them all, in their order', (await order()) === '2,4,5,1,3,6', await order());
  check('They stay selected in their new place; the dragged page is open', (await picked()) === '4,5' && (await open()) === 5, { picked: await picked(), open: await open() });
  await t.key('z', ['control']);
  check('One Ctrl+Z puts them all back', (await order()) === '1,2,3,4,5,6', await order());

  await click(2); await click(3, ['shift']);
  const line = await drag(2, 3, { after: true, mid: () => t.js(`(() => { const l = document.querySelector('#page-list .page-drop'); return !!l && !l.hidden; })()`) });
  check('Dropped where they already are: no line, nothing moves', line === false && (await order()) === '1,2,3,4,5,6', { line, order: await order() });
  await click(2); await click(3, ['shift']);
  await drag(5, 1);
  check('Dragging a page that is not selected moves only that page', (await order()) === '5,1,2,3,4,6' && (await picked()) === '1', { order: await order(), picked: await picked() });
  await t.key('z', ['control']);
  await click(4); await drag(5, 1, { modifiers: ['control'] });
  check('With Ctrl still held, the page you drag joins the selection', (await order()) === '4,5,1,2,3,6', await order());
  await t.key('z', ['control']);

  await click(2); await click(3, ['shift']);
  await drag(3, 6, { after: true, mid: async () => { await t.js('window.__bohpumApp.cmd("undo")'); await t.sleep(100); } });
  const undone = await t.js('(() => { const p = window.__bohpumApp.state.doc.pages; return p.length === new Set(p.map(x => x.id)).size; })()');
  check('An undo in the middle of a drag: the drop changes nothing', undone && (await order()) === '1,2,3,4,5', { undone, order: await order() });
  await t.js('window.__bohpumApp.cmd("redo")'); await t.sleep(200);

  // ---- the right-click menu
  await click(2); await click(4, ['control']);
  await click(2, [], 'right');
  const m = await menu();
  check('Right-click on a selected page keeps the selection; the menu says how many', (await picked()) === '2,4' && m.includes('Duplicate 2 pages') && m.includes('Delete 2 pages'), { picked: await picked(), m });
  await choose('page-up');
  check('Move up moves each selected page up by one', (await order()) === '2,1,4,3,5,6' && (await picked()) === '1,3', { order: await order(), picked: await picked() });
  await t.js('window.__bohpumApp.cmd("page-up")'); await t.sleep(200);
  check('A selected page at the top stays there while the others move up', (await order()) === '2,4,1,3,5,6' && (await picked()) === '1,2', { order: await order(), picked: await picked() });
  await click(1, [], 'right');
  const top = await menu();
  check('With all of them at the top, Move up is off', top.includes('Move up (off)') && top.includes('Move down'), top);
  await choose('page-down');
  check('Move down moves them down by one', (await order()) === '1,2,4,3,5,6' && (await picked()) === '2,3', { order: await order(), picked: await picked() });
  await click(5, [], 'right');
  const one = await menu();
  check('Right-click on another page selects only that page', (await picked()) === '5' && one.includes('Duplicate page') && one.includes('Delete page'), { picked: await picked(), one });
  await t.js(`document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))`);

  // ---- duplicate and delete (now 1,2,4,3,5,6; page 1 is the one with objects)
  await click(1); await click(3, ['control']);
  await t.js('window.__bohpumApp.cmd("page-duplicate")'); await t.sleep(300);
  const dup = await t.js('(() => { const p = window.__bohpumApp.state.doc.pages; return { n: p.length, ids: new Set(p.map(x => x.id)).size, objs: p.map(x => x.objects.length) }; })()');
  check('Duplicate copies all of them after the last one, and selects the copies',
    dup.n === 8 && dup.ids === 8 && dup.objs[0] > 0 && dup.objs[3] === dup.objs[0] && dup.objs[4] === 0 && (await picked()) === '4,5', { dup, picked: await picked() });
  await t.js('void window.__bohpumApp.cmd("page-delete")'); await t.sleep(300);
  const ask = await t.js(`(() => { const d = document.querySelector('#modal-root .modal'); return d ? d.textContent : ''; })()`);
  check('Delete asks once, with the number of pages', ask.includes('Delete 2 pages?'), ask);
  await t.js(`[...document.querySelectorAll('#modal-root button')].find(b => b.textContent.trim() === 'Delete').click()`); await t.sleep(300);
  check('Then only those pages are gone', (await order()) === '1,2,4,3,5,6' && (await picked()).split(',').length === 1, { order: await order(), picked: await picked() });
  await click(1); await click(6, ['shift']);
  await t.js('void window.__bohpumApp.cmd("page-delete")'); await t.sleep(300);
  check('All pages can not be deleted at once', (await order()) === '1,2,4,3,5,6' && !(await t.js(`!!document.querySelector('#modal-root .modal')`)), await order());

  // ---- the selection ends when you go somewhere else
  await t.js(`document.activeElement && document.activeElement.blur()`);
  await click(1); await click(3, ['shift']); await t.key('PageDown');
  check('Page Down goes back to one page', (await picked()) === '4', await picked());
  await click(1); await click(3, ['shift']); await t.key('m', ['control']); await t.key('m', ['control']);
  check('The master page and back: one page', (await picked()) === '3', await picked());
});
