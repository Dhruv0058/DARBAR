import assert from 'node:assert/strict';
import test from 'node:test';
import {parseVoice} from '../src/voice.ts';

test('voice parser interprets common quantities and rates while leaving unknown rates blank',()=>{
  assert.deepEqual(parseVoice('two kilo rice at one hundred rupees'),{name:'rice',quantity:2,unit:'kilo',rate:100});
  assert.deepEqual(parseVoice('दो किलो चावल का सौ रुपये'),{name:'चावल',quantity:2,unit:'किलो',rate:100});
  assert.equal(parseVoice('Fuel १५० रुपये').rate,150);
  assert.equal(parseVoice('Something for later').rate,undefined);
});
