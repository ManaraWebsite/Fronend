// «لحظات حقيقية»: صور ومقاطع حقيقية من ورش منارة ومبادراتها (الإعلانات الرسمية في قسم المنشورات)، يختارها الأدمن ويرتّبها
// من لوحة التحكم فتظهر نفسها في كل زيارة (المصطلحات في GLOSSARY.md):
//   الشريط (Activities.jsx — مثبّت ويتحكم به التمرير): العنوان الكبير نافذة على صورة الافتتاح، تنتفخ حروفه حتى تصير إطاراً
//   يملأ الشاشة، ثم تصغر الصورة إلى أول لقطة في شريط فيه صورة أو مقطع قصير صامت (Clip) من كل مجموعة.
//   الأفلام القصيرة: فيديوهات المجموعات التي وضعها الأدمن هناك، بترتيبه. الفيديو الواحد لا يظهر في المكانين معاً.
// GET /moments يعيد الشريط (strip) والأفلام (films) والمجموعات المنشورة بترتيبها، بروابط كاملة جاهزة للعرض
// (أو /media/... للصور الأصلية المرفقة مع الواجهة)، فلا يمر بـ resolveMediaUrl ولا يستورد ما يعتمد على المتصفح، ويُختبر مباشرة
// بـ node (tests/moments.test.js).

import { formatDuration } from '../lib/duration.js';

// العنوان الذي يصير نافذة الافتتاح: سطر واحد على الشاشات العريضة، وسطران على الهاتف
export const APERTURE_WORDS = {
  AR: { wide: ['لحظات حقيقية'], narrow: ['لحظات', 'حقيقية'] },
  EN: { wide: ['REAL MOMENTS'], narrow: ['REAL', 'MOMENTS'] },
};

const localized = (pair, fallback = '') => ({ AR: pair?.ar || pair?.en || fallback, EN: pair?.en || pair?.ar || fallback });

// صورة من الـ API بالشكل الذي يرسمه القسم: src رابط الصورة (ومعرّفها الفريد)، srcSet للصور الأصلية بعرضين،
// thumb للمصغّرات، ar نسبة العرض/الارتفاع، pos موضع القص، activity مفتاح مجموعتها
const toPhoto = (image, names) => {
  const url = image.url;
  const name = names[image.group] || { AR: '', EN: '' };
  const fallbackAlt = { AR: `صورة من ${name.AR}`, EN: `A photo from ${name.EN}` };
  return {
    type: 'image',
    id: image.id,
    src: url,
    srcSet: image.srcset || undefined,
    thumb: image.srcset ? image.srcset.split(' ')[0] : url,
    ar: image.width && image.height ? image.width / image.height : 4 / 3,
    pos: image.focal_point || '50% 50%',
    activity: image.group,
    lead: Boolean(image.is_lead),
    alt: { AR: image.alt?.ar || fallbackAlt.AR, EN: image.alt?.en || image.alt?.ar || fallbackAlt.EN },
  };
};

// المقطع القصير الصامت (Clip) في الشريط: يُفتح عند النقر على الفيديو الكامل
const toLoop = (item, names) => {
  const name = names[item.group];
  return {
    type: 'loop',
    src: item.clip,
    poster: item.cover || undefined,
    video: item.video,
    ar: 9 / 16,
    activity: item.group,
    alt: { AR: `لقطة حيّة من ${name.AR}`, EN: `A live moment from ${name.EN}` },
  };
};

const toFilm = (film, names) => {
  const name = names[film.group];
  return {
    src: film.video,
    poster: film.cover || undefined,
    duration: formatDuration(film.duration),
    activity: film.group,
    alt: { AR: `فيلم من ${name.AR}`, EN: `Film from ${name.EN}` },
  };
};

// من استجابة GET /moments إلى محتوى القسم: الشريط (صور ومقاطع)، الأفلام القصيرة، صور العارض، شريط الأنشطة، والأسماء
export function buildMoments(stripItems = [], groups = [], films = []) {
  const names = {};
  groups.forEach((group) => { names[group.key] = localized(group.title, group.key); });
  const published = (key) => Object.hasOwn(names, key);

  const strip = stripItems
    .map((item) => {
      if (item?.type === 'video' && item.clip && published(item.group)) return toLoop(item, names);
      if (item?.type === 'image' && item.image?.url && published(item.image.group)) return toPhoto(item.image, names);
      return null;
    })
    .filter(Boolean);

  // الشريط يبدأ بصورة تملأ حروف العنوان: صورة الافتتاح (تصل أولاً)، وإلا أول صورة فيه
  const firstPhoto = strip.findIndex((item) => item.type === 'image');
  if (firstPhoto > 0) strip.unshift(...strip.splice(firstPhoto, 1));
  if (strip[0]?.type !== 'image') strip.length = 0;

  // شريط الأنشطة: مجموعات لقطات الشريط فقط، بترتيب ظهورها في الشريط (الذي يرتّبه الأدمن)
  const ribbon = [...new Set(strip.map((item) => item.activity))];

  return {
    strip,
    photos: strip.filter((item) => item.type === 'image'),
    films: films.filter((film) => film?.video && published(film.group)).map((film) => toFilm(film, names)),
    ribbon,
    names,
  };
}
