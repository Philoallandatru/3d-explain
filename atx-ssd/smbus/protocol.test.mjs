import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOST, TARGET, PEER, crc8, level, makeTrace, scenarios } from './protocol.mjs';

const bytes=trace=>trace.groups.filter(field=>field.kind==='byte');
const decode=(trace,field)=>field.bits.slice(0,8).reduce((value,i)=>(value<<1)|level(trace.frames[i].sda),0);
const ack=(trace,field)=>trace.frames[field.bits[8]];

test('all 15 §6.5 command formats match their byte and repeated-START sequences',()=>{
  const expected={
    quick:[0x90], 'send-byte':[0x90,0x12], 'receive-byte':[0x91,0x34],
    'write-byte':[0x90,0x12,0x34], 'write-word':[0x90,0x12,0x34,0x12],
    'read-byte':[0x90,0x12,'Sr',0x91,0x34], 'read-word':[0x90,0x12,'Sr',0x91,0x34,0x12],
    process:[0x90,0x12,0x34,0x12,'Sr',0x91,0x56,0x78],
    'block-read':[0x90,0x12,'Sr',0x91,3,0x34,0x12,0x56], 'block-write':[0x90,0x12,3,0x34,0x12,0x56],
    'block-process':[0x90,0x12,2,0x34,0x12,'Sr',0x91,3,0x56,0x78,0x9a],
    'write-32':[0x90,0x12,0x34,0x12,0x56,0x78], 'read-32':[0x90,0x12,'Sr',0x91,0x34,0x12,0x56,0x78],
    'write-64':[0x90,0x12,0x34,0x12,0x56,0x78,0x9a,0xbc,0xde,0xf0],
    'read-64':[0x90,0x12,'Sr',0x91,0x34,0x12,0x56,0x78,0x9a,0xbc,0xde,0xf0],
  };
  assert.equal(Object.keys(expected).length,15);
  for(const [id,pattern] of Object.entries(expected)){
    const trace=makeTrace(id,false);
    const fields=trace.groups.filter(field=>!['idle','start','stop'].includes(field.kind));
    assert.deepEqual(fields.map(field=>field.kind==='restart'?'Sr':decode(trace,field)),pattern,id);
    assert.equal(trace.groups.at(-1).kind,'stop',id);
    const packet=bytes(trace);
    assert.equal(ack(trace,packet.at(-1)).sda,packet.at(-1).owner===HOST?TARGET:0,id);
  }
});

test('every byte has eight samples and an ACK slot, with data stable while SCL is high',()=>{
  for(const id of Object.keys(scenarios))for(const usePec of [true,false]){
    const trace=makeTrace(id,usePec);
    if(id==='electrical')continue;
    for(const field of bytes(trace)){
      assert.equal(field.bits.length,9,id);
      for(const i of field.bits){
        const frame=trace.frames[i];
        assert.equal(frame.scl,0,id);
        assert.notEqual(trace.frames[i-1].scl,0,id);
        assert.equal(frame.sda,trace.frames[i-1].sda,id);
      }
      assert.equal(decode(trace,field),field.value,id);
      assert.equal(ack(trace,field).actor,field.receiver,id);
      assert.equal(level(ack(trace,field).sda),Number(field.nack),id);
    }
    for(const [i,frame] of trace.frames.entries()){
      if(i===0)continue;
      const before=trace.frames[i-1];
      if(!frame.scl&&!before.scl&&level(frame.sda)!==level(before.sda)){
        assert.ok(['start','restart','stop'].includes(frame.event),`${id} unexpected edge at ${i}`);
        assert.equal(level(frame.sda),Number(frame.event==='stop'),id);
      }
    }
  }
});

test('CRC-8/SMBUS known vector and read/write PEC ownership and NACK',()=>{
  assert.equal(crc8(Buffer.from('123456789')),0xf4);
  const baseline=makeTrace('read-word'), data=bytes(baseline);
  assert.deepEqual(data.map(field=>field.value),[0x90,0x12,0x91,0x34,0x12,0xff]);
  assert.equal(ack(baseline,data.at(-2)).sda,HOST);
  assert.equal(ack(baseline,data.at(-1)).sda,0);
  const write=makeTrace('write-word'), writePec=bytes(write).at(-1);
  assert.equal(writePec.owner,HOST);
  assert.equal(ack(write,writePec).sda,TARGET);
  const error=makeTrace('pec-error',false), badPec=bytes(error).at(-1);
  assert.equal(bytes(error).find(field=>field.corrupt).value,0x35);
  assert.equal(badPec.pec.expected,0xea);
  assert.equal(badPec.pec.value,0xff);
  assert.equal(ack(error,badPec).sda,0);
});

test('arbitration, stretching, timeout, and absent target remain distinguishable electrically',()=>{
  const arbitration=makeTrace('arbitration');
  const lost=arbitration.frames.findIndex(frame=>frame.sample&&frame.loss);
  assert.ok(lost>0);
  assert.equal(arbitration.frames[lost].sda,PEER);
  assert.ok(arbitration.frames.slice(lost).every(frame=>!((frame.sda|frame.scl)&HOST)));
  const stretch=makeTrace('stretch'), extended=stretch.frames.findIndex(frame=>frame.event==='stretch');
  assert.equal(stretch.frames[extended-1].scl,HOST|TARGET);
  assert.equal(stretch.frames[extended].scl,TARGET);
  assert.equal(stretch.frames[extended+1].scl,0);
  assert.ok(stretch.frames[extended+1].sample);
  const timeout=makeTrace('timeout');
  assert.equal(timeout.frames.find(frame=>frame.event==='timeout').scl,TARGET);
  assert.equal(timeout.frames.find(frame=>frame.event==='recover').scl,0);
  assert.equal(timeout.frames.at(-1).event,'stop');
  const nack=makeTrace('nack');
  assert.equal(bytes(nack).length,1);
  assert.equal(ack(nack,bytes(nack)[0]).sda,0);
});

test('optional management exchanges carry the defined addresses and respect independent signals',()=>{
  const alert=makeTrace('alert',false), response=bytes(alert);
  assert.deepEqual(response.map(field=>field.value),[0x19,0x90]);
  assert.equal(alert.frames[response[1].bits[8]].alert,TARGET);
  assert.equal(alert.frames.at(-1).alert,0);
  const notify=makeTrace('notify'), notification=bytes(notify);
  assert.deepEqual(notification.map(field=>field.value),[0x10,0x90,1,0]);
  assert.ok(notification.every(field=>field.clock===TARGET&&ack(notify,field).sda===HOST));
  const arp=makeTrace('arp',false), fields=bytes(arp);
  assert.equal(fields.filter(f=>f.pec).length,3);
  assert.ok(fields.filter(f=>f.pec).every(f=>f.pec.value===f.pec.expected));
  assert.deepEqual(fields.filter(f=>f.address!==undefined).map(f=>f.value),[0xc2,0xc2,0xc3,0xc2,0xc2]);
  assert.deepEqual(fields.filter(f=>f.label.startsWith('计数')).map(f=>f.value),[17,17]);
  assert.equal(fields.at(-1).nack,true);
});
