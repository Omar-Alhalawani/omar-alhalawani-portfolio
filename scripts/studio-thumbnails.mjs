import { execFileSync } from 'node:child_process';
for (const name of ['fpga', 'fifo', 'emg', 'daq', 'lumalink', 'cubex']) {
  const base = 'public/studio/' + name;
  execFileSync('convert', [base + '.webp', '-resize', '520x', '-quality', '82', base + '-card.webp']);
}
