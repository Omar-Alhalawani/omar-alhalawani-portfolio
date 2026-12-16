import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createFifo, clockFifo } from '../src/lib/fifo.ts';
import { parseFifoVcd, valueAt } from '../src/lib/fifo-waveform.ts';
import { transmit, decode } from '../src/lib/optical.ts';
import { emgSamples, processSamples, soilSamples } from '../src/lib/samples.ts';
import { arithmetic, operateFpga, initialFpga } from '../src/lib/fpga.ts';

test('Every defined post-reset rising edge agrees with the directed RTL recording at depth four', () => {
  const data = parseFifoVcd(readFileSync('public/evidence/fifo/directed-tests.vcd', 'utf8'));
  const get = (name: string, t: number) =>
    Number.parseInt(
      valueAt(
        data.signals.find((s) => s.name === name)!,
        t
      ),
      2
    );
  let current = createFifo(4),
    started = false,
    checked = 0;
  for (const [t, level] of data.signals.find((s) => s.name === 'clk')!.changes) {
    if (level !== '1') continue;
    const reset = get('rst_n', t - 1) === 0;
    if (reset) started = true;
    if (!started) continue;
    const next = clockFifo(current, {
      wrValid: get('wr_valid', t - 1) === 1,
      rdReady: get('rd_ready', t - 1) === 1,
      data: get('din', t - 1),
      reset,
    }).state;
    const expected = {
      wr_ptr: next.wrPtr,
      rd_ptr: next.rdPtr,
      count: next.count,
      dout: next.output,
      full: Number(next.count === 4),
      empty: Number(next.count === 0),
      wr_ready: Number(next.count < 4),
      rd_valid: Number(next.count > 0),
    };
    for (const [name, value] of Object.entries(expected))
      assert.equal(value, get(name, t), name + ' at tick ' + t);
    current = next;
    checked++;
  }
  assert.ok(checked > 30);
});

test('FPGA controls stay separate from storage and LEDs expose exactly the low byte', () => {
  const a = operateFpga({ ...initialFpga, switches: 255 }, 'load-a');
  const both = operateFpga({ ...a, switches: 1 }, 'load-b');
  assert.deepEqual(arithmetic(both), { intermediate: 256, result: 0 });
  assert.deepEqual(arithmetic(operateFpga({ ...both, a: 0 }, 'sub')), { intermediate: 511, result: 255 });
  assert.deepEqual(operateFpga(both, 'clear'), { a: 0, b: 0, switches: 1, subtract: false });
});

test('LumaLink custom dot/dash lengths and inter-element, character and word spacing', () => {
  const pulses = transmit('aE T');
  assert.deepEqual(
    pulses.map((p) => (p.on ? p.units : -p.units)),
    [1, -1, 2, -3, 1, -7, 2]
  );
  assert.deepEqual(decode(pulses, 3), { text: '', marks: '.-' });
  assert.deepEqual(decode(pulses, 4), { text: 'A', marks: '.- ' });
  assert.deepEqual(decode(pulses), { text: 'AE T', marks: '.- . / -' });
  assert.deepEqual(decode(transmit('sos')), { text: 'SOS', marks: '... --- ...' });
  const long = 'Optical link 23 '.repeat(10);
  assert.equal(decode(transmit(long)).text, long.trim().toUpperCase());
  const altered = transmit('A');
  altered[0].units = 2;
  assert.equal(decode(altered).text, 'M');
});
test('Optical receiver round-trips supported input and rejects unsupported text', () => {
  for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789') assert.equal(decode(transmit(c)).text, c);
  for (const s of ['  ', '<script>', 'é', 'X'.repeat(161), '?', '\n']) assert.deepEqual(transmit(s), []);
  assert.equal(decode(transmit(' a  2 ')).text, 'A 2');
});
test('Sliding windows match a direct reference. Hysteresis holds until the lower threshold.', () => {
  const raw = emgSamples(),
    actual = processSamples(raw, 0.24);
  let above = false;
  for (let i = 0; i < raw.length; i++) {
    const rect = raw.slice(Math.max(0, i - 29), i + 1);
    const rms = raw.slice(Math.max(0, i - 99), i + 1);
    const mean = rect.reduce((a, v) => a + Math.abs(v), 0) / rect.length;
    const power = Math.sqrt(rms.reduce((a, v) => a + v * v, 0) / rms.length);
    if (mean >= 0.24) above = true;
    if (mean <= 0.24 * 0.7) above = false;
    assert.ok(Math.abs(actual[i].mean - mean) < 1e-10 && Math.abs(actual[i].rms - power) < 1e-10);
    assert.equal(actual[i].active, above);
  }
  assert.deepEqual(
    processSamples([1, 0.6, 0.2], 1).map((r) => r.active),
    [true, true, false]
  );
  assert.equal(soilSamples().length, 420);
  assert.ok(soilSamples().every((s) => Object.values(s).every((x) => x >= 0 && x <= 1)));
});
