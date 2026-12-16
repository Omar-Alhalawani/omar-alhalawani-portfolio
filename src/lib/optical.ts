// Subset of transmitter.py. A dash in this project is TWO units.
// Integer units preserve the transmitter ratios regardless of playback speed.
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const codes = [
  '.-',
  '-...',
  '-.-.',
  '-..',
  '.',
  '..-.',
  '--.',
  '....',
  '..',
  '.---',
  '-.-',
  '.-..',
  '--',
  '-.',
  '---',
  '.--.',
  '--.-',
  '.-.',
  '...',
  '-',
  '..-',
  '...-',
  '.--',
  '-..-',
  '-.--',
  '--..',
  '-----',
  '.----',
  '..---',
  '...--',
  '....-',
  '.....',
  '-....',
  '--...',
  '---..',
  '----.',
];
export const messageLimit = 160;
export type Pulse = { on: boolean; units: number };
export function transmit(input: string): Pulse[] {
  if (input.length > messageLimit || !/^[A-Za-z0-9 ]+$/.test(input) || !input.trim()) return [];
  const result: Pulse[] = [];
  for (const word of input.trim().toUpperCase().split(/ +/)) {
    if (result.length) result.push({ on: false, units: 7 });
    for (const [i, char] of [...word].entries()) {
      if (i) result.push({ on: false, units: 3 });
      for (const [j, mark] of [...codes[alphabet.indexOf(char)]].entries()) {
        if (j) result.push({ on: false, units: 1 });
        result.push({ on: true, units: mark === '.' ? 1 : 2 });
      }
    }
  }
  return result;
}

// Ideal receiver at pulse boundaries. Only completed marks are decoded.
// No access to the original message, camera frames or inference service.
export function decode(pulses: Pulse[], completed = pulses.length) {
  let text = '',
    marks = '',
    letter = '';
  function closeLetter() {
    if (letter) text += alphabet[codes.indexOf(letter)] ?? '?';
    letter = '';
  }
  for (const { on, units } of pulses.slice(0, completed)) {
    if (on) {
      const mark = units === 1 ? '.' : '-';
      marks += mark;
      letter += mark;
    } else if (units >= 3) {
      closeLetter();
      marks += units >= 7 ? ' / ' : ' ';
      if (units >= 7) text += ' ';
    }
  }
  if (completed === pulses.length) closeLetter();
  return { text, marks };
}
