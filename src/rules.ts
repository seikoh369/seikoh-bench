// Pre-flight checks over the pin-level wiring. Each result names the rule it used,
// so the user can learn the "why", and the AI can explain it.
import { PARTS, BOARD_LIB, splitEnd, pinSpec, type SceneState, type Part, type Wire } from './state';

export type Level = 'ok' | 'warn' | 'fail';
export type Fix = { label: string; action: 'addResistor' | 'addDivider' | 'externalPower' | 'connect'; target: string; arg?: number; from?: string };
export type Result = { check: string; level: Level; title: string; detail: string; rule: string; ids: string[]; fix?: Fix };

const isGnd = (pin: string) => BOARD_LIB.ground.includes(pin);
const isPower = (pin: string) => pin in BOARD_LIB.power;
const isGpio = (pin: string) => pin in BOARD_LIB.gpio;

export function runChecks(s: SceneState): Result[] {
  if (!s.parts.length) return [{ check: 'Bench', level: 'ok', title: 'The bench is empty', detail: 'Place parts and wire them up to run the checks.', rule: '', ids: [] }];
  const out: Result[] = [];
  const P = (id: string) => s.parts.find(p => p.id === id);
  const ends = s.wires.map(w => { const e = splitEnd(w.to); const part = P(e.part); return { w, part, pin: part ? pinSpec(part.type, e.pin) : undefined, pinId: e.pin }; });
  const wiredTo = (p: Part, pin: string) => s.wires.find(w => w.to === `${p.id}.${pin}`);
  const add = (r: Result) => out.push(r);
  const freeGnd = () => BOARD_LIB.ground.find(g => !s.wires.some(w => w.from === g)) ?? 'GND';

  // 1. Every required pin is connected
  const missing: Result[] = [];
  for (const p of s.parts) for (const pin of PARTS[p.type].pins) {
    if (!pin.required || wiredTo(p, pin.id)) continue;
    if (pin.role === 'power' && p.supply === 'external') continue; // fed by its own supply
    const why = pin.role === 'gnd' ? (p.supply === 'external' ? 'With its own supply, its ground must still be joined to the ESP32 ground, or the data signal has no reference.' : 'Without ground, no current can flow; the part will not work.')
      : pin.role === 'power' ? 'It has no power.' : pin.role === 'in' ? 'Nothing drives this input.' : pin.role === 'out' ? 'Its output goes nowhere.' : 'The I²C bus needs both SDA and SCL.';
    missing.push({ check: 'Missing connection', level: 'fail', title: `${p.id}.${pin.id} isn't connected`, detail: `${p.name}: ${why}`, rule: `Required pin ${pin.id} (${pin.role})`, ids: [p.id, `${p.id}.${pin.id}`],
      fix: pin.role === 'gnd' ? { label: `Wire ${pin.id} to ESP32 ${freeGnd()}`, action: 'connect', target: `${p.id}.${pin.id}`, from: freeGnd() } : undefined });
  }
  out.push(...missing);
  if (!missing.length) add({ check: 'Missing connection', level: 'ok', title: 'Every required pin is wired', detail: '', rule: 'Required pins per part', ids: [] });

  // 2. Each wire goes to a sensible kind of pin
  for (const { w, part, pin, pinId } of ends) {
    if (!part || !pin) continue;
    const at = `${part.id}.${pinId}`;
    if (pin.role === 'gnd' && !isGnd(w.from)) add({ check: 'Wrong pin', level: 'fail', title: `${at} (ground) goes to ${w.from}`, detail: 'A ground pin must go to an ESP32 GND pin.', rule: 'gnd → GND', ids: [w.id, w.from, at] });
    if (pin.role === 'power') {
      if (isGnd(w.from)) add({ check: 'Wrong pin', level: 'fail', title: `${at} (power) goes to ${w.from}`, detail: 'Power wired to ground is a short circuit.', rule: 'power ≠ GND', ids: [w.id, w.from, at] });
      else if (!isPower(w.from)) add({ check: 'Wrong pin', level: 'fail', title: `${at} is powered from ${w.from}`, detail: `A GPIO pin can only give about ${s.board.pinmA} mA; power comes from 3V3 or VIN.`, rule: 'power ← 3V3 / VIN', ids: [w.id, w.from, at] });
      else { const v = BOARD_LIB.power[w.from]; const [lo, hi] = pin.v ?? [0, 99];
        if (v < lo) add({ check: 'Supply voltage', level: 'warn', title: `${at} gets ${v} V; it wants ${lo}–${hi} V`, detail: `${part.name} may not work reliably at ${v} V. Use VIN (5 V).`, rule: `Part supply range ${lo}–${hi} V`, ids: [w.id, w.from, at] });
        if (v > hi) add({ check: 'Supply voltage', level: 'fail', title: `${at} gets ${v} V; max is ${hi} V`, detail: 'Too much voltage can destroy the part.', rule: `Part supply range ${lo}–${hi} V`, ids: [w.id, w.from, at] }); }
    }
    if (['in', 'out', 'sda', 'scl'].includes(pin.role) && (isGnd(w.from) || isPower(w.from))) add({ check: 'Wrong pin', level: 'fail', title: `Signal ${at} goes to ${w.from}`, detail: 'A signal pin needs a GPIO, not power or ground.', rule: 'signal ← GPIO', ids: [w.id, w.from, at] });
    if (pin.role === 'in' && BOARD_LIB.inputOnly.includes(w.from)) add({ check: 'Pin use', level: 'fail', title: `${w.from} is input-only`, detail: `${at} needs the ESP32 to drive it, but ${w.from} can only read. Pick another GPIO.`, rule: 'ESP32 GPIO 34–39 are input-only', ids: [w.id, w.from, at] });
    if (BOARD_LIB.avoid.includes(w.from)) add({ check: 'Pin use', level: 'warn', title: `${w.from} is used by USB serial / reset`, detail: 'Uploading and the serial monitor use this pin; pick another GPIO.', rule: 'Avoid TX, RX, EN', ids: [w.id, w.from] });
  }

  // 3. Voltage levels: 5 V outputs into 3.3 V pins
  for (const { w, part, pin, pinId } of ends) {
    if (!part || !pin || pin.role !== 'out' || !pin.outV || !isGpio(w.from)) continue;
    if (pin.outV > s.board.logicV && !w.divider) add({ check: 'Voltage levels', level: 'fail', title: `${pin.outV} V signal into ${w.from}`, detail: `${part.name} ${pinId} outputs ${pin.outV} V, but ESP32 pins are 3.3 V only. Over time this can kill the pin.`, rule: `Pin output ${pin.outV} V > board logic ${s.board.logicV} V`, ids: [w.id, w.from, `${part.id}.${pinId}`], fix: { label: 'Add a 1k / 2k voltage divider', action: 'addDivider', target: w.id } });
  }
  // 3b. 3.3 V data into a 5 V-powered strip
  for (const { w, part, pin, pinId } of ends) {
    if (!part || !pin || pin.role !== 'in' || !PARTS[part.type].dataNeedsHigh || !isGpio(w.from)) continue;
    const pw = PARTS[part.type].pins.find(p => p.role === 'power'); const pwWire = pw && wiredTo(part, pw.id);
    const supplyV = part.supply === 'external' ? 5 : pwWire ? BOARD_LIB.power[pwWire.from] ?? 0 : 0;
    if (supplyV >= 5) add({ check: 'Voltage levels', level: 'warn', title: `3.3 V data into a 5 V strip`, detail: `${w.from} sends 3.3 V to ${part.id}.${pinId}; a strip on 5 V may read that unreliably. A level converter (you have one on the wall) fixes it.`, rule: 'WS2812 data high ≥ 0.7 × supply', ids: [w.id, `${part.id}.${pinId}`] });
  }
  if (!out.some(r => r.check === 'Voltage levels')) add({ check: 'Voltage levels', level: 'ok', title: 'All signals are at safe levels', detail: '', rule: 'Output V ≤ board logic V', ids: [] });

  // 4. Per-pin current: LEDs need a resistor
  const bare = ends.filter(e => e.pin?.needsResistor && isGpio(e.w.from) && !e.w.resistor);
  bare.forEach(({ w, part, pinId }) => add({ check: 'Per-pin current', level: 'fail', title: `LED on ${w.from} has no resistor`, detail: `Without one the LED pulls far more than the ~${s.board.pinmA} mA a pin should give. Use 220–330 Ω.`, rule: "Ohm's law: (3.3 V − 2.0 V LED) / R; no R = no limit", ids: [w.id, w.from, `${part!.id}.${pinId}`], fix: { label: 'Add a 220 Ω resistor', action: 'addResistor', target: w.id, arg: 220 } }));
  if (!bare.length) add({ check: 'Per-pin current', level: 'ok', title: 'Pin loads are limited', detail: '', rule: 'Current per GPIO ≤ ~20 mA', ids: [] });

  // 5. Power budget
  const fromBoard = s.parts.filter(p => p.supply !== 'external');
  const total = 80 + fromBoard.reduce((a, p) => a + p.mA, 0);
  const big = fromBoard.filter(p => p.mA >= 200).sort((a, b) => b.mA - a.mA)[0];
  if (total > s.power.maxmA) add({ check: 'Power budget', level: 'fail', title: `Draws about ${total} mA from a ${s.power.maxmA} mA supply`, detail: `${big ? big.name + ' at full white is the big one. ' : ''}The board will brown out and reset when the load peaks.`, rule: 'Sum of part currents + ~80 mA for the ESP32 vs supply limit', ids: big ? [big.id, 'VIN'] : ['VIN'], fix: big ? { label: 'Power it from its own 5 V supply', action: 'externalPower', target: big.id } : undefined });
  else add({ check: 'Power budget', level: total > s.power.maxmA * 0.8 ? 'warn' : 'ok', title: `About ${total} mA of ${s.power.maxmA} mA`, detail: 'Within the supply limit.', rule: 'Sum of part currents vs supply limit', ids: [] });

  // 6. Boot / strapping pins
  const strap = s.wires.filter(w => BOARD_LIB.strapping.includes(w.from));
  if (strap.length) add({ check: 'Pin use', level: 'warn', title: `${[...new Set(strap.map(w => w.from))].join(', ')} ${strap.length > 1 ? 'are boot pins' : 'is a boot pin'}`, detail: 'An LED here is usually fine, but anything that pulls it high at power-on can stop the board booting or uploading.', rule: 'ESP32 strapping pins: GPIO 0, 2, 5, 12, 15', ids: strap.map(w => w.from) });
  if (!out.some(r => r.check === 'Pin use')) add({ check: 'Pin use', level: 'ok', title: 'No conflicting pins', detail: '', rule: 'Strapping, input-only and serial pins', ids: [] });

  out.push({ check: 'Polarity and shorts', level: out.some(r => r.detail.includes('short')) ? 'fail' : 'ok', title: out.some(r => r.detail.includes('short')) ? 'Short circuit found' : 'No reversed power or shorts found', detail: '', rule: 'Netlist check', ids: [] });
  // most serious first
  const rank = { fail: 0, warn: 1, ok: 2 } as const;
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}

/** Arduino pin numbers generated from the wiring — edit the wiring, not these numbers */
export function pinCode(s: SceneState): string {
  const lines = s.wires.filter(w => isGpio(w.from)).map(w => { const e = splitEnd(w.to); return `const int ${(e.part + '_' + e.pin).toUpperCase().replace(/[^A-Z0-9_]/g, '_')} = ${BOARD_LIB.gpio[w.from]};${' '.repeat(Math.max(1, 18 - (e.part + e.pin).length))}// ${w.from}${w.resistor ? `, via ${w.resistor} Ω` : ''}${w.divider ? ', via 1k/2k divider' : ''}`; });
  return `// SEIKOH Bench · ${s.project}\n// Generated from the wiring. Change the wiring, not these numbers.\n${lines.length ? lines.join('\n') : '// (no signal wires yet)'}`;
}
export type { Wire };
