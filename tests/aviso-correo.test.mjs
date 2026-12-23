// El formulario promete avisar y solo recoge el correo: que ningún idioma vuelva a
// ofrecer Discord como contacto ni calle que el aviso lo envía Resend.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { t } from '../src/i18n/ui.ts';
import { ACTIVE_LOCALES } from '../src/i18n/config.ts';

test('todos los idiomas: solo correo como contacto, y la privacidad nombra a Resend y sus plazos', () => {
  for (const l of ACTIVE_LOCALES) {
    for (const k of ['fbp.how.li3', 'priv.s5.li2']) assert.doesNotMatch(t(l, k), /discord/i, `${l} ${k}`);
    const p = t(l, 'priv.s5.outro');
    assert.match(p, /<a href="https:\/\/resend\.com\/legal\/privacy-policy" rel="noopener">Resend<\/a>/, l);
    assert.match(p, /30/, l);
    assert.match(p, /7/, l);
    if (l !== 'es') for (const k of ['priv.s4.intro', 'priv.s5.li2', 'priv.s5.outro', 'priv.s7.body']) {
      assert.notEqual(t(l, k), t('es', k), `${l} ${k} sigue en castellano`);
    }
  }
});
