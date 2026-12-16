import { useEffect, useState, type CSSProperties } from 'react';
import { initialFpga, operateFpga, arithmetic, type FpgaControl } from '../lib/fpga';
import { hex } from '../lib/fifo';
import '../styles/demos.css';
import '../styles/board.css';

const bits = [7, 6, 5, 4, 3, 2, 1, 0];
const controls: [FpgaControl, string, string, number, number][] = [
  ['add', 'Add', '+', 0, -1],
  ['load-a', 'Load A', 'A', -1, 0],
  ['clear', 'Clear', 'C', 0, 0],
  ['load-b', 'Load B', 'B', 1, 0],
  ['sub', 'Subtract', '−', 0, 1],
];
const binary = (v: number, n = 8) => v.toString(2).padStart(n, '0');

export default function FpgaDemo() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
  }, []);
  const [state, setState] = useState(initialFpga);
  const { switches, a, b, subtract } = state;
  const { result, intermediate } = arithmetic(state);
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('portfolio:fpga', { detail: state }));
  }, [state]);
  return (
    <div className="demo" id="fpga-demo" data-ready={ready} data-state={JSON.stringify(state)}>
      <header>
        <p className="eyebrow">Interactive model / ZedBoard</p>
        <h2>From switches to LEDs</h2>
        <p>Set the switches and press A. Change the switches, press B, then try + or −. Press C to clear.</p>
      </header>
      <div className="bench">
        <div className="instrument">
          <div className="zed">
            <picture>
              <source media="(max-width: 650px)" srcSet="/studio/handset-bench.webp" />
              <img
                loading="lazy"
                decoding="async"
                src="/studio/board-bench.webp"
                srcSet="/studio/board-bench-sm.webp 900w, /studio/board-bench.webp 1600w"
                sizes="(max-width:920px) 90vw, 680px"
                width="1600"
                height="896"
                alt=""
              />
            </picture>
            <fieldset className="dip-switches" disabled={!ready}>
              <legend className="sr-only">DIP switches</legend>
              {bits.map((bit) => (
                <label key={bit}>
                  <span>SW{bit}</span>
                  <input
                    type="checkbox"
                    checked={Boolean((switches >> bit) & 1)}
                    onChange={(event) => {
                      const on = event.target.checked;
                      setState((current) => ({
                        ...current,
                        switches: on ? current.switches | (1 << bit) : current.switches & ~(1 << bit),
                      }));
                    }}
                  />
                  <i aria-hidden="true" />
                </label>
              ))}
            </fieldset>
            <div className="pad" role="group" aria-label="Register and operation buttons">
              {controls.map(([action, label, cap, x, y]) => (
                <button
                  key={action}
                  type="button"
                  aria-label={label}
                  title={label}
                  disabled={!ready}
                  style={{ '--x': x, '--y': y } as CSSProperties}
                  onClick={() => setState((current) => operateFpga(current, action))}
                >
                  {cap}
                </button>
              ))}
            </div>
            <div
              className="led-bank"
              role="img"
              aria-label={'LD7 through LD0, ' + binary(result).split('').join(' ')}
            >
              {bits.map((bit) => (
                <div key={bit}>
                  <span>LD{bit}</span>
                  <i className={(result >> bit) & 1 ? 'led on' : 'led'} />
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="rail fpga-values">
          <dl>
            <div>
              <dt>Switches</dt>
              <dd>
                {switches} <small>0x{hex(switches)}</small>
              </dd>
            </div>
            <div>
              <dt>Register A</dt>
              <dd>
                {a} <small>0x{hex(a)}</small>
              </dd>
            </div>
            <div>
              <dt>Register B</dt>
              <dd>
                {b} <small>0x{hex(b)}</small>
              </dd>
            </div>
            <div>
              <dt>{subtract ? 'Subtract' : 'Add'}</dt>
              <dd>
                {a} {subtract ? '−' : '+'} {b}
              </dd>
            </div>
          </dl>
          <div className="alu">
            9-bit result <span>0x{hex(intermediate, 3)}</span>
          </div>
          <div className="alu-bits" role="img" aria-label={'9-bit result ' + binary(intermediate, 9)}>
            {binary(intermediate, 9)
              .split('')
              .map((v, i) => (
                <span key={i} data-lit={v === '1'}>
                  {v}
                </span>
              ))}
          </div>
        </div>
      </div>
      <p className="demo-message" role="status">
        {ready
          ? 'LED[7:0] = ' +
            result +
            ' / 0x' +
            hex(result) +
            (intermediate > 255 ? (subtract ? ' · Borrow' : ' · Carry') + ' in bit 8' : '')
          : 'Preparing controls…'}
      </p>
      <p className="demo-note">
        Each press represents a synchronized rising edge. The registers hold their values as the switches
        move. The ALU drives the lower eight bits directly to the LEDs. Button bounce and synchronizer delays
        are omitted.
      </p>
    </div>
  );
}
