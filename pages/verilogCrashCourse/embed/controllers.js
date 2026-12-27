'use strict';

(() => {
  function heading(label, action, clk, rst) {
    band(8, label, rst ? 'Next edge resets every register, including the outputs.' : action);
    pin(774, 23, 74, 'clk', clk, 'Every register samples its input on the rising edge of clk.');
    pin(860, 23, 74, 'rst', rst, 'Synchronous reset has priority over every enable on the next rising edge.');
  }

  // Q is the current register. The preview uses the very same next() as Step.
  function register(x, y, width, label, current, next, description, enabled) {
    const left = x - width / 2;
    probe(description);
    box(left, y, width, 78, 'storage');
    shape('M' + (left + 12) + ' ' + (y + 78) + 'l7 -9 7 9');
    text(x, y + 16, label, 'key');
    text(x, y + 39, current, 'value');
    text(x, y + 61, 'Next  ' + next, enabled ? 'key-active' : 'sm');
    end();
  }

  function status(q, d, y) {
    for (const [key, x, info] of [
      ['busy', 88, 'Goes high when the controller accepts start.'],
      ['done', 218, 'Pulses for one cycle when the output registers capture the result.']
    ]) {
      register(x, y, 108, key, q[key], d[key], info, q[key] !== d[key]);
      arrow('M' + x + ' ' + (y + 78) + 'V499', q[key]);
      pin(x - 46, 511, 92, key, q[key], info);
    }
  }

  const initialHamming = () => ({
    state: 'IDLE', busy: 0, done: 0,
    ld_inputs: 0, shift_en: 0, dec_ctr: 0, add_lsb: 0, hold_result: 0,
    shift_reg: 0, bit_ctr: 0, ones_accum: 0, ones_out: 0
  });

  function nextHamming(q, i) {
    if (i.rst) return initialHamming();
    const d = {...q};
    // The datapath sees the *old* control registers, including on the
    // transition to HOLD when the enables are high but bit_ctr is zero.
    if (q.ld_inputs) {
      d.shift_reg = i.data_in;
      d.bit_ctr = 16;
      d.ones_accum = 0;
    } else if (q.bit_ctr) {
      if (q.add_lsb && bit(q.shift_reg, 0)) d.ones_accum++;
      if (q.shift_en) d.shift_reg >>>= 1;
      if (q.dec_ctr) d.bit_ctr--;
    }
    if (q.hold_result) d.ones_out = q.ones_accum;

    switch (q.state) {
      case 'IDLE':
        if (i.start) Object.assign(d, {state: 'LOAD', ld_inputs: 1, busy: 1});
        break;
      case 'LOAD':
        Object.assign(d, {state: 'LOOP', ld_inputs: 0});
        break;
      case 'LOOP':
        d.shift_en = d.dec_ctr = d.add_lsb = 1;
        if (!q.bit_ctr) Object.assign(d, {state: 'HOLD', hold_result: 1});
        break;
      case 'HOLD':
        d.shift_en = d.dec_ctr = d.add_lsb = d.hold_result = 0;
        Object.assign(d, {state: 'DONE', done: 1});
        break;
      case 'DONE':
        d.busy = d.done = 0;
        if (!i.start) d.state = 'IDLE';
        break;
    }
    return d;
  }

  function hammingAction(q, i) {
    switch (q.state) {
      case 'IDLE': return i.start ? 'Next edge sets ld_inputs. The following edge loads data_in.' : 'Raise start to begin counting.';
      case 'LOAD': return 'Next edge loads data_in and sets bit_ctr to 16.';
      case 'LOOP':
        if (!q.bit_ctr) return 'No bits left. The zero flag blocks a seventeenth shift.';
        if (!q.shift_en) return 'Next edge sets the three enables. The first shift comes one edge later.';
        return bit(q.shift_reg, 0) ? 'The low bit is 1. Count it before shifting right.' : 'The low bit is 0. Shift right without incrementing ones_accum.';
      case 'HOLD': return 'Next edge copies ones_accum to ones_out and raises done.';
      case 'DONE': return i.start ? 'Lower start to return to IDLE.' : 'Next edge returns to IDLE. The output keeps its value.';
    }
  }

  const controlHints = {
    ld_inputs: 'Load data_in, clear ones_accum and set bit_ctr to 16 on the same edge.',
    shift_en: 'Shift right by one bit, filling with zero, while bit_ctr is nonzero.',
    dec_ctr: 'Subtract one from bit_ctr while it is nonzero.',
    add_lsb: 'Increment ones_accum only if shift_reg[0] is 1 and bit_ctr is nonzero.',
    hold_result: 'Copy the completed count to ones_out on the next rising edge.'
  };

  designs.hamming = {
    title: 'hamming_weight',
    bitOutputs: ['busy', 'done'],
    inputs: {data_in: 45, start: 1, rst: 0},
    widths: {data_in: 16, start: 1, rst: 1},
    height: 538,
    hint: 'Step once, then lower start. Watch the current control bits drive the next register values.',
    initial: initialHamming,
    next: nextHamming,
    values: ({state, busy, done, shift_reg, bit_ctr, ones_accum, ones_out}) =>
      ({state, busy, done, shift_reg, bit_ctr, ones_accum, ones_out}),
    draw(q, i, clk) {
      const d = nextHamming(q, i);
      const lsb = bit(q.shift_reg, 0), zero = Number(!q.bit_ctr);
      const load = q.ld_inputs && !i.rst, shift = q.shift_en && !zero && !i.rst;
      const capture = q.hold_result && !i.rst;
      heading('HAMMING WEIGHT', hammingAction(q, i), clk, i.rst);
      pin(101, 64, 104, 'start', i.start, 'Pulse start for one rising edge in IDLE.');
      pin(584, 64, 172, 'data_in', i.data_in, '', 16);
      arrow('M153 76V100', i.start);
      arrow('M670 76V100', load);

      box(18, 100, 270, 364, 'chip');
      text(153, 119, 'Controller', 'name');
      register(153, 137, 238, 'state [2:0]', q.state, d.state,
        'State changes and control updates happen together. The datapath still sees the old control bits.', q.state !== d.state);
      text(100, 238, 'Control register', 'sm');
      text(190, 238, 'Now', 'sm');
      text(248, 238, 'Next', 'sm');
      Object.keys(controlHints).forEach((key, row) => {
        const y = 261 + row * 24;
        probe(controlHints[key]);
        box(34, y - 11, 238, 22, q[key] ? 'pin on' : 'band', 3);
        text(100, y, key, 'key');
        text(190, y, q[key], q[key] ? 'key-active' : 'key');
        text(248, y, d[key], 'key');
        end();
      });
      status(q, d, 379);

      // The common load wire fans out to all three working registers.
      wire('M499 118V150 M499 158V228 M499 236V261 M499 269V323', q.ld_inputs);
      const controls = {ld_inputs: 118, shift_en: 154, dec_ctr: 232, add_lsb: 350, hold_result: 440};
      for (const [key, y] of Object.entries(controls)) {
        arrow('M288 ' + y + 'H534', q[key]);
        pin(316, y, 146, key, q[key], controlHints[key]);
      }
      dot(499, 118, q.ld_inputs);
      for (const y of [209, 323]) {
        arrow('M499 ' + y + 'H534', q.ld_inputs);
        dot(499, y, q.ld_inputs);
      }
      arrow('M534 265H288', zero);
      pin(316, 265, 146, 'ctr_is_zero', zero, 'Feedback to LOOP. When bit_ctr is zero, stop shifting and prepare to capture the result.');
      arrow('M806 139H878V350H806', lsb);
      pin(815, 232, 126, 'lsb_is_one', lsb, 'This wire is shift_reg[0]. The accumulator reads it before the shift.');
      arrow('M670 380V404', capture);
      arrow('M670 482V499', q.done);

      const word = n => bin(n, 16).match(/..../g).join(' ');
      register(670, 100, 272, 'shift_reg [15:0]', word(q.shift_reg), word(d.shift_reg),
        'The rightmost bit reaches ones_accum. Each shift drops this bit and inserts a zero on the left.', load || shift);
      register(670, 201, 272, 'bit_ctr [4:0]', q.bit_ctr, d.bit_ctr,
        'Bits remaining. The controller tests the current count, before the decrement.', load || shift);
      register(670, 302, 272, 'ones_accum [4:0]', q.ones_accum, d.ones_accum,
        'The number of ones seen so far. Loading a new word clears this register.', load || (shift && lsb));
      register(670, 404, 272, 'ones_out [4:0]', q.ones_out, d.ones_out,
        'The previous result stays here while the next word is processed.', capture);
      pin(598, 511, 144, 'ones_out', q.ones_out, '', 5);
    }
  };

  const emptyBatch = {min_reg: 255, max_reg: 0, sum_reg: 0, count_reg: 0};
  const initialStats = () => ({
    state: 'S_IDLE', busy: 0, done: 0, ...emptyBatch, min_out: 0, max_out: 0, sum_out: 0
  });

  function statsControls(q, i) {
    return {
      start_new: (q.state === 'S_IDLE') & i.start,
      take_sample: (q.state === 'S_RUN') & i.sample_valid,
      last_flag: Number(q.state === 'S_LATCH')
    };
  }

  function nextStats(q, i) {
    if (i.rst) return initialStats();
    const {start_new, take_sample, last_flag} = statsControls(q, i);
    const d = {...q, done: last_flag};
    if (start_new) {
      Object.assign(d, emptyBatch, {state: 'S_RUN', busy: 1});
    } else if (take_sample) {
      d.min_reg = Math.min(q.min_reg, i.sample_in);
      d.max_reg = Math.max(q.max_reg, i.sample_in);
      d.sum_reg += i.sample_in;
      d.count_reg = (q.count_reg + 1) & 7;
      if (q.count_reg === 7) d.state = 'S_LATCH';
    } else if (last_flag) {
      d.min_out = q.min_reg;
      d.max_out = q.max_reg;
      d.sum_out = q.sum_reg;
      d.busy = 0;
      d.state = 'S_DONE';
    } else if (q.state === 'S_DONE') {
      d.state = 'S_IDLE';
    }
    return d;
  }

  function statsAction(q, i) {
    switch (q.state) {
      case 'S_IDLE': return i.start ? 'Next edge clears the working registers. Sampling starts one edge later.' : 'Raise start to begin a batch of eight samples.';
      case 'S_RUN':
        if (!i.sample_valid) return 'No sample this edge. The count and working registers hold.';
        if (q.count_reg === 7) return 'Sample 8 wraps count_reg to 0. The outputs wait one more edge.';
        return 'Next edge accepts sample ' + (q.count_reg + 1) + ' of 8. All three paths use the same byte.';
      case 'S_LATCH': return 'Next edge copies all three results to the outputs and raises done.';
      case 'S_DONE': return 'The batch is complete. Next edge lowers done and returns to S_IDLE.';
    }
  }

  designs.stats = {
    title: 'stats8_structured',
    bitOutputs: ['busy', 'done'],
    inputs: {sample_in: 5, sample_valid: 1, start: 1, rst: 0},
    widths: {sample_in: 8, sample_valid: 1, start: 1, rst: 1},
    height: 538,
    hint: 'Step once, lower start, then try changing sample_in. Only valid samples advance the count.',
    initial: initialStats,
    next: nextStats,
    values: ({state, busy, done, count_reg, min_out, max_out, sum_out}) =>
      ({state, busy, done, count_reg, min_out, max_out, sum_out}),
    draw(q, i, clk) {
      const d = nextStats(q, i);
      const {start_new, take_sample, last_flag} = statsControls(q, i);
      const take = take_sample && !i.rst, capture = last_flag && !i.rst;
      heading('EIGHT SAMPLES', statsAction(q, i), clk, i.rst);
      pin(36, 64, 88, 'start', i.start, 'Sample start in S_IDLE to begin a new batch.');
      pin(136, 64, 140, 'sample_valid', i.sample_valid, 'In S_RUN, raise sample_valid to count the sample on the next rising edge.');
      arrow('M80 76V100', i.start);
      arrow('M206 76V100', i.sample_valid);
      box(18, 100, 270, 364, 'chip');
      text(153, 121, 'Controller', 'name');
      register(88, 143, 108, 'state [1:0]', q.state, d.state,
        'S_IDLE waits for start. S_RUN accepts eight samples. S_LATCH copies results. S_DONE returns to S_IDLE.', q.state !== d.state);
      register(218, 143, 108, 'count_reg', bin(q.count_reg, 3), bin(d.count_reg, 3),
        'This three-bit counter wraps from 111 to 000 when sample 8 arrives.', take || start_new);
      probe('The helper wires depend on the current state and inputs. Try changing sample_valid between clock edges.');
      box(34, 241, 238, 116, 'gate');
      text(153, 260, 'Control logic', 'name');
      text(153, 284, 'In S_IDLE with start', start_new ? 'key-active' : 'operation');
      text(153, 310, 'In S_RUN with sample_valid', take_sample ? 'key-active' : 'operation');
      text(153, 336, 'In S_LATCH', last_flag ? 'key-active' : 'operation');
      end();
      status(q, d, 379);

      // Shared enable lines. Only dots indicate electrical connections.
      pin(610, 64, 152, 'sample_in', i.sample_in, '', 8);
      wire('M686 76V94 M516 94H856', take);
      dot(686, 94, take);
      wire('M288 204H812', start_new);
      wire('M288 238H835', take_sample);
      wire('M288 375H812', last_flag);
      pin(299, 204, 138, 'start_new', start_new, 'S_IDLE and start. Initialize the working registers without clearing the previous outputs.');
      pin(299, 238, 138, 'take_sample', take_sample, 'S_RUN and sample_valid. Accept the byte on the next rising edge.');
      pin(299, 375, 138, 'last_flag', last_flag, 'S_LATCH. Copy the working values into all three output registers on the next edge.');

      for (const [name, x, width, expression, candidate, info] of [
        ['min', 516, 8, 'min(' + q.min_reg + ', ' + i.sample_in + ')', Math.min(q.min_reg, i.sample_in), 'Start at 255. Replace the minimum only when the accepted byte is smaller.'],
        ['max', 686, 8, 'max(' + q.max_reg + ', ' + i.sample_in + ')', Math.max(q.max_reg, i.sample_in), 'Start at zero. Replace the maximum only when the accepted byte is larger.'],
        ['sum', 856, 11, q.sum_reg + ' + ' + i.sample_in, q.sum_reg + i.sample_in, 'Eleven bits can hold the largest sum of eight bytes, 2040.']
      ]) {
        const reg = name + '_reg', out = name + '_out', bits = ' [' + (width - 1) + ':0]';
        arrow('M' + x + ' 94V116', take);
        probe(info + ' The operator computes a candidate even while sample_valid is low.');
        box(x - 65, 116, 130, 58, 'gate', 12);
        text(x, 133, expression, 'operation');
        text(x, 156, candidate, 'value');
        end();
        const lastColumn = name === 'sum';
        const dataPath = lastColumn ? 'V259' : 'V200m0 8V234m0 8V259';
        const feedback = lastColumn ? 'V145' : 'V242m0 -8V208m0 -8V145';
        arrow('M' + x + ' 174' + dataPath, take);
        arrow('M' + (x - 44) + ' 204V234m0 8V259', start_new);
        arrow('M' + (x - 21) + ' 238V259', take_sample);
        arrow('M' + (x - 44) + ' 375V398', last_flag);
        dot(x - 44, 204, start_new);
        dot(x - 21, 238, take_sample);
        dot(x - 44, 375, last_flag);
        register(x, 259, 142, reg + bits, q[reg], d[reg], info, !i.rst && (start_new || take));
        arrow('M' + x + ' 337' + (lastColumn ? 'V398' : 'V371m0 8V398'), capture);
        arrow('M' + x + ' 353h82' + feedback + 'h-17', take);
        dot(x, 353, take || capture);
        register(x, 398, 142, out + bits, q[out], d[out],
          'The output keeps its previous value until last_flag is high on a rising edge.', capture);
        arrow('M' + x + ' 476V499', q.done);
        pin(x - 65, 511, 130, out, q[out], '', width);
      }
    }
  };
})();
