import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { compressSiteImage, MAX_SITE_IMAGE_BYTES } from '../src/site-image.js';

test('otimiza fotos sem ampliar e limita dimensões',async()=>{
  assert.equal(MAX_SITE_IMAGE_BYTES,20*1024*1024);
  const original=await sharp({create:{width:4000,height:1000,channels:3,background:'#aabbcc'}}).jpeg().toBuffer();
  const result=await sharp(await compressSiteImage(original)).metadata();
  assert.equal(result.format,'webp');assert.equal(result.width,3200);assert.equal(result.height,800);
  const small=await sharp({create:{width:20,height:10,channels:4,background:'#aabbcc80'}}).png().toBuffer();
  const smallResult=await sharp(await compressSiteImage(small)).metadata();
  assert.equal(smallResult.width,20);assert.equal(smallResult.hasAlpha,true);
});
test('rejeita imagens inválidas',async()=>{
  await assert.rejects(compressSiteImage(Buffer.from('invalid')),error=>error.httpStatus===400);
});
