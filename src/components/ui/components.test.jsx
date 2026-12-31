import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { BottomSheet, CountUp, ErrorNotice, IntakeRing, ProgressBar } from './index';
import BoldText from './BoldText';
import { useCoversPage } from './usePop';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host;
let root;
const render = (element) => act(() => root.render(element));

beforeEach(() => {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe('progress components', () => {
  it('speaks the figures and the state', () => {
    const ring = renderToStaticMarkup(<IntakeRing label="Protein" value={190} goal={190} unit="g" />);
    expect(ring).toContain('aria-label="Protein: 190 of 190g, 100%, goal reached"');
    const bar = renderToStaticMarkup(<ProgressBar label="Calories" value={2500} target={2000} metric="ceiling" />);
    expect(bar).toContain('aria-valuetext="125%, over the limit"');
    expect(bar).toContain('aria-valuenow="100"');
    expect(bar).toContain('satis-progress--over');
  });

  it('pops only when a floor goal is reached on screen', () => {
    const popped = () => host.querySelector('.satis-progress--pop') !== null;
    render(<ProgressBar value={100} target={100} />);
    expect(popped()).toBe(false);
    render(<ProgressBar value={50} target={100} />);
    render(<ProgressBar value={96} target={100} />);
    expect(popped()).toBe(true);
    render(<ProgressBar value={98} target={100} />);
    expect(popped()).toBe(true);
    render(<ProgressBar value={50} target={100} />);
    expect(popped()).toBe(false);
  });

  it('waits until a full-screen layer closes, then pops once', () => {
    const Layer = () => useCoversPage();
    const popped = () => host.querySelector('.satis-progress--pop') !== null;
    const page = (value, covered) => render(<><ProgressBar value={value} target={100} />{covered && <Layer />}</>);
    page(50, true);
    page(100, true);
    expect(popped()).toBe(false);
    page(100, false);
    expect(popped()).toBe(true);
    page(100, true);
    expect(popped()).toBe(true);
  });

  it('never pops a ceiling', () => {
    render(<ProgressBar value={50} target={100} metric="ceiling" />);
    render(<ProgressBar value={100} target={100} metric="ceiling" />);
    expect(host.querySelector('.satis-progress--pop')).toBeNull();
  });

  it('jumps to the new number under reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    render(<CountUp value={10} />);
    render(<CountUp value={1500} />);
    expect(host.textContent).toBe('1,500');
  });
});

describe('BottomSheet', () => {
  const press = (key, options) => act(() => {
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...options }));
  });

  it('takes focus, traps Tab, closes on Escape and scrim, and hands focus back', () => {
    const opener = document.body.appendChild(document.createElement('button'));
    opener.focus();
    const onClose = vi.fn();
    const sheet = (open) => (
      <BottomSheet open={open} title="Log a meal" onClose={onClose} footer={<button>Save</button>}>
        {/* buttons only: jsdom returns mixed-tag selector lists out of document order */}
        <button>Lunch</button>
      </BottomSheet>
    );
    render(sheet(true));
    const dialog = host.querySelector('[role="dialog"]');
    const close = host.querySelector('[aria-label="Close"]');
    const save = host.querySelector('.satis-sheet__foot button');
    expect(document.activeElement).toBe(dialog);

    press('Tab', { shiftKey: true });
    expect(document.activeElement).toBe(save);
    press('Tab');
    expect(document.activeElement).toBe(close);

    press('Escape');
    act(() => host.querySelector('.satis-sheet__scrim').click());
    expect(onClose).toHaveBeenCalledTimes(2);

    render(sheet(false));
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});

describe('ErrorNotice', () => {
  it('announces the problem and offers one button', () => {
    const retry = renderToStaticMarkup(<ErrorNotice error={{ text: "Can't connect", action: 'retry' }} onRetry={() => {}} />);
    expect(retry).toContain('role="alert"');
    expect(retry).toContain('Try again');
    const key = renderToStaticMarkup(<ErrorNotice error={{ text: 'No key', action: 'add-key' }} />);
    expect(key).toContain('Add key');
    expect(key).not.toContain('Try again');
  });
});

describe('BoldText', () => {
  const html = (text) => renderToStaticMarkup(<BoldText>{text}</BoldText>);
  const plain = (text) => html(text).replace(/ class="[^"]*"/g, '');

  it('shows bold inside a sentence, and a whole line', () => {
    expect(plain('Done. **Leg day** is now on Saturday')).toBe('Done. <strong>Leg day</strong> is now on Saturday');
    expect(plain('**Push** and **Pull**')).toBe('<strong>Push</strong> and <strong>Pull</strong>');
  });

  it('leaves other asterisks alone', () => {
    expect(plain('2 ** 3 ** 4 and **unfinished')).toBe('2 ** 3 ** 4 and **unfinished');
  });

  it('never lets a reply add HTML', () => {
    expect(plain('**<img src=x onerror=alert(1)>** <b>hi</b>')).toBe('<strong>&lt;img src=x onerror=alert(1)&gt;</strong> &lt;b&gt;hi&lt;/b&gt;');
  });
});
