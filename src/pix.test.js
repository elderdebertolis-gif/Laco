import test from 'node:test';
import assert from 'node:assert/strict';
import {crc16,pixPayload} from './pix.js';
test('CRC16 CCITT e Pix com valor em centavos',()=>{
  assert.equal(crc16('123456789'),'29B1');
  const payload=pixPayload({key:'123e4567-e12b-12d1-a456-426655440000',recipient:'João Silva',city:'São Paulo'},12345);
  assert.ok(payload.includes('5406123.45'));assert.ok(payload.includes('JOAO SILVA'));assert.ok(payload.includes('SAO PAULO'));
  assert.equal(payload.slice(-4),crc16(payload.slice(0,-4)));
  assert.equal(pixPayload({key:'',recipient:'João',city:'SP'},100),'');
  assert.equal(pixPayload({key:'a@b.com',recipient:'João',city:'SP'},0),'');
  const free=pixPayload({key:'a@b.com',recipient:'João',city:'SP'});
  assert.ok(free);assert.equal(free.slice(-4),crc16(free.slice(0,-4)));
  assert.ok(!free.includes('54040.00'));
});
