import { levels, course } from './tracks.ts';
import { qualities, ranks, unlocked, type Profile, type Preferences } from './progress.ts';
import { medal, total, type Race } from './race.ts';
export const num = (n: number) => n.toLocaleString('en-CA');
export const time = (n: number) =>
  Math.floor(n / 60) + ':' + String(Math.floor(n) % 60).padStart(2, '0') + '.' + (Math.floor(n * 10) % 10);
export const button = (id: string, title: string, hot = false) =>
  '<button data-go="' + id + '" class="' + (hot ? 'dg-main' : '') + '">' + title + '</button>';
export const caption = (text: string) => '<div class="dg-kicker"><i></i>' + text + '</div>';
export const title = (t: string) => '<h3>' + t + '</h3>';
const row = (buttons: string) => '<div class="dg-row">' + buttons + '</div>';
const back = button('back', 'Back');
export const page = (heading: string, content: string) =>
  '<div class="dg-panel">' + title(heading) + content + row(back) + '</div>';
const diagram = (index: number) => {
  const path = course(index)
    .road.filter((_v, i) => i % 3 === 0)
    .map((p) => p.x.toFixed(1) + ',' + p.z.toFixed(1))
    .join(' ');
  return (
    '<svg viewBox="-108 -80 216 169" width="84" height="68" aria-hidden="true"><polygon fill="none" stroke="#' +
    levels[index].accent.toString(16).padStart(6, '0') +
    '" stroke-width="8" stroke-linejoin="round" points="' +
    path +
    '"/></svg>'
  );
};
export function levelsPage(tab: string, p: Profile) {
  const free = tab === 'practice',
    bests = tab === 'bests';
  const tiles = levels
    .map((level, i) => {
      const r = p.records[i];
      const locked = !free && i > unlocked(p);
      const label = free
        ? r.practice
          ? num(r.practice) + ' pts'
          : 'Free Drift'
        : r.medal
          ? ranks[r.medal] + ' · ' + num(r.score) + ' pts'
          : locked
            ? 'Locked'
            : 'Ready';
      const info = bests ? (r.time ? time(r.time) : 'No finish') + ' · Free ' + num(r.practice) : level.site;
      return (
        '<button class="dg-track" data-go="' +
        (free ? 'free' : 'start') +
        i +
        '" ' +
        (locked ? 'disabled' : '') +
        '>' +
        diagram(i) +
        '<span><small>0' +
        (i + 1) +
        ' / ' +
        label +
        '</small><strong>' +
        level.name +
        '</strong><small>' +
        info +
        '</small></span></button>'
      );
    })
    .join('');
  const hint = free
    ? 'Practice on any circuit. Unlimited time, no required gates.'
    : bests
      ? 'Best finishes and practice scores on this browser.'
      : 'Complete a challenge to open the next circuit.';
  return page(
    free ? 'Free Drift' : bests ? 'Personal bests' : 'Select a level',
    hint + '<div class="dg-grid">' + tiles + '</div>'
  );
}
export function controlsPage() {
  const sections = [
    [
      'Drive',
      'W / S or ↑ / ↓',
      'Accelerate, brake, hold to reverse',
      'A / D or ← / →',
      'Steer into a bend, tap Space to break traction, then countersteer to straighten.',
      'C · R · F · P',
      'Camera, recover, fullscreen, pause. Recovery costs 2 s during a challenge.',
    ],
    [
      'Arm',
      'Mouse or I J K L',
      'Move sideways to swing, up to lift and down to duck under beams. Brush the bullseyes.',
      'Left click / Z · Right click / X',
      'Close near a cube to grab it. Open to drop.',
      'Hold Q · Press E',
      'Track the nearest target or cube, then stow a held cube in the tray.',
    ],
    [
      'Touch & gamepad',
      'Touch',
      'Hold Go and steer with a second finger. Drag the road to aim. Use Grab and Stow. Try fullscreen in landscape.',
      'Standard controller',
      'Left stick to steer, triggers to drive, A to drift. Aim with right stick or hold LB. X grabs, B opens, Y stows. RB changes view, Back recovers, Start pauses.',
    ],
  ];
  return page(
    'Controls',
    '<div class="dg-instructions">' +
      sections
        .map(
          ([head, ...lines]) =>
            '<div><strong>' +
            head +
            '</strong>' +
            lines.map((l, i) => (i % 2 ? l : '<b>' + l + '</b>')).join('') +
            '</div>'
        )
        .join('') +
      '</div>'
  );
}
export function settingsPage(o: Preferences) {
  function slider(k: 'steering' | 'volume' | 'arm' | 'camera', name: string) {
    const audio = k === 'volume';
    return (
      '<label>' +
      name +
      '<input type="range" name="' +
      k +
      '" min="' +
      (audio ? 0 : 55) +
      '" max="' +
      (audio ? 100 : 155) +
      '" step="5" value="' +
      o[k] +
      '"><output>' +
      o[k] +
      '%</output></label>'
    );
  }
  function toggle(k: 'reduced' | 'touch', name: string) {
    return (
      '<label>' + name + '<input type="checkbox" name="' + k + '" ' + (o[k] ? 'checked' : '') + '></label>'
    );
  }
  return page(
    'Settings',
    '<div class="dg-settings"><label>Graphics<select name="quality">' +
      qualities
        .map((q) => '<option ' + (o.quality === q ? 'selected' : '') + '>' + q + '</option>')
        .join('') +
      '</select></label>' +
      slider('volume', 'Sound') +
      slider('steering', 'Steering') +
      slider('arm', 'Arm speed') +
      slider('camera', 'Camera response') +
      toggle('reduced', 'Reduce effects') +
      toggle('touch', 'Always show touch controls') +
      '</div>'
  );
}
export function paused(s: Race) {
  const hint = s.free ? 'Practice without a clock.' : s.track.level.brief;
  return (
    '<div class="dg-panel">' +
    caption(s.track.level.name) +
    title('Paused') +
    hint +
    row(
      button('resume', 'Resume', true) +
        button('restart', 'Restart') +
        button('controls', 'Controls') +
        button('settings', 'Settings') +
        button('home', 'Main menu')
    ) +
    '</div>'
  );
}
export function results(s: Race, personal: boolean) {
  const i = s.track.index,
    rank = medal(s),
    clear = s.result === 'won';
  const next = clear && i < levels.length - 1;
  const summary = clear
    ? personal
      ? 'New personal best'
      : 'Challenge complete'
    : s.result === 'timeout'
      ? 'Time ran out'
      : 'Impact limit reached';
  const goal = clear
    ? next
      ? 'Up next · ' + levels[i + 1].name
      : 'All six circuits complete!'
    : s.track.level.brief;
  const hint =
    rank < 3
      ? 'Gold needs a finish in ' + s.track.level.par + ' s with at most one impact and a 1.55× combo.'
      : '';
  return (
    '<div class="dg-panel">' +
    caption(s.track.level.name + ' / ' + summary) +
    title(clear ? ranks[rank] + ' finish' : 'Try another run') +
    '<strong>' +
    num(total(s)) +
    ' pts · ' +
    time(s.elapsed) +
    ' · ' +
    s.bestCombo.toFixed(2) +
    '× best chain</strong><div>' +
    goal +
    '</div><div>' +
    hint +
    '</div>' +
    row(
      (next ? button('start' + (i + 1), 'Next circuit', true) : '') +
        button('restart', 'Replay', !next) +
        button('levels', 'Levels') +
        button('home', 'Main menu')
    ) +
    '</div>'
  );
}
