import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../assets/js/motion.js', import.meta.url), 'utf8');
function browser({ width = 390, height = 844, coarse = true, reduced = false } = {}) {
  const events = {}, vars = {}, scrolls = [];
  const context = vm.createContext({
    innerWidth: width, innerHeight: height, scrollY: 240,
    document: { documentElement: { style: { overflow: '', setProperty: (k, v) => vars[k] = v } } },
    matchMedia: q => ({ matches: q.includes('coarse') ? coarse : reduced }),
    addEventListener: (name, fn) => (events[name] ||= []).push(fn),
    scrollTo: options => scrolls.push(options),
  });
  context.window = context;
  vm.runInContext(source, context);
  return { context, vars, scrolls, emit: name => events[name]?.forEach(fn => fn()) };
}

test('mobile browser chrome preserves scene geometry; rotation recomputes it', () => {
  const b = browser(); let measurements = 0;
  b.context.KXMotion.onResize(() => measurements++);
  b.context.innerHeight = 780; b.emit('resize');
  assert.equal(b.context.KXMotion.height, 844);
  assert.equal(b.vars['--kx-vh'], '8.44px');
  assert.equal(measurements, 0);
  b.context.innerWidth = 844; b.context.innerHeight = 390; b.emit('resize');
  assert.equal(b.context.KXMotion.height, 390);
  assert.equal(measurements, 1);
});

test('desktop height changes still resize scenes', () => {
  const b = browser({ width: 1440, coarse: false });
  b.context.innerHeight = 900; b.emit('resize');
  assert.equal(b.context.KXMotion.height, 900);
});

test('native overlay locking restores overflow and anchor offsets', () => {
  const b = browser(), scroll = b.context.KXMotion.createScroll({});
  const style = b.context.document.documentElement.style;
  style.overflow = 'clip'; scroll.stop(); scroll.stop();
  assert.equal(style.overflow, 'hidden');
  scroll.start(); scroll.start(); assert.equal(style.overflow, 'clip');
  scroll.scrollTo({ getBoundingClientRect: () => ({ top: 200 }) }, { offset: -60 });
  assert.equal(b.scrolls[0].top, 380);
  assert.equal(b.scrolls[0].behavior, 'smooth');
});

test('reduced motion uses native instant anchors even on desktop', () => {
  const b = browser({ width: 1440, coarse: false, reduced: true });
  b.context.Lenis = class { constructor() { throw Error('Unexpected smooth-scroll engine'); } };
  const scroll = b.context.KXMotion.createScroll({});
  scroll.scrollTo(100);
  assert.equal(b.scrolls[0].behavior, 'instant');
});
