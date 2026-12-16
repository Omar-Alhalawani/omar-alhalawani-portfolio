// The model can request an ID. All destinations and labels are authored here.
const destinations = {
  home: ['Home', '/'],
  experience: ['Experience', '/experience'],
  'experience-ciena': ['Ciena verification', '/experience#ciena'],
  projects: ['Projects', '/projects'],
  'project-fifo': ['Synchronous FIFO case study', '/projects/fifo'],
  'project-fpga': ['FPGA arithmetic system', '/projects/fpga-arithmetic'],
  'project-lumalink': ['LumaLink', '/projects/lumalink'],
  'project-emg': ['BioCARE EMG', '/projects/emg'],
  'project-lysimeter': ['Mini-lysimeter', '/projects/mini-lysimeter'],
  'project-cubex': ['CubeX rebuild', '/projects/cubex'],
  'game-drift': ['Play Fast & Furious Mode', '/projects/robotic-car#fast-furious'],
  'rover-simulator': ['Try the robotics simulator', '/projects/robotic-car#interactive-model'],
  'rover-video': ['Watch the original prototype video', '/projects/robotic-car#prototype-video'],
  'fifo-evidence': ['View FIFO simulation evidence', '/projects/fifo#simulation-evidence'],
  'project-rover': ['Robotic car and arm', '/projects/robotic-car'],
  'project-decoder': ['BCD decoder', '/projects/bcd-decoder'],
  'project-simon': ['Simon-Says', '/projects/simon-says'],
  about: ['About Omar', '/about'],
  resume: ['Résumé', '/resume'],
  contact: ['Contact', '/contact'],
} as const;
export type PlaceID = keyof typeof destinations;
export function place(id: string) {
  if (!Object.hasOwn(destinations, id)) return;
  const [label, href] = destinations[id as PlaceID];
  return { id, label, href, approved: true };
}
export const ids = Object.keys(destinations);
