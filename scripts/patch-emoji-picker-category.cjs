/** Exact, reviewable compatibility patch for emoji-picker-react 4.15.0 (MIT).
 * Upstream archive/lock is unchanged. Only the three known distribution files
 * are patched locally after npm installs; unknown bytes/version fail closed.
 * No network, subprocesses, arbitrary paths or runtime DOM/ARIA overrides.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const VERSION = '4.15.0';
const INTEGRITY = 'sha512-41y22VM7Gamcrxkgm3dKO2pAaa56AtFbK2bBImZbaME1jh0C39vlI2qPWCNFVf96HOYN4SLLSE2alRSyC3QYYQ==';
const samePath = (a,b) => process.platform === 'win32' ? path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase() : path.resolve(a) === path.resolve(b);
const sha = text => crypto.createHash('sha256').update(text).digest('hex');
const DIST = {
  'emoji-picker-react.esm.js': ['2c6ce167a02455ff6ad7631ed7cc684343f4a15d8014b87715720f5249325e31', '2845458aebc88dad8d87cd0e7304a703456816201186fbeb30d836893f1d16dc'],
  'emoji-picker-react.cjs.development.js': ['c51eccfd08cdd040965198fe6065b9591291a024fc66c748dc3c5917552ee6b0', 'a2321ba3fe84a74c3df346fb882c488e6b08d6fe6355a5453feb2457899cf80a'],
  'emoji-picker-react.cjs.production.min.js': ['7da14d30e04c90a0ec62df80a0423324fc05f57876efcab5015384521423e368', '820b7ca687a39d265cd1e4248d571bdfdf8e4e2e46f231c4eb6a93a5a7aabb28'],
};

// The picker already owns category selection through React state. Keep it
// authoritative, while basing the selection on the actual scroll body instead
// of insertion order/first nonzero IntersectionObserver ratio.
const CORE = String.raw`
var aruCategoryControllers = new WeakMap();
function aruCategoryRows(body) {
  return Array.from(body.querySelectorAll('.epr-emoji-category[data-name]')).filter(function(row) {
    return row.getClientRects().length && row.getBoundingClientRect().height > 0;
  });
}
function aruCategoryViewport(body) {
  var top = body.getBoundingClientRect().top + body.clientTop;
  return { top: top, bottom: top + body.clientHeight };
}
function aruCategoryFind(body, category) {
  return aruCategoryRows(body).find(function(row) { return row.getAttribute('data-name') === category; });
}
function aruCategoryAlign(body, row) {
  var top = aruCategoryViewport(body).top;
  var next = body.scrollTop + row.getBoundingClientRect().top - top;
  body.scrollTop = Math.max(0, Math.min(body.scrollHeight - body.clientHeight, next));
}
function aruCategoryScroll(body, category) {
  if (!body) return;
  var controller = aruCategoryControllers.get(body);
  if (controller) { controller.select(category); return; }
  var row = aruCategoryFind(body, category);
  if (row) aruCategoryAlign(body, row);
}
function aruCategoryInstall(body, setActiveCategory, setVisibleCategories) {
  if (!body) return;
  var frame = 0, pending = null, locked = null, lastVisible = '', lastActive = null, disposed = false;
  var rows = aruCategoryRows(body);
  function active(id) {
    if (id && id !== lastActive) { lastActive = id; setActiveCategory(id); }
  }
  function intersects(row, viewport) {
    var rect = row.getBoundingClientRect();
    return rect.bottom > viewport.top + 1 && rect.top < viewport.bottom - 1;
  }
  function visibleRows() {
    var viewport = aruCategoryViewport(body);
    return aruCategoryRows(body).filter(function(row) { return intersects(row, viewport); });
  }
  function updateVisible() {
    // Preserve lazy rendering coverage; update context only when IDs change.
    var ids = visibleRows().map(function(row) { return row.getAttribute('data-name'); });
    var key = ids.join('|');
    if (key !== lastVisible) { lastVisible = key; setVisibleCategories(ids); }
  }
  function update() {
    frame = 0;
    if (disposed) return;
    var viewport = aruCategoryViewport(body);
    if (pending) {
      var target = aruCategoryFind(body, pending.id);
      if (!target) { pending = null; }
      else {
        // A lazy row may resize after first selection. At most two extra
        // animation frames repair its alignment; user gestures cancel this.
        aruCategoryAlign(body, target);
        updateVisible();
        if (intersects(target, viewport)) active(pending.id);
        pending.frames += 1;
        if (pending.frames < 2) { schedule(); return; }
        locked = { id: pending.id, top: body.scrollTop };
        pending = null;
      }
    }
    updateVisible();
    var visible = visibleRows();
    if (!visible.length) return;
    if (locked) {
      var selected = aruCategoryFind(body, locked.id);
      if (selected && intersects(selected, viewport) && Math.abs(body.scrollTop - locked.top) <= 1) {
        active(locked.id); return;
      }
      locked = null;
    }
    // At the bottom the last short category might not reach the top.
    if (body.scrollHeight - body.clientHeight > 1 && body.scrollTop >= body.scrollHeight - body.clientHeight - 1) {
      active(visible[visible.length - 1].getAttribute('data-name')); return;
    }
    // Select section at the actual body top. A sticky heading is not a
    // section boundary; the li rect remains authoritative.
    var boundary = viewport.top + 2;
    var row = visible.find(function(node) {
      var rect = node.getBoundingClientRect();
      return rect.top <= boundary && rect.bottom > boundary;
    }) || visible[0];
    active(row.getAttribute('data-name'));
  }
  function schedule() {
    if (!disposed && !frame) frame = requestAnimationFrame(update);
  }
  var controller = { select: function(category) {
    var row = aruCategoryFind(body, category);
    if (!row) return;
    pending = { id: category, frames: 0 };
    locked = null;
    aruCategoryAlign(body, row);
    if (intersects(row, aruCategoryViewport(body))) active(category);
    schedule();
  }};
  aruCategoryControllers.set(body, controller);
  function manualIntent(event) {
    if (event.type === 'keydown' && ['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].indexOf(event.key) < 0) return;
    pending = null;
    locked = null;
    schedule();
  }
  body.addEventListener('scroll', schedule, { passive: true });
  body.addEventListener('wheel', manualIntent, { passive: true });
  body.addEventListener('touchstart', manualIntent, { passive: true });
  body.addEventListener('pointerdown', manualIntent, { passive: true });
  body.addEventListener('keydown', manualIntent);
  var observer = new IntersectionObserver(schedule, { root: body, threshold: [0, 1] });
  rows.forEach(function(row) { observer.observe(row); });
  // Include initially hidden categories, if they become visible during picker
  // use, while retaining the dependency's original observer coverage.
  Array.from(body.querySelectorAll('.epr-emoji-category[data-name]')).forEach(function(row) {
    if (rows.indexOf(row) < 0) observer.observe(row);
  });
  schedule();
  return function() {
    disposed = true;
    if (frame) cancelAnimationFrame(frame);
    observer.disconnect();
    body.removeEventListener('scroll', schedule);
    body.removeEventListener('wheel', manualIntent);
    body.removeEventListener('touchstart', manualIntent);
    body.removeEventListener('pointerdown', manualIntent);
    body.removeEventListener('keydown', manualIntent);
    if (aruCategoryControllers.get(body) === controller) aruCategoryControllers.delete(body);
  };
}
`;
function replaceRange(text, from, to, replacement) {
  const start = text.indexOf(from);
  const end = text.indexOf(to, start + from.length);
  if (start < 0 || end < 0 || text.indexOf(from, start + from.length) >= 0) throw Error('Unexpected upstream category anchors');
  return text.slice(0, start) + replacement + text.slice(end);
}
function replaceOnce(text, old, replacement) {
  const at = text.indexOf(old);
  if (at < 0 || text.indexOf(old, at + old.length) >= 0) throw Error('Unexpected upstream category click anchor');
  return text.slice(0, at) + replacement + text.slice(at + old.length);
}
function patched(name, input) {
  if (name.endsWith('.production.min.js')) {
    return replaceRange(input, 'function Wa(){', 'var Fa=c.create(', CORE + String.raw`
function Wa(){
  var state=a.useState(null), activeCategory=state[0], setActiveCategory=state[1], setVisibleCategories=Z()[1], bodyRef=Wf();
  a.useEffect(function(){return aruCategoryInstall(bodyRef.current,setActiveCategory,setVisibleCategories)},[bodyRef,setActiveCategory,setVisibleCategories]);
  var s,M=xf(),L=kf(),w=Vf(),g=!!(s=jf().customEmojis)&&0===s.length;
  return a.createElement("div",{className:i.cx(Fa.nav),role:"tablist","aria-label":"Category navigation",id:"epr-category-nav-id",ref:w},L.map(function(f){
    var category=H(f),selected=category===activeCategory;
    return function(f){return f.category===exports.Categories.CUSTOM}(f)&&g?null:a.createElement(Oa,{key:category,category:category,isActiveCategory:selected,allowNavigation:!M&&!selected,categoryConfig:f,onClick:function(){aruCategoryScroll(bodyRef.current,category)}});
  }));
}
`);
  }
  const effect = name.endsWith('.esm.js') ? 'useEffect' : 'React.useEffect';
  const next = replaceRange(input, 'function useActiveCategoryScrollDetection(_ref) {', 'function useShouldHideCustomEmojis()', CORE + `
function useActiveCategoryScrollDetection(_ref) {
  var setActiveCategory = _ref.setActiveCategory, setVisibleCategories = _ref.setVisibleCategories;
  var BodyRef = useBodyRef();
  ${effect}(function () {
    return aruCategoryInstall(BodyRef.current, setActiveCategory, setVisibleCategories);
  }, [BodyRef, setActiveCategory, setVisibleCategories]);
}
function useScrollCategoryIntoView() {
  var BodyRef = useBodyRef();
  return function scrollCategoryIntoView(category) { aruCategoryScroll(BodyRef.current, category); };
}
`);
  return replaceOnce(next, `        scrollCategoryIntoView(category);
        setTimeout(function () {
          setActiveCategory(category);
        }, 10);`, '        scrollCategoryIntoView(category);');
}
function applyPinnedPatch(packageRoot) {
  const metadata = JSON.parse(fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8'));
  if (metadata.name !== 'emoji-picker-react' || metadata.version !== VERSION || metadata.license !== 'MIT') throw Error('Unexpected emoji picker package identity');
  const plan = Object.entries(DIST).map(([name, hashes]) => {
    const file = path.join(packageRoot, 'dist', name);
    if (!samePath(fs.realpathSync(file), file)) throw Error('Unexpected emoji picker distribution path');
    const input = fs.readFileSync(file, 'utf8');
    const digest = sha(input);
    if (digest === hashes[1]) return null;
    if (digest !== hashes[0]) throw Error('Unexpected locked emoji picker distribution: ' + name);
    const output = patched(name, input);
    if (sha(output) !== hashes[1]) throw Error('Emoji picker patch output hash mismatch: ' + name);
    return {file, output};
  });
  // Verify all three source/target hashes before touching any distribution.
  for (const change of plan) if (change) fs.writeFileSync(change.file, change.output, 'utf8');
}
if (require.main === module) {
  const repo = path.resolve(__dirname, '..');
  const lock = JSON.parse(fs.readFileSync(path.join(repo, 'package-lock.json'), 'utf8'));
  const locked = lock.packages?.['node_modules/emoji-picker-react'];
  if (locked?.version !== VERSION || locked?.integrity !== INTEGRITY) throw Error('Emoji-picker lock integrity/version changed');
  const packageRoot = path.join(repo, 'node_modules', 'emoji-picker-react');
  if (!samePath(fs.realpathSync(packageRoot), packageRoot)) throw Error('Unexpected emoji picker install path');
  applyPinnedPatch(packageRoot);
}
module.exports = {applyPinnedPatch, patched, DIST};
