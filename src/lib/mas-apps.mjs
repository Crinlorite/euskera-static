/**
 * «Más apps de Crintech»: el bloque del inicio (y del final de Progreso) que presenta las otras apps del
 * estudio (decisión de Crinlorite, 5-oct-2026, «opción A»).
 *
 * REGLA: nunca se nombra ni se enlaza una tienda que no sea la del dispositivo.
 * Kaixo es web y a la vez app de iOS y de Android; Apple (2.3.10) rechaza una
 * app que mencione otra plataforma. Por eso el destino no lo decide la página
 * sino el aparato:
 *
 *   iPhone / iPad (app o navegador)   App Store
 *   Android (app o navegador)         Google Play, y solo apps publicadas allí
 *   ordenador                         la web de cada app
 *
 * El HTML que sale del servidor lleva la web de cada app (neutra). Dentro de
 * las apps el bloque no se pinta hasta que el guion ha puesto el enlace bueno.
 */

export const APPS = [
  {
    id: 'aulixa',
    nombre: 'Aulixa',
    icono: '/apps/aulixa.png',
    web: 'https://aulixa.app/',
    appStore: 'id6782634156',
    play: 'com.crintechstudios.brainykidsacademy',
    // La app existe en castellano, inglés, rumano, chino y árabe (comprobado en
    // la App Store el 5-oct-2026). En los demás idiomas del sitio se enseña
    // igualmente por decisión de Crinlorite (5-oct), y la tarjeta dice en qué
    // idiomas está para no prometer lo que no hay.
    locales: ['es', 'ca', 'gl', 'ast', 'an', 'oc', 'en', 'ro', 'zh-Hans', 'ar',
      'fr', 'de', 'it', 'pt-BR', 'ru', 'pl', 'ja', 'ko', 'hu', 'bg', 'ary', 'wo'],
  },
  {
    id: 'aprenza',
    nombre: 'Aprenza',
    icono: '/apps/aprenza.png',
    web: 'https://aprenza.app/',
    appStore: 'id6786163224',
    // En Google Play estuvo en prueba cerrada (oct-2026) y la tarjeta llevaba a
    // la guía para apuntarse; está en producción desde el 16-nov-2026 y ya
    // enlaza su ficha. La ruta vieja /app/aprenza-beta/ sigue redirigiendo a la
    // guía (public/_redirects). `playBeta` se queda para la próxima app que
    // salga en prueba cerrada.
    play: 'com.crintechstudios.aprenza',
    // Solo en castellano y solo tiene sentido en España: es de la ESO.
    locales: ['es', 'ca', 'gl', 'ast', 'an', 'oc'],
  },
  {
    id: 'opozia',
    nombre: 'Opozia',
    icono: '/apps/opozia.png',
    web: 'https://opozia.app/',
    // Publicada en las dos tiendas: App Store (1.0, nov-2026) y Google Play
    // (producción desde el 16-nov-2026). Añadida por decisión de Crinlorite el
    // 15-dic-2026 (opción A: inicio y Progreso).
    appStore: 'id6821297355',
    play: 'com.crintechstudios.opozia',
    // Oposición de la Administración del Estado (España) y app solo en
    // castellano: como Aprenza, solo en los idiomas de España.
    locales: ['es', 'ca', 'gl', 'ast', 'an', 'oc'],
  },
];

/**
 * Textos por idioma. Sale una tarjeta por cada app activada para ese idioma
 * (`locales` de cada app); sin ninguna, no hay bloque.
 *
 * `antes` + Crintech + `despues` forman el título, en plural: en todos los
 * idiomas hay al menos dos tarjetas (una app y Kaixo Jolas, «Próximamente»).
 * Las líneas de Aulixa en inglés, rumano, chino y árabe salen de su propia
 * ficha en cada tienda.
 */
export const TEXTOS = {
  es: { antetitulo: 'Del mismo estudio', antes: 'Más apps de', despues: '', entradilla: 'Hechas con el mismo cuidado, para repasar en casa.',
    apps: { aulixa: 'Repaso de Primaria', aprenza: 'Estudio y exámenes de la ESO', opozia: 'Test de Auxiliar Administrativo del Estado' } },
  ca: { antetitulo: 'Del mateix estudi', antes: 'Més apps de', despues: '', entradilla: 'Fetes amb la mateixa cura, per repassar a casa.',
    apps: { aulixa: 'Repàs de Primària', aprenza: 'Estudi i exàmens de l’ESO', opozia: 'Test d’Auxiliar Administratiu de l’Estat' } },
  gl: { antetitulo: 'Do mesmo estudio', antes: 'Máis apps de', despues: '', entradilla: 'Feitas co mesmo coidado, para repasar na casa.',
    apps: { aulixa: 'Repaso de Primaria', aprenza: 'Estudo e exames da ESO', opozia: 'Test de Auxiliar Administrativo do Estado' } },
  ast: { antetitulo: 'Del mesmu estudiu', antes: 'Más apps de', despues: '', entradilla: 'Feches col mesmu procuru, pa repasar en casa.',
    apps: { aulixa: 'Repasu de Primaria', aprenza: 'Estudiu y exámenes de la ESO', opozia: 'Test d’Auxiliar Alministrativu del Estáu' } },
  an: { antetitulo: 'D’o mesmo estudio', antes: 'Más apps de', despues: '', entradilla: 'Feitas con o mesmo ficacio, ta repasar en casa.',
    apps: { aulixa: 'Repaso de Primaria', aprenza: 'Estudio y examens d’a ESO', opozia: 'Test d’Auxiliar Administrativo de l’Estau' } },
  oc: { antetitulo: 'Del meteis estudi', antes: 'Mai d’apps de', despues: '', entradilla: 'Fachas amb lo meteis suenh, per repassar a l’ostal.',
    apps: { aulixa: 'Repàs de Primària', aprenza: 'Estudi e examens de l’ESO', opozia: 'Tèst d’Auxiliar Administratiu de l’Estat' } },
  en: { antetitulo: 'From the same studio', antes: 'More apps by', despues: '', entradilla: 'Made with the same care, for practising at home.',
    apps: { aulixa: 'Elementary school quiz' } },
  ro: { antetitulo: 'De la același studio', antes: 'Mai multe aplicații de la', despues: '', entradilla: 'Făcute cu aceeași grijă, pentru recapitulat acasă.',
    apps: { aulixa: 'Teste pentru clasele I–VI' } },
  'zh-Hans': { antetitulo: '来自同一工作室', antes: '更多来自', despues: ' 的应用', entradilla: '同样用心制作，适合在家复习。',
    apps: { aulixa: '小学1-6年级复习' } },
  ar: { antetitulo: 'من الاستوديو نفسه', antes: 'تطبيقات أخرى من', despues: '', entradilla: 'مصنوعة بالعناية نفسها، للمراجعة في البيت.',
    apps: { aulixa: 'مراجعة الابتدائية' } },
  // Aulixa no está en estos idiomas: la tarjeta lo dice.
  fr: { antetitulo: 'Du même studio', antes: 'D’autres apps de', despues: '', entradilla: 'Faites avec le même soin, pour réviser à la maison.',
    apps: { aulixa: 'Quiz de primaire (en anglais ou en espagnol)' } },
  de: { antetitulo: 'Vom selben Studio', antes: 'Weitere Apps von', despues: '', entradilla: 'Mit derselben Sorgfalt gemacht, zum Üben zu Hause.',
    apps: { aulixa: 'Grundschul-Quiz (auf Englisch oder Spanisch)' } },
  it: { antetitulo: 'Dallo stesso studio', antes: 'Altre app di', despues: '', entradilla: 'Fatte con la stessa cura, per ripassare a casa.',
    apps: { aulixa: 'Quiz della scuola primaria (in inglese o spagnolo)' } },
  'pt-BR': { antetitulo: 'Do mesmo estúdio', antes: 'Mais apps da', despues: '', entradilla: 'Feitos com o mesmo cuidado, para revisar em casa.',
    apps: { aulixa: 'Quiz do ensino fundamental (em inglês ou espanhol)' } },
  ru: { antetitulo: 'От той же студии', antes: 'Другие приложения от', despues: '', entradilla: 'Сделано с той же заботой — для повторения дома.',
    apps: { aulixa: 'Викторина для начальной школы (на английском или испанском)' } },
  pl: { antetitulo: 'Od tego samego studia', antes: 'Więcej aplikacji od', despues: '', entradilla: 'Zrobione z tą samą starannością, do powtórek w domu.',
    apps: { aulixa: 'Quiz dla szkoły podstawowej (po angielsku lub hiszpańsku)' } },
  ja: { antetitulo: '同じスタジオから', antes: '', despues: 'のほかのアプリ', entradilla: '同じこだわりで作りました。おうちでの復習に。',
    apps: { aulixa: '小学校の復習クイズ（英語・スペイン語）' } },
  ko: { antetitulo: '같은 스튜디오에서', antes: '', despues: '의 다른 앱', entradilla: '같은 정성으로 만들었습니다. 집에서 복습할 때 좋아요.',
    apps: { aulixa: '초등학교 복습 퀴즈 (영어·스페인어)' } },
  hu: { antetitulo: 'Ugyanattól a stúdiótól', antes: 'A', despues: ' további appjai', entradilla: 'Ugyanolyan gondossággal készültek, otthoni gyakorláshoz.',
    apps: { aulixa: 'Általános iskolai kvíz (angolul vagy spanyolul)' } },
  bg: { antetitulo: 'От същото студио', antes: 'Още приложения от', despues: '', entradilla: 'Направени със същата грижа — за упражнения у дома.',
    apps: { aulixa: 'Викторина за началното училище (на английски или испански)' } },
  ary: { antetitulo: 'من نفس الستوديو', antes: 'تطبيقات أخرى من', despues: '', entradilla: 'مصاوبين بنفس العناية، باش تراجع فالدار.',
    apps: { aulixa: 'كويز ديال المراجعة للابتدائي (بالنكليزية ولا بالإسبانية)' } },
  wo: { antetitulo: 'Ci benn studio bi', antes: 'Yeneen aplikasooŋ yu', despues: '', entradilla: 'Defar nañu leen ci benn yoon bu baax, ngir seetati ci kër.',
    apps: { aulixa: 'Seetati bu ekol bu ndaw (ci angale walla ci espàñool)' } },
};

/**
 * Lo que viene: una tarjeta más del bloque, con la etiqueta «Próximamente», que
 * no lleva a ninguna tienda sino a su página dentro de Kaixo (igual en todos
 * los dispositivos e idiomas). Hoy, Kaixo Jolas.
 */
export const PROXIMAMENTE = [
  { id: 'jolas', nombre: 'Kaixo Jolas', icono: '/apps/jolas.png', ruta: 'jolas/' },
];

/** El título tal como se lee: `antes` + Crintech + `despues` (que trae su propio espacio si lo lleva). */
export const tituloDe = (locale) => {
  const t = TEXTOS[locale];
  return t ? `${t.antes ? `${t.antes} ` : ''}Crintech${t.despues}` : '';
};

/** Las apps que se enseñan en un idioma del sitio: las que existen para él y tienen texto. */
export const appsDe = (locale) => APPS.filter((a) => a.locales.includes(locale) && TEXTOS[locale]?.apps[a.id]);

export const seMuestraEn = (locale) => appsDe(locale).length > 0;

/** Idiomas del sitio donde sale el bloque. */
export const LOCALES_ACTIVOS = Object.keys(TEXTOS).filter(seMuestraEn);

/**
 * Idioma de la ficha en Google Play (`hl`). Play no tiene asturiano, aragonés
 * ni occitano: castellano. No es una etiqueta de seguimiento: solo dice en qué
 * idioma enseñar la ficha.
 */
export const PLAY_HL = {
  es: 'es', ca: 'ca', gl: 'gl', ast: 'es', an: 'es', oc: 'es', en: 'en', ro: 'ro', 'zh-Hans': 'zh-CN', ar: 'ar',
  fr: 'fr', de: 'de', it: 'it', 'pt-BR': 'pt-BR', ru: 'ru', pl: 'pl', ja: 'ja', ko: 'ko', hu: 'hu', bg: 'bg', ary: 'ar', wo: 'fr',
};

/**
 * 'ios' | 'android' | 'otro'. Manda el puente de la app (window.Kaixo.platform);
 * sin puente —navegador, o un binario antiguo— decide el aparato.
 */
export function dispositivoDe({ plataforma, ua = '', toques = 0 } = {}) {
  if (plataforma === 'ios' || plataforma === 'android') return plataforma;
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/.test(ua)) return 'ios';
  // El iPad se presenta como un Mac; lo delata la pantalla táctil.
  if (/Macintosh/.test(ua) && toques > 1) return 'ios';
  return 'otro';
}

/**
 * Enlace de una app para un dispositivo, o null si ahí no se puede ofrecer.
 * `pais` es el de la App Store (appstore.ts): sin país, Apple manda a EE. UU.
 * `hl` es el idioma de la ficha de Google Play (PLAY_HL).
 */
export function enlaceDe(app, dispositivo, { pais = 'es', hl = '', locale = 'es' } = {}) {
  if (dispositivo === 'ios') return `https://apps.apple.com/${pais}/app/${app.appStore}`;
  if (dispositivo === 'android') {
    if (app.play) return `https://play.google.com/store/apps/details?id=${app.play}${hl ? `&hl=${hl}` : ''}`;
    // Prueba cerrada: no hay ficha que enlazar; a la guía para apuntarse.
    if (app.playBeta) return app.playBeta.guia;
    return null;
  }
  // Las webs de las apps solo existen en castellano.
  return app.web;
}

/** ¿El enlace de esta app en Android es la guía de la beta, y no la tienda? */
export const esBetaEnAndroid = (app) => !app.play && !!app.playBeta;

/**
 * ⛔ Los enlaces van LIMPIOS: sin `utm_*`, sin `referrer`, sin identificadores,
 * y Kaixo no cuenta los toques. La página de privacidad promete «sin analítica
 * ni tracking» y Crinlorite lo confirmó para este bloque (5-oct-2026). Si
 * convierte se mira en el destino con lo que cada tienda mide por su cuenta
 * (App Store Connect → «referente de app») y comparando antes y después.
 *
 * Línea para la página de privacidad, en los idiomas donde sale el bloque. No
 * nombra ninguna tienda: esa página también se ve dentro de las apps.
 */
export const AVISO_PRIVACIDAD = {
  es: '<strong>La tienda de aplicaciones de tu dispositivo, o la web de la app</strong>, únicamente si pulsas una de las tarjetas de «Más apps de Crintech». Kaixo no registra ese toque ni añade ningún identificador al enlace.',
  ca: '<strong>La botiga d’aplicacions del teu dispositiu, o el web de l’app</strong>, únicament si prems una de les targetes de «Més apps de Crintech». Kaixo no registra aquest toc ni afegeix cap identificador a l’enllaç.',
  gl: '<strong>A tenda de aplicacións do teu dispositivo, ou a web da app</strong>, unicamente se premes unha das tarxetas de «Máis apps de Crintech». Kaixo non rexistra ese toque nin engade ningún identificador á ligazón.',
  ast: '<strong>La tienda d’aplicaciones del to preséu, o la web de l’app</strong>, namái si calques una de les tarxetes de «Más apps de Crintech». Kaixo nun rexistra esi toque nin amiesta dengún identificador al enllaz.',
  an: '<strong>A botiga d’aplicacions d’o tuyo dispositivo, u a web de l’app</strong>, nomás si pretas una d’as tarchetas de «Más apps de Crintech». Kaixo no rechistra ixe toque ni adhibe garra identificador a l’enlaz.',
  oc: '<strong>La botiga d’aplicacions de ton aparelh, o lo site de l’app</strong>, solament se tòcas una de las cartas de «Mai d’apps de Crintech». Kaixo enregistra pas aquel tòc ni apond pas cap d’identificant al ligam.',
  en: '<strong>Your device’s app store, or the app’s website</strong>, only if you tap one of the “More apps by Crintech” cards. Kaixo does not record that tap or add any identifier to the link.',
  ro: '<strong>Magazinul de aplicații al dispozitivului tău sau site-ul aplicației</strong>, numai dacă atingi unul dintre cardurile „Mai multe aplicații de la Crintech”. Kaixo nu înregistrează acea atingere și nu adaugă niciun identificator la link.',
  'zh-Hans': '<strong>你设备上的应用商店，或该应用的网站</strong>：仅当你点击“更多来自 Crintech 的应用”中的卡片时。Kaixo 不会记录这次点击，也不会在链接中添加任何标识符。',
  ar: '<strong>متجر التطبيقات على جهازك، أو موقع التطبيق</strong>، فقط إذا ضغطت على إحدى بطاقات «تطبيقات أخرى من Crintech». لا يسجّل Kaixo هذه الضغطة ولا يضيف أي معرّف إلى الرابط.',
  fr: '<strong>La boutique d’applications de votre appareil, ou le site de l’app</strong>, uniquement si vous touchez l’une des cartes « D’autres apps de Crintech ». Kaixo n’enregistre pas ce geste et n’ajoute aucun identifiant au lien.',
  de: '<strong>Der App-Shop deines Geräts oder die Website der App</strong>, nur wenn du auf eine der Karten „Weitere Apps von Crintech“ tippst. Kaixo zeichnet dieses Antippen nicht auf und fügt dem Link keine Kennung hinzu.',
  it: '<strong>Il negozio di app del tuo dispositivo, o il sito dell’app</strong>, solo se tocchi una delle schede «Altre app di Crintech». Kaixo non registra quel tocco né aggiunge alcun identificatore al link.',
  'pt-BR': '<strong>A loja de aplicativos do seu dispositivo, ou o site do app</strong>, somente se você tocar em um dos cartões “Mais apps da Crintech”. O Kaixo não registra esse toque nem adiciona nenhum identificador ao link.',
  ru: '<strong>Магазин приложений вашего устройства или сайт приложения</strong> — только если вы нажмёте одну из карточек «Другие приложения от Crintech». Kaixo не записывает это нажатие и не добавляет в ссылку никаких идентификаторов.',
  pl: '<strong>Sklep z aplikacjami na Twoim urządzeniu lub strona aplikacji</strong> — tylko jeśli dotkniesz jednej z kart „Więcej aplikacji od Crintech”. Kaixo nie zapisuje tego dotknięcia ani nie dodaje do linku żadnego identyfikatora.',
  ja: '<strong>お使いの端末のアプリストア、またはアプリのウェブサイト</strong>：「Crintechのほかのアプリ」のカードをタップした場合のみ。Kaixo はそのタップを記録せず、リンクに識別子を付けることもありません。',
  ko: '<strong>기기의 앱 스토어 또는 앱 웹사이트</strong>: 「Crintech의 다른 앱」 카드를 누른 경우에만 해당합니다. Kaixo는 그 터치를 기록하지 않으며 링크에 어떤 식별자도 추가하지 않습니다.',
  hu: '<strong>Az eszközöd alkalmazásboltja vagy az app weboldala</strong>, de csak akkor, ha megérinted „A Crintech további appjai” blokk valamelyik kártyáját. A Kaixo nem rögzíti ezt az érintést, és semmilyen azonosítót nem fűz a hivatkozáshoz.',
  bg: '<strong>Магазинът за приложения на устройството ти или сайтът на приложението</strong> — само ако докоснеш някоя от картите „Още приложения от Crintech“. Kaixo не записва това докосване и не добавя никакъв идентификатор към връзката.',
  ary: '<strong>متجر التطبيقات ديال الجهاز ديالك، ولا الموقع ديال التطبيق</strong>، غير إلا كليكيتي على وحدة من البطاقات ديال «تطبيقات أخرى من Crintech». Kaixo ما كيسجلش هاد الكليك وما كيزيد حتى معرّف للرابط.',
  wo: '<strong>Bitiku aplikasooŋ bu sa aparey, walla web bu aplikasooŋ bi</strong>, rekk su bësee benn kartu «Yeneen aplikasooŋ yu Crintech». Kaixo du denc bës boobu te du yokk ab tur ci lëkk bi.',
};

/** La línea de privacidad de un idioma, o null si ahí no sale el bloque. */
export const avisoPrivacidad = (locale) => (seMuestraEn(locale) ? AVISO_PRIVACIDAD[locale] ?? null : null);
