import { useEffect, useState, type CSSProperties } from 'react';
import { createFifo, clockFifo, slotOccupied, hex, type FifoTransfer } from '../lib/fifo';
import '../styles/demos.css';
import '../styles/memory.css';

type Edge = {
  cycle: number;
  wr: number | null;
  rd: number | null;
  input: number;
  output: number;
  count: number;
  reset: boolean;
  message: string;
};
const addresses = Array.from({ length: 8 }, (_, i) => i);
const byte = (n: number) => '0x' + hex(n);

function describe(
  t: FifoTransfer,
  wr: number,
  rd: number,
  write: boolean,
  read: boolean,
  data: number,
  reset: boolean
) {
  if (reset) return 'Reset sampled. Both pointers and dout return to zero. Stored bits remain.';
  const events = [
    t.writeAccepted ? 'Wrote ' + byte(data) + ' to slot ' + wr : write ? 'Write blocked at full' : '',
    t.readAccepted ? 'Read ' + byte(t.readValue!) + ' from slot ' + rd : read ? 'Read blocked at empty' : '',
    (t.writeAccepted && wr === 7) || (t.readAccepted && rd === 7) ? 'Pointer wrapped to 0' : '',
  ].filter(Boolean);
  return events.length ? events.join(' · ') : 'No requests. All registers hold their values.';
}

// The cell plane shares the camera projection in render-benches.py.
// Animate from the *old* addresses even when both pointers wrap.
function Word({ address, word, read = false }: { address: number; word: number; read?: boolean }) {
  const x = ((address % 4) - 1.5) * 2.16,
    y = address < 4 ? 1.24 : -1.24;
  const angle = (11 * Math.PI) / 180;
  const left = 50 + (100 * (x * Math.cos(angle) + y * Math.sin(angle))) / 11.4;
  const top = 50 - (100 * ((y * Math.cos(angle) - x * Math.sin(angle)) * 0.829 + 0.24)) / 7;
  // Compositor-only travel. Express the port offset in units of the
  // moving word's own width (10%) and height (12%) to avoid layout reads.
  const dx = ((read ? 87 : 14) - left) / 0.1;
  const dy = ((read ? 102 : -3) - top) / 0.12;
  return (
    <span
      aria-hidden="true"
      className={read ? 'flight departing' : 'flight'}
      style={
        {
          left: left + '%',
          top: top + '%',
          '--port': 'translate(' + (dx - 50) + '%, ' + (dy - 50) + '%)',
        } as CSSProperties
      }
    >
      {hex(word)}
    </span>
  );
}

function Trace({ edges }: { edges: Edge[] }) {
  return (
    <details className="edge-log">
      <summary>
        Clock history <span>Last 8 edges</span>
      </summary>
      {!edges.length ? (
        <p>Clock the FIFO to record transfers.</p>
      ) : (
        <table>
          <caption>Accepted transfers and register values after each rising edge</caption>
          <thead>
            <tr>
              {['Edge', 'Write', 'Read', 'Count', 'dout'].map((s) => (
                <th key={s}>{s}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {edges.map((e) => (
              <tr key={e.cycle}>
                <th scope="row">{e.cycle}</th>
                {e.reset ? (
                  <td colSpan={2}>Reset</td>
                ) : (
                  <>
                    <td>{e.wr === null ? '—' : hex(e.input) + ' @' + e.wr}</td>
                    <td>{e.rd === null ? '—' : hex(e.output) + ' @' + e.rd}</td>
                  </>
                )}
                <td>{e.count}</td>
                <td>{byte(e.output)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </details>
  );
}

export default function FifoDemo() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
  }, []);
  const [state, setState] = useState(() => createFifo(8));
  const [write, setWrite] = useState(true),
    [read, setRead] = useState(false),
    [entry, setEntry] = useState('161');
  const [selected, select] = useState<number | null>(null);
  const [edges, setEdges] = useState<Edge[]>([]);
  const edge = edges.at(-1);
  const data = Number(entry);
  const valid = entry !== '' && Number.isInteger(data) && data >= 0 && data <= 255;
  const full = state.count === state.depth,
    empty = state.count === 0;
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('portfolio:fifo', { detail: state }));
  }, [state]);
  const step = (reset = false) => {
    if (!reset && !valid && write) return;
    const transfer = clockFifo(state, { wrValid: write, rdReady: read, data, reset });
    const { wrPtr, rdPtr } = state;
    const { cycles, output, count } = transfer.state;
    window.dispatchEvent(
      new CustomEvent('portfolio:fifo-transfer', {
        detail: {
          write: transfer.writeAccepted,
          read: transfer.readAccepted,
          writeSlot: wrPtr,
          readSlot: rdPtr,
          reset,
        },
      })
    );
    setEdges((previous) => [
      ...previous.slice(-7),
      {
        cycle: cycles,
        wr: transfer.writeAccepted ? wrPtr : null,
        rd: transfer.readAccepted ? rdPtr : null,
        input: data,
        output,
        count,
        reset,
        message: describe(transfer, wrPtr, rdPtr, write, read, data, reset),
      },
    ]);
    setState(transfer.state);
  };
  return (
    <div className="demo" id="fifo-demo" data-ready={ready} data-state={JSON.stringify(state)}>
      <header>
        <p className="eyebrow">Interactive model / 8 × 8 bits</p>
        <h2>Clock the FIFO</h2>
        <p>Set one or both requests, then clock the memory. Select a slot to inspect its bits.</p>
      </header>
      <div className="bench">
        <div className="instrument">
          <div className="memory-board">
            <img
              width="1710"
              height="1050"
              src="/studio/memory-bench.webp"
              srcSet="/studio/memory-bench-sm.webp 912w, /studio/memory-bench.webp 1710w"
              sizes="(max-width:650px) 92vw, 680px"
              loading="lazy"
              decoding="async"
              alt=""
            />
            <span className="port">
              din <b>{valid ? byte(data) : '—'}</b>
            </span>
            <span className="port out">
              dout <b>{byte(state.output)}</b>
            </span>
            <div className="memory-cells" role="group" aria-label="FIFO memory slots">
              {state.memory.map((word, index) => {
                const live = slotOccupied(state, index),
                  wr = state.wrPtr === index,
                  rd = state.rdPtr === index;
                const style = {
                  left: 50 + ((((index % 4) - 1.5) * 2.16) / 11.4) * 100 + '%',
                  top: 50 + (((index < 4 ? -1 : 1) * 1.24) / 7) * 100 + '%',
                } as CSSProperties;
                return (
                  <button
                    key={index}
                    type="button"
                    className={live ? 'memory-cell occupied' : 'memory-cell'}
                    disabled={!ready}
                    style={style}
                    aria-pressed={selected === index}
                    onClick={() => select(selected === index ? null : index)}
                  >
                    <span className="sr-only">Slot </span>
                    <span className="slot-index">{index}</span>
                    <span className="sr-only">{word === null ? ', unwritten' : ', 0x'}</span>
                    <strong>{word === null ? '–' : hex(word)}</strong>
                    <span className="sr-only">{live ? ', in queue' : ', inactive'}</span>
                    <span className="bits">
                      {addresses.map((bit) => (
                        <i key={bit} data-on={word !== null && Boolean(word & (128 >> bit))} />
                      ))}
                    </span>
                    <span className="pointer-label">
                      {wr && (
                        <b>
                          WR<span className="sr-only"> write pointer</span>
                        </b>
                      )}
                      {rd && (
                        <b data-read>
                          RD<span className="sr-only"> read pointer</span>
                        </b>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
            {edge && edge.wr !== null && <Word key={'w' + edge.cycle} address={edge.wr} word={edge.input} />}
            {edge && edge.rd !== null && (
              <Word key={'r' + edge.cycle} address={edge.rd} word={edge.output} read />
            )}
          </div>
          <div className="inspection" aria-live="polite">
            {selected !== null ? (
              <>
                <b>Slot {selected}</b>
                <span>{state.memory[selected]?.toString(2).padStart(8, '0') ?? 'Unwritten'}</span>
                <span>
                  {slotOccupied(state, selected)
                    ? 'In queue · ' + (((selected - state.rdPtr + 8) % 8) + 1) + ' of ' + state.count
                    : 'Inactive'}
                </span>
              </>
            ) : (
              <>
                <b>Occupancy</b>
                <span className="level" aria-hidden="true">
                  {addresses.map((n) => (
                    <i key={n} data-set={n < state.count} />
                  ))}
                </span>
                <span>{state.count} / 8</span>
              </>
            )}
          </div>
        </div>
        <div className="rail">
          <div className="fifo-count">
            <span>Edge {state.cycles}</span>
            <strong>{empty ? 'Empty' : full ? 'Full' : state.count + ' / 8 words'}</strong>
          </div>
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              step();
            }}
          >
            <label className="number-label">
              Write data (0–255)
              <input
                type="number"
                inputMode="numeric"
                disabled={!ready}
                min="0"
                max="255"
                step="1"
                value={entry}
                aria-invalid={!valid}
                onChange={(event) => setEntry(event.target.value)}
              />
            </label>
            <div className="handshake">
              <label>
                <input
                  type="checkbox"
                  disabled={!ready}
                  checked={write}
                  onChange={(event) => setWrite(event.target.checked)}
                />
                wr_valid
              </label>
              <span data-high={!full}>
                wr_ready <b>{Number(!full)}</b>
              </span>
              <label>
                <input
                  type="checkbox"
                  disabled={!ready}
                  checked={read}
                  onChange={(event) => setRead(event.target.checked)}
                />
                rd_ready
              </label>
              <span data-high={!empty}>
                rd_valid <b>{Number(!empty)}</b>
              </span>
            </div>
            <button className="button button--primary" disabled={!ready || (write && !valid)} type="submit">
              <svg key={state.cycles} width="21" height="16" viewBox="0 0 21 16" aria-hidden="true">
                <path d="M0 13H6V3H15V13H21" fill="none" stroke="currentColor" strokeWidth="2" />
              </svg>
              Clock one cycle
            </button>
            <button className="reset-clock" disabled={!ready} type="button" onClick={() => step(true)}>
              Reset + clock
            </button>
          </form>
        </div>
      </div>
      <p className="demo-message" role="status">
        {!ready
          ? 'Preparing controls…'
          : !valid && write
            ? 'Enter a whole number from 0 to 255.'
            : (edge?.message ?? 'Ready. The FIFO samples both requests on the rising edge.')}
      </p>
      <Trace edges={edges} />
      <p className="demo-note">
        This model uses 8 slots. The RTL defaults to 16 and the recorded simulation uses 4. Requests use the
        pre-edge count. A read updates dout on the edge. Dim words sit outside the queue.
      </p>
    </div>
  );
}
