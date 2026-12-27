/**
 * «Apoya Kaixo»: propinas voluntarias SOLO dentro de las apps (decisión de
 * Crinlorite, 20-dic-2026, opción A, con la receta de Royal Forge 2.3.0).
 *
 * - Tres compras integradas CONSUMIBLES (pequeña, mediana y grande) que no
 *   desbloquean nada: Kaixo sigue entero y gratis sin dar propina.
 * - En la web normal NO existe: el bloque nace oculto y solo se enseña si la
 *   app avisa de que sabe cobrar (`window.Kaixo.tips`) y la tienda devuelve
 *   los precios. Una app sin actualizar no lo ve. Falla en cerrado.
 * - El precio lo pone la tienda (moneda e impuestos del usuario): aquí no hay
 *   ningún importe escrito.
 * - Se habla de «propina», nunca de «donación»: en la App Store solo las ONG
 *   aprobadas pueden pedir donativos.
 *
 * Contrato con las apps (kaixo-ios NativeBridge.swift y kaixo-android BridgeMessage.kt):
 *   web → app   window.Kaixo.loadTips()     window.Kaixo.buyTip(id)
 *   app → web   evento `kaixo-propinas` en window con detail
 *               { type: 'offers', offers: [{ id, price }] }
 *               { type: 'result', id, status: 'thanks' | 'pending' | 'cancelled' | 'failed' }
 */

export const PROPINAS = ['kaixo_tip_small', 'kaixo_tip_medium', 'kaixo_tip_large'];

/** Clave de texto de cada producto. */
/** @type {Record<string, 'pequena' | 'mediana' | 'grande'>} */
export const TAMANO = { kaixo_tip_small: 'pequena', kaixo_tip_medium: 'mediana', kaixo_tip_large: 'grande' };

/** Nombre del evento con el que las apps contestan a la web. */
export const EVENTO = 'kaixo-propinas';

/** True si la app que envuelve la web sabe cobrar propinas. */
export const appCobra = (kaixo) => !!(kaixo && kaixo.tips && typeof kaixo.loadTips === 'function' && typeof kaixo.buyTip === 'function');

/**
 * Ofertas que devuelve la tienda → las tres conocidas, en orden y con precio.
 * Cualquier cosa rara (id desconocido, sin precio, repetida) se descarta.
 */
export function ofertasValidas(ofertas) {
  if (!Array.isArray(ofertas)) return [];
  const porId = new Map();
  for (const o of ofertas) {
    if (!o || typeof o.id !== 'string' || typeof o.price !== 'string') continue;
    const precio = o.price.trim();
    if (!PROPINAS.includes(o.id) || !precio || porId.has(o.id)) continue;
    porId.set(o.id, { id: o.id, precio });
  }
  return PROPINAS.filter((id) => porId.has(id)).map((id) => porId.get(id));
}

/** Estado devuelto por la tienda → clave del mensaje (null = no decir nada). */
export const mensajeDe = (estado) =>
  ({ thanks: 'gracias', pending: 'pendiente', failed: 'fallo' })[estado] ?? null;

export const TEXTOS = {
  es: {
    titulo: 'Apoya Kaixo',
    texto: 'Kaixo es gratis y lo seguirá siendo. Si quieres, puedes dejar una propina: no desbloquea nada.',
    pequena: 'Propina pequeña', mediana: 'Propina mediana', grande: 'Propina grande',
    gracias: 'Eskerrik asko! Gracias por tu apoyo.',
    pendiente: 'Pago pendiente: se completará cuando lo confirme la tienda.',
    fallo: 'No se ha podido completar el pago.',
    privacidad: '<strong>Propinas de «Apoya Kaixo» (solo en las apps):</strong> se pagan con la compra integrada de la tienda de tu dispositivo, que es quien gestiona el pago. Kaixo no ve ni guarda tus datos de pago, y la propina no desbloquea nada.',
  },
  en: {
    titulo: 'Support Kaixo',
    texto: 'Kaixo is free and will stay that way. If you like, you can leave a tip: it unlocks nothing.',
    pequena: 'Small tip', mediana: 'Medium tip', grande: 'Large tip',
    gracias: 'Eskerrik asko! Thank you for your support.',
    pendiente: 'Payment pending: it will go through once the store confirms it.',
    fallo: 'The payment could not be completed.',
    privacidad: '<strong>“Support Kaixo” tips (only in the apps):</strong> they are paid through your device’s app store in-app purchase, and the store handles the payment. Kaixo never sees or stores your payment details, and a tip unlocks nothing.',
  },
  ca: {
    titulo: 'Dona suport a Kaixo',
    texto: 'Kaixo és gratuïta i ho continuarà sent. Si vols, pots deixar una propina: no desbloqueja res.',
    pequena: 'Propina petita', mediana: 'Propina mitjana', grande: 'Propina gran',
    gracias: 'Eskerrik asko! Gràcies pel teu suport.',
    pendiente: 'Pagament pendent: es completarà quan ho confirmi la botiga.',
    fallo: 'No s’ha pogut completar el pagament.',
    privacidad: '<strong>Propines de «Dona suport a Kaixo» (només a les apps):</strong> es paguen amb la compra integrada de la botiga del teu dispositiu, que és qui gestiona el pagament. Kaixo no veu ni desa les teves dades de pagament, i la propina no desbloqueja res.',
  },
  gl: {
    titulo: 'Apoia Kaixo',
    texto: 'Kaixo é de balde e seguirá séndoo. Se queres, podes deixar unha propina: non desbloquea nada.',
    pequena: 'Propina pequena', mediana: 'Propina mediana', grande: 'Propina grande',
    gracias: 'Eskerrik asko! Grazas polo teu apoio.',
    pendiente: 'Pagamento pendente: completarase cando o confirme a tenda.',
    fallo: 'Non se puido completar o pagamento.',
    privacidad: '<strong>Propinas de «Apoia Kaixo» (só nas apps):</strong> páganse coa compra integrada da tenda do teu dispositivo, que é quen xestiona o pagamento. Kaixo non ve nin garda os teus datos de pagamento, e a propina non desbloquea nada.',
  },
  oc: {
    titulo: 'Sosten Kaixo',
    texto: 'Kaixo ei de franc e ac seguirà en tot èster. Se vòs, pòs deishar ua propina: non desblòca arren.',
    pequena: 'Propina petita', mediana: 'Propina mejana', grande: 'Propina grana',
    gracias: 'Eskerrik asko! Mercés peth tòn sosten.',
    pendiente: 'Pagament pendent: se completarà quan ac confirme era botiga.',
    fallo: 'Non s’a pogut completar eth pagament.',
    privacidad: '<strong>Propines de «Sosten Kaixo» (sonque enes apps):</strong> se paguen damb era crompa integrada dera botiga deth tòn aparelh, qu’ei qui gerís eth pagament. Kaixo non ve ni garda es tues donades de pagament, e era propina non desblòca arren.',
  },
  ast: {
    titulo: 'Sofita Kaixo',
    texto: 'Kaixo ye de baldre y va siguir siéndolo. Si quies, pues dexar una propina: nun desbloquia nada.',
    pequena: 'Propina pequeña', mediana: 'Propina mediana', grande: 'Propina grande',
    gracias: 'Eskerrik asko! Gracies pol to sofitu.',
    pendiente: 'Pagu pendiente: completaráse cuando lo confirme la tienda.',
    fallo: 'Nun se pudo completar el pagu.',
    privacidad: '<strong>Propines de «Sofita Kaixo» (namái nes apps):</strong> páguense cola compra integrada de la tienda del to preséu, que ye quien xestiona el pagu. Kaixo nun ve nin guarda los tos datos de pagu, y la propina nun desbloquia nada.',
  },
  an: {
    titulo: 'Achuda a Kaixo',
    texto: 'Kaixo ye de baldes y lo seguirá seyendo. Si quiers, puetz deixar una propina: no desbloqueya cosa.',
    pequena: 'Propina chicota', mediana: 'Propina meyana', grande: 'Propina gran',
    gracias: 'Eskerrik asko! Gracias por a tuya achuda.',
    pendiente: 'Pago pendient: se completará cuan lo confirme a botiga.',
    fallo: 'No s’ha puesto completar o pago.',
    privacidad: '<strong>Propinas d’«Achuda a Kaixo» (nomás en as apps):</strong> se pagan con a compra integrada d’a botiga d’o tuyo dispositivo, que ye qui chestiona o pago. Kaixo no veye ni alza os tuyos datos de pago, y a propina no desbloqueya cosa.',
  },
  fr: {
    titulo: 'Soutenir Kaixo',
    texto: 'Kaixo est gratuit et le restera. Si vous le souhaitez, vous pouvez laisser un pourboire : il ne débloque rien.',
    pequena: 'Petit pourboire', mediana: 'Pourboire moyen', grande: 'Grand pourboire',
    gracias: 'Eskerrik asko ! Merci pour votre soutien.',
    pendiente: 'Paiement en attente : il sera finalisé dès que la boutique l’aura confirmé.',
    fallo: 'Le paiement n’a pas pu aboutir.',
    privacidad: '<strong>Pourboires « Soutenir Kaixo » (uniquement dans les apps) :</strong> ils sont payés par achat intégré via la boutique d’applications de votre appareil, qui gère le paiement. Kaixo ne voit ni ne conserve vos données de paiement, et un pourboire ne débloque rien.',
  },
  de: {
    titulo: 'Kaixo unterstützen',
    texto: 'Kaixo ist kostenlos und bleibt es auch. Wenn du möchtest, kannst du ein Trinkgeld geben: Es schaltet nichts frei.',
    pequena: 'Kleines Trinkgeld', mediana: 'Mittleres Trinkgeld', grande: 'Großes Trinkgeld',
    gracias: 'Eskerrik asko! Danke für deine Unterstützung.',
    pendiente: 'Zahlung ausstehend: Sie wird abgeschlossen, sobald der Store sie bestätigt.',
    fallo: 'Die Zahlung konnte nicht abgeschlossen werden.',
    privacidad: '<strong>Trinkgeld über „Kaixo unterstützen“ (nur in den Apps):</strong> Es wird per In-App-Kauf über den App-Store deines Geräts bezahlt, der die Zahlung abwickelt. Kaixo sieht und speichert deine Zahlungsdaten nicht, und ein Trinkgeld schaltet nichts frei.',
  },
  it: {
    titulo: 'Sostieni Kaixo',
    texto: 'Kaixo è gratuito e lo resterà. Se vuoi, puoi lasciare una mancia: non sblocca nulla.',
    pequena: 'Mancia piccola', mediana: 'Mancia media', grande: 'Mancia grande',
    gracias: 'Eskerrik asko! Grazie per il tuo sostegno.',
    pendiente: 'Pagamento in sospeso: verrà completato quando lo store lo confermerà.',
    fallo: 'Non è stato possibile completare il pagamento.',
    privacidad: '<strong>Mance di «Sostieni Kaixo» (solo nelle app):</strong> si pagano con l’acquisto in-app dello store del tuo dispositivo, che gestisce il pagamento. Kaixo non vede né conserva i tuoi dati di pagamento e la mancia non sblocca nulla.',
  },
  'pt-BR': {
    titulo: 'Apoie o Kaixo',
    texto: 'O Kaixo é gratuito e vai continuar assim. Se quiser, você pode deixar uma gorjeta: ela não desbloqueia nada.',
    pequena: 'Gorjeta pequena', mediana: 'Gorjeta média', grande: 'Gorjeta grande',
    gracias: 'Eskerrik asko! Obrigado pelo seu apoio.',
    pendiente: 'Pagamento pendente: ele será concluído quando a loja confirmar.',
    fallo: 'Não foi possível concluir o pagamento.',
    privacidad: '<strong>Gorjetas do «Apoie o Kaixo» (só nos apps):</strong> são pagas pela compra no app da loja do seu dispositivo, que é quem processa o pagamento. O Kaixo não vê nem guarda seus dados de pagamento, e a gorjeta não desbloqueia nada.',
  },
  ro: {
    titulo: 'Susține Kaixo',
    texto: 'Kaixo este gratuită și va rămâne așa. Dacă vrei, poți lăsa un bacșiș: nu deblochează nimic.',
    pequena: 'Bacșiș mic', mediana: 'Bacșiș mediu', grande: 'Bacșiș mare',
    gracias: 'Eskerrik asko! Mulțumim pentru sprijin.',
    pendiente: 'Plată în așteptare: se va finaliza când magazinul o va confirma.',
    fallo: 'Plata nu a putut fi finalizată.',
    privacidad: '<strong>Bacșișuri „Susține Kaixo” (doar în aplicații):</strong> se plătesc prin achiziția integrată a magazinului de aplicații de pe dispozitivul tău, care gestionează plata. Kaixo nu vede și nu păstrează datele tale de plată, iar bacșișul nu deblochează nimic.',
  },
  ru: {
    titulo: 'Поддержать Kaixo',
    texto: 'Kaixo бесплатен и останется таким. Если хотите, можете оставить чаевые: дополнительных функций они не дают.',
    pequena: 'Маленькие чаевые', mediana: 'Средние чаевые', grande: 'Большие чаевые',
    gracias: 'Eskerrik asko! Спасибо за поддержку.',
    pendiente: 'Платёж ожидает подтверждения: он завершится, когда магазин его подтвердит.',
    fallo: 'Не удалось завершить платёж.',
    privacidad: '<strong>Чаевые «Поддержать Kaixo» (только в приложениях):</strong> оплачиваются встроенной покупкой через магазин приложений вашего устройства, который и проводит платёж. Kaixo не видит и не хранит ваши платёжные данные, а чаевые не дают дополнительных функций.',
  },
  pl: {
    titulo: 'Wesprzyj Kaixo',
    texto: 'Kaixo jest darmowe i takie pozostanie. Jeśli chcesz, możesz zostawić napiwek: niczego nie odblokowuje.',
    pequena: 'Mały napiwek', mediana: 'Średni napiwek', grande: 'Duży napiwek',
    gracias: 'Eskerrik asko! Dziękujemy za wsparcie.',
    pendiente: 'Płatność oczekuje: zostanie sfinalizowana, gdy sklep ją potwierdzi.',
    fallo: 'Nie udało się dokończyć płatności.',
    privacidad: '<strong>Napiwki „Wesprzyj Kaixo” (tylko w aplikacjach):</strong> płaci się za nie zakupem w aplikacji przez sklep z aplikacjami na Twoim urządzeniu, który obsługuje płatność. Kaixo nie widzi ani nie przechowuje Twoich danych płatniczych, a napiwek niczego nie odblokowuje.',
  },
  bg: {
    titulo: 'Подкрепете Kaixo',
    texto: 'Kaixo е безплатно и ще остане такова. Ако искате, можете да оставите бакшиш: той не отключва нищо.',
    pequena: 'Малък бакшиш', mediana: 'Среден бакшиш', grande: 'Голям бакшиш',
    gracias: 'Eskerrik asko! Благодарим за подкрепата.',
    pendiente: 'Плащането чака потвърждение: ще бъде завършено, когато магазинът го потвърди.',
    fallo: 'Плащането не можа да бъде завършено.',
    privacidad: '<strong>Бакшиши „Подкрепете Kaixo“ (само в приложенията):</strong> плащат се чрез покупка в приложението през магазина за приложения на вашето устройство, който обработва плащането. Kaixo не вижда и не пази данните ви за плащане, а бакшишът не отключва нищо.',
  },
  hu: {
    titulo: 'Támogasd a Kaixót',
    texto: 'A Kaixo ingyenes, és az is marad. Ha szeretnéd, adhatsz borravalót: semmit sem old fel.',
    pequena: 'Kis borravaló', mediana: 'Közepes borravaló', grande: 'Nagy borravaló',
    gracias: 'Eskerrik asko! Köszönjük a támogatásodat.',
    pendiente: 'Függőben lévő fizetés: akkor teljesül, amikor az áruház megerősíti.',
    fallo: 'A fizetést nem sikerült befejezni.',
    privacidad: '<strong>„Támogasd a Kaixót” borravalók (csak az alkalmazásokban):</strong> az eszközöd alkalmazásboltjában, alkalmazáson belüli vásárlással fizeted ki őket, a fizetést a bolt intézi. A Kaixo nem látja és nem tárolja a fizetési adataidat, a borravaló pedig semmit sem old fel.',
  },
  ar: {
    titulo: 'ادعم Kaixo',
    texto: 'Kaixo مجاني وسيبقى كذلك. إن أردت، يمكنك ترك إكرامية: لا تفتح أي شيء.',
    pequena: 'إكرامية صغيرة', mediana: 'إكرامية متوسطة', grande: 'إكرامية كبيرة',
    gracias: 'Eskerrik asko! شكرًا لدعمك.',
    pendiente: 'الدفع معلّق: سيكتمل عندما يؤكده المتجر.',
    fallo: 'تعذّر إتمام الدفع.',
    privacidad: '<strong>إكراميات «ادعم Kaixo» (في التطبيقات فقط):</strong> تُدفع عبر الشراء داخل التطبيق من متجر التطبيقات في جهازك، وهو الذي يتولى الدفع. لا يرى Kaixo بيانات الدفع الخاصة بك ولا يحفظها، والإكرامية لا تفتح أي شيء.',
  },
  ary: {
    titulo: 'عاون Kaixo',
    texto: 'Kaixo فابور وغادي يبقى فابور. إلا بغيتي، تقدر تخلي بقشيش: ما كيحل حتى حاجة.',
    pequena: 'بقشيش صغير', mediana: 'بقشيش متوسط', grande: 'بقشيش كبير',
    gracias: 'Eskerrik asko! شكرا على المعاونة ديالك.',
    pendiente: 'الخلاص مازال معلق: غادي يكمل ملي يأكدو المتجر.',
    fallo: 'ما قدرناش نكملو الخلاص.',
    privacidad: '<strong>البقشيش ديال «عاون Kaixo» (غير فالتطبيقات):</strong> كيتخلص بالشرا من داخل التطبيق فمتجر التطبيقات ديال الجهاز ديالك، وهو اللي كيتكلف بالخلاص. Kaixo ما كيشوفش وما كيحفظش المعلومات ديال الخلاص ديالك، والبقشيش ما كيحل حتى حاجة.',
  },
  ja: {
    titulo: 'Kaixo を応援する',
    texto: 'Kaixo は無料で、これからも無料です。よろしければチップをどうぞ。チップで解放される機能はありません。',
    pequena: '小さなチップ', mediana: '中くらいのチップ', grande: '大きなチップ',
    gracias: 'Eskerrik asko! ご支援ありがとうございます。',
    pendiente: '支払いは保留中です。ストアが確認すると完了します。',
    fallo: '支払いを完了できませんでした。',
    privacidad: '<strong>「Kaixo を応援する」のチップ（アプリ内のみ）：</strong>お使いの端末のアプリストアのアプリ内課金で支払われ、決済はストアが行います。Kaixo がお支払い情報を見たり保存したりすることはなく、チップで解放される機能もありません。',
  },
  ko: {
    titulo: 'Kaixo 응원하기',
    texto: 'Kaixo는 무료이며 앞으로도 무료입니다. 원하시면 팁을 남겨 주세요. 팁으로 잠금 해제되는 기능은 없습니다.',
    pequena: '작은 팁', mediana: '중간 팁', grande: '큰 팁',
    gracias: 'Eskerrik asko! 응원해 주셔서 감사합니다.',
    pendiente: '결제 대기 중: 스토어에서 확인하면 완료됩니다.',
    fallo: '결제를 완료할 수 없습니다.',
    privacidad: '<strong>「Kaixo 응원하기」 팁(앱에서만):</strong> 기기의 앱 스토어 인앱 구매로 결제되며, 결제는 스토어가 처리합니다. Kaixo는 결제 정보를 보거나 저장하지 않으며, 팁으로 잠금 해제되는 기능은 없습니다.',
  },
  'zh-Hans': {
    titulo: '支持 Kaixo',
    texto: 'Kaixo 是免费的，并将一直免费。如果你愿意，可以打赏一笔小费：它不会解锁任何内容。',
    pequena: '小额小费', mediana: '中额小费', grande: '大额小费',
    gracias: 'Eskerrik asko！感谢你的支持。',
    pendiente: '付款待处理：商店确认后即会完成。',
    fallo: '无法完成付款。',
    privacidad: '<strong>“支持 Kaixo”的小费（仅限应用内）：</strong>通过你设备应用商店的应用内购买支付，付款由商店处理。Kaixo 不会看到或保存你的付款信息，小费也不会解锁任何内容。',
  },
  wo: {
    titulo: 'Jàppale Kaixo',
    texto: 'Kaixo amul njëg te dina des noonu. Su la neexee, mën nga bàyyi ab kado: du ubbi dara.',
    pequena: 'Kado bu ndaw', mediana: 'Kado bu digg', grande: 'Kado bu mag',
    gracias: 'Eskerrik asko! Jërëjëf ci sa ndimbal.',
    pendiente: 'Fey gi mi ngi xaar: dina mat bu bitig bi ko dëggalee.',
    fallo: 'Mënuñu woon a matal fey gi.',
    privacidad: '<strong>Kado yu «Jàppale Kaixo» (ci aplikasiyoŋ yi rekk):</strong> dañu leen di fey ak jënd ci biir aplikasiyoŋ bi, ci bitiku aplikasiyoŋ bu sa aparey, te bitig bi moo yor fey gi. Kaixo du gis te du denc say xibaar yu fey, te kado bi du ubbi dara.',
  },
};
