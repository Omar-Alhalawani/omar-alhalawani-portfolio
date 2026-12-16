import type { SceneKind } from '../components/three/types';

export interface Project {
  id:string; title:string; shortTitle:string; category:string; description:string; tags:string[];
  source?:string; scene:SceneKind|'rover'|'simon'|'decoder'; status:string; architecture:string[];
  sections:{title:string; text:string; points?:string[]}[];
}
const github='https://github.com/Omar-Alhalawani/';
export const projects:Project[]=[
  {
    id:'fifo', title:'Synchronous FIFO RTL Design & Verification', shortTitle:'FIFO', category:'RTL / VERIFICATION',
    description:'A single-clock SystemVerilog FIFO, designed around explicit flow control and checked against a queue-based reference model.',
    tags:['SystemVerilog','RTL','Self-checking testbench','Icarus Verilog'], source:github+'sync-fifo-rtl-verification', scene:'fifo',status:'Public RTL + testbench',
    architecture:['Write handshake','Memory array','Read register','Reference queue'],
    sections:[
      {title:'Overview',text:'The FIFO decouples a producer and consumer within one clock domain. A fixed memory array stores words. Independent read and write pointers track locations, while an occupancy count determines full and empty states. DATA_WIDTH and DEPTH configure storage; the published defaults are 8 bits and 16 entries.'},
      {title:'Implementation',text:'Writes are accepted when wr_valid && wr_ready. Reads are accepted when rd_valid && rd_ready. Both decisions use the occupancy before the edge. The active-low rst_n reset is synchronous.',points:['Write only: increment occupancy and advance the write pointer.','Read only: decrement occupancy, advance the read pointer, and update dout.','Both accepted: advance both pointers and keep occupancy unchanged.','Neither accepted: hold state.','At full, a simultaneous read request does not make the write ready on that same edge. At empty, a new write is not available to read on that same edge.']},
      {title:'Registered output',text:'rd_valid indicates that entries are available. dout is a registered read result: an accepted read updates it after the edge. The published scoreboard compares that result at the following clock edge, avoiding a comparison before the nonblocking assignment settles. This is not a fall-through read interface.'},
      {title:'Verification',text:'A SystemVerilog queue, exp_q, is the reference FIFO. Accepted writes push expected words into it. Accepted reads pop the oldest word and arm a pending comparison. Stimulus is driven on the falling edge; the DUT samples on the rising edge. VCD output supports waveform inspection.',points:['Sanity: write and read a small sequence in order.','Boundary flags: fill to full, then drain to empty.','Wrap-around: alternate reads and writes until pointers roll over.','The RTL supports simultaneous accepted operations. The public testbench does not explicitly exercise that scenario; the interactive model can demonstrate it.']},
      {title:'Results & limitations',text:'The pointers wrap through binary overflow using $clog2(DEPTH) bits. The current implementation therefore assumes a power-of-two depth of at least two. Non-power-of-two depths would need explicit wrap logic. That limitation is part of the case study, rather than an unsupported claim of arbitrary-depth behavior.'},
    ],
  },
  {
    id:'fpga-arithmetic', title:'FPGA Arithmetic System', shortTitle:'FPGA', category:'DIGITAL DESIGN / FPGA',
    description:'DIP-switch operands, synchronized pushbutton controls, an add/subtract datapath, and eight LEDs on a ZedBoard.',
    tags:['Verilog','ZedBoard','Datapath','Vivado'],source:github+'FPGA-Based-Arithmetic-Display-System',scene:'fpga',status:'Public RTL + constraints',
    architecture:['DIP switches','A / B registers','Add / subtract','LED[7:0]'],
    sections:[
      {title:'Overview',text:'The top-level Verilog targets the ZedBoard Zynq XC7Z020. Eight individual DIP-switch inputs form the sw[7:0] bus. A button edge captures that bus into A_reg or B_reg, so changing the switches later does not change an operand that has already been loaded.'},
      {title:'Implementation',text:'Each of the five asynchronous pushbutton signals passes through two flip-flops. A stored previous state then produces a rising-edge pulse. Synchronization reduces metastability propagation; edge detection turns a held button into a capture event. The design does not implement full mechanical debouncing.',points:['BTNL: capture operand A.','BTNR: capture operand B.','BTNU: select addition.','BTND: select subtraction.','BTNC: clear A and B and restore addition mode.']},
      {title:'Datapath',text:'The combinational ALU zero-extends the two 8-bit operands into a 9-bit intermediate. The low eight result bits drive LD7 through LD0. Carry or borrow is not shown on an additional display. The constraints assign the 100 MHz board clock and the switches, pushbuttons, and LEDs to board pins.'},
      {title:'Verification & results',text:'Simulation and hardware bring-up are documented in the supplied resume. The implementation demonstrates registers, asynchronous input handling, and combinational arithmetic. It does not use a seven-segment display or a controller FSM. The browser demo reproduces operand capture and arithmetic values; it is not a physical simulation of metastability or button bounce.'},
    ],
  },
  {
    id:'emg',title:'BioCARE EMG Signal Acquisition & Processing',shortTitle:'EMG',category:'INSTRUMENTATION / SIGNALS',
    description:'Connecting a MyoWare sensor and microcontroller to a serial stream, then making the signal inspectable in Python.',
    tags:['MyoWare','Arduino','Serial','Python','Signal processing'],source:github+'EMG-Signal-Acquisition-and-Processing',scene:'emg',status:'Portfolio case study',
    architecture:['MyoWare sensor','Microcontroller','Serial stream','Python processing','Visualization'],
    sections:[
      {title:'Overview',text:'The acquisition path starts with a MyoWare EMG sensor and a microcontroller. Samples are transported over a serial connection. Python handles processing and plotting, joining the embedded capture path to a view of the signal.'},
      {title:'Implementation',text:'Arduino/C++ firmware streams MyoWare readings over serial to a Python/Linux application. Live graphing, logging, smoothing/filtering, and data export support early prosthetic-control research at BioCARE. The illustration here uses a synthetic raw signal and an illustrative envelope. Both traces are synthetic.'},
      {title:'Evidence scope',text:'The public repository includes Arduino acquisition sketches and Python processing code. The motor-control experiment computes a 30-sample mean of the rectified signal, a 100-sample RMS and a two-threshold activity flag. The repository supplies no recorded samples or measured latency.'},
    ],
  },
  {
    id:'lumalink',title:'LumaLink',shortTitle:'OPTICAL',category:'REAL-TIME / OPTICAL COMMUNICATION',
    description:'Screen flashes become Morse, a QNX camera receiver captures them, and a local pipeline turns the decoded message into an emergency summary.',
    tags:['QNX','Raspberry Pi 5','C','Python','Optical signaling'],source:github+'lumalink',scene:'lumalink',status:'Public receiver + transmitter',
    architecture:['Text transmitter','Optical flashes','Camera / QNX','Morse decode','Local processing'],
    sections:[
      {title:'Overview',text:'The transmitter converts text to Morse-code flashes on a computer display. A Raspberry Pi 5 running QNX uses a Camera Module 3 Wide to capture the optical signal. The receiver and processing pipeline reconstruct the message.'},
      {title:'Implementation',text:'Frame capture is a time-sensitive part of optical decoding. The public C receiver uses the QNX Camera API; the Python transmitter produces the screen flashes. The case study emphasizes the relation between scheduling, capture, and decoding without claiming measured throughput or reliability.'},
      {title:'Integration & results',text:'The published Python pipeline uses a locally hosted Qwen model to produce an operator-friendly emergency summary. An SOS detection can launch a local dashboard. This was collaborative work by Omar, Zayd, and Adam. The visual is a conceptual transmitter/receiver link, with no real emergency traffic.'},
    ],
  },
  {
    id:'cubex',title:'CubeX Trio Open-Source 3D Printer Rebuild',shortTitle:'PRINTER',category:'HARDWARE / MOTION CONTROL',
    description:'An in-progress conversion of a discontinued CubeX Trio toward a repairable Marlin platform with modern controller electronics.',
    tags:['Marlin','SKR V1.4 Turbo','TMC2209','Motion control'],source:github+'CubeX-Trio-Revival',scene:'cubex',status:'Restoration in progress',
    architecture:['Original frame','SKR controller','Marlin firmware','Motion / hotend'],
    sections:[
      {title:'Overview',text:'The restoration preserves the original frame and useful motion hardware while replacing proprietary electronics with a BIGTREETECH SKR V1.4 Turbo, five TMC2209 drivers, and Marlin firmware. The initial target is a single-extruder Bowden configuration.'},
      {title:'Implementation & verification',text:'The public log documents controller installation, USB and TMC2209 UART communication, X/Y/Z and dual-Y movement, X/Y endstops and homing, 24 V hotend/thermistor/heater testing, PID tuning, fan polarity correction, and extruder direction correction. Each working subsystem reduces uncertainty in the next integration step.'},
      {title:'Results & remaining work',text:'The permanent hotend carriage, full bed reach, E-steps calibration, Z homing/probe integration, final travel configuration, and first calibration print remain pending in the public log. The motion study shows the proposed carriage layout. A first print remains pending.'},
    ],
  },
  {
    id:'mini-lysimeter',title:'Mini-Lysimeter Research Data Acquisition GUI',shortTitle:'DAQ',category:'RESEARCH / DATA ACQUISITION',
    description:'A Python acquisition interface connecting NI-DAQ and Arduino hardware to a repeatable research capture workflow.',
    tags:['Python','Tkinter','NI-DAQmx / NI 9219','Arduino'],scene:'daq',status:'Research instrumentation',
    architecture:['Sensors','NI-DAQ / Arduino','Python interface','Data capture'],
    sections:[
      {title:'Overview',text:'A researcher-facing Python/Tkinter GUI collects soil-test measurements including load, displacement, settlement, piston position, and sensor deflection. It integrates NI 9219 and Arduino data sources.'},
      {title:'Implementation',text:'A multithreaded acquisition workflow separates capture from the interface. Selectable multi-axis Matplotlib plots and dynamic graph views support experiment monitoring. Simulation and serial modes support development and hardware integration.'},
      {title:'Results & evidence',text:'Timestamped experiment folders and configurable CSV autosave organize captured data for researchers. These features are documented in the supplied Master Resume. The implementation is not public, so sampling and refresh rates are not presented as independently verified measurements.'},
    ],
  },
  {
    id:'robotic-car', title:'Wireless IoT Robotic Car & Hazard-Disposal Arm', shortTitle:'ROBOTICS', category:'EMBEDDED / ROBOTICS',
    description:'A salvaged RC chassis carries a four-servo arm. Wi-Fi handles the drive, while a handheld controller gives the operator direct control of the claw.',
    tags:['ESP8266','Arduino Uno','Blynk','C++'], source:github+'Wireless_IoT-Controlled_Robotic_Car',scene:'rover',status:'Team prototype · Simulated object handling',
    architecture:['Blynk and ESP8266','L298N and steering servo','Arduino Uno and four pots','Servo linkage and claw'],
    sections:[
      {title:'Reworking the chassis',text:'I led a three-person team building a vehicle to collect small stand-ins for hazardous material. We kept the rear DC drive and front steering axle of an RC car. Unreliable steering led us to replace the original actuator with an HS-322HD servo on a custom wooden mount.'},
      {title:'Two control systems',text:'Getting four arm joints to respond reliably through the phone was difficult. We kept the car on Blynk and put four potentiometers on a separate, wired Arduino Uno controller. That gave each joint a dedicated input.',points:['V0 sets the steering servo from 80° to 140°. V2 chooses reverse, stop or forward through the L298N.','A1, A2, A4 and A5 drive the base, left linkage, right linkage and claw on pins 6, 3, 5 and 9. Each reading maps 0–1023 to a 0–180° command.']},
      {title:'The pickup test',text:'The prototype demonstration shows the claw transferring green test pieces into the plastic tray. The virtual arena uses the same control split. It approximates linkage travel, traction, clearance and grip, with no connection to the physical car.'}
    ]
  },
  {
    id:'bcd-decoder',title:'BCD to Seven-Segment Decoder',shortTitle:'DECODER',category:'DIGITAL LOGIC / FPGA',
    description:'Four switches drive seven segments on a Blackboard FPGA. The path from a truth table to a working display runs through Karnaugh maps, Logisim and Verilog.',
    tags:['Verilog','Logisim','Vivado','Blackboard FPGA'],source:github+'BCD-to-7Segment-Decoder',scene:'decoder',status:'Implemented on Blackboard FPGA',
    architecture:['SW3 through SW0','Combinational Verilog','Active-low cathodes','Rightmost digit'],
    sections:[
      {title:'From digits to logic',text:'I wrote the required states of a through g for decimal digits 0–9, then minimized each output on a four-variable Karnaugh map. Six unused codes supplied the don’t-cares. For segment e, the entire expression reduces to z OR (x AND NOT y). A high result turns the lower-left segment off.'},
      {title:'Checking the equations',text:'I wired the terms in Logisim and compared the logged outputs with the truth table. In Verilog, continuous assignments drive the seven cathodes directly. The four digit enables stay at 1110, so only the rightmost common anode is selected. No clock or scan counter is needed.'},
      {title:'On the Blackboard',text:'After synthesis, implementation and bitstream generation in Vivado, I programmed the FPGA and checked all ten decimal digits with the board switches. These lab photographs show three of those checks.'}
    ]
  },
  {
    id:'simon-says',title:'Simon-Says Handheld Memory Game',shortTitle:'SIMON',category:'EMBEDDED / INTERACTION',
    description:'A wooden handheld memory game built around four buttons, four LEDs and a piezo speaker. One Arduino sketch turns the same hardware into four ways to play.',
    tags:['Arduino','C++','Inventor','Woodworking'], source:github+'simon-says-memory-game',scene:'simon',status:'Working handheld prototype',
    architecture:['Buttons','Arduino game state','LEDs, LCD and speaker','EEPROM'],
    sections:[
      {title:'Building the enclosure',text:'I designed and fabricated the wooden case with a row of four pushbuttons under matching indicator LEDs. A removable back gives access to the Arduino, shield, wiring and LCD backpack. The display leaves both lines free for prompts, scores and lives.'},
      {title:'One sequence, four modes',text:'The sketch adds a random step each round. Classic checks the original order. Speed starts a fresh three-second deadline for every press. Reverse reads the sequence backwards. Stealth teaches the four pitches, then removes the light cues.',points:['Yellow, green, red and blue play G3, C4, E4 and G5. Each cue lasts 300 ms.','The pause between cues starts at 390 ms and falls by 10 ms per level to a 100 ms minimum.','A wrong press or timeout costs one of three lives. The firmware still extends the sequence after a miss.']},
      {title:'Remembering a run',text:'At game over the sketch scores the current level minus one and keeps the best score in EEPROM. The browser stores that record locally when storage is available. It shortens startup, adds immediate restart and mute controls, and follows the firmware’s tone-only feedback in Stealth.'}
    ]
  },
];

export const featuredProjects=['fifo','fpga-arithmetic','lumalink','mini-lysimeter','emg','cubex','robotic-car','bcd-decoder','simon-says'].map(id=>projects.find(p=>p.id===id)!);

export interface AdditionalProject {title:string;status:string;tags:string;description:string;source?:string;}
export const additionalProjects:AdditionalProject[] = [
  {title:'JPacman Software Engineering Team Project',status:'In progress',tags:'Java · Git · Jira · Confluence',description:'Working in a three-person Agile team through a planned six two-week sprint cycle. Contributing to requirements, work allocation, implementation, testing, and documentation for movement, collisions, scoring, and ghost behavior.'},
  {title:'CU-MSA Volunteer Application Automation',status:'Engineering automation',tags:'Google Apps Script · Forms · Sheets · Gmail',description:'Routed applicant data to committee-specific spreadsheets while preserving role and committee preferences. Automated applicant email templates for coordinator, committee-member, and general-member paths.'},
  {title:'Verbal-Responsive Robot Dog Prototype',source:github+'verbal-responsive-robot-dog',status:'In progress',tags:'Arduino / C++ · Sensors · LCD · CAD',description:'Prototyped sensor experiments and an expressive LCD with state-based facial expressions. Voice, vision, speech, and autonomous navigation remain planned extensions.'},
];
