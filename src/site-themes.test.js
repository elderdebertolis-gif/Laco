import test from 'node:test';
import assert from 'node:assert/strict';
import { applyTheme, invitationToken, siteThemes } from './site-themes.js';

test('temas atualizam paleta e fonte sem alterar conteúdo',()=>{
  const site=applyTheme({names:'Ana e Rui',story:'Nossa história'},'noite');
  assert.equal(site.names,'Ana e Rui');assert.equal(site.theme,'noite');
  assert.equal(site.accentColor,siteThemes.find(t=>t.id==='noite').accent);
});
test('aceita apenas códigos de convite válidos em links ou isolados',()=>{
  const token='a'.repeat(48);
  assert.equal(invitationToken('https://exemplo.test/rsvp/'+token),token);
  assert.equal(invitationToken('https://exemplo.test/casamento/ana-rui?convite='+token),token);
  assert.equal(invitationToken(token),token);
  assert.equal(invitationToken('javascript:alert(1)'),'');
});
