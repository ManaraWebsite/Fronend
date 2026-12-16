import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMoments } from '../src/content/activities.js';

// استجابة GET /moments كما يعيدها الـ API (انظر README الخادم)
const groups = [
  { key: 'first', title: { ar: 'ورشة الأمن السيبراني', en: 'Cybersecurity Workshop' } },
  { key: 'field', title: { ar: 'التدريب الميداني', en: 'Field Training' } },
  { key: 'amanha', title: { ar: 'مبادرة أمانها قوة', en: null } },
];
const photo = (id, group, extra = {}) => ({ id, url: `https://api.test/storage/${id}.webp`, width: 1600, height: 900, group, alt: { ar: null, en: null }, ...extra });
const clip = (group) => ({
  type: 'video',
  group,
  clip: `https://api.test/storage/moments/videos/${group}-clip.mp4`,
  cover: `https://api.test/storage/moments/videos/${group}-cover.webp`,
  video: `https://api.test/storage/moments/videos/${group}.mp4`,
});

test('the Strip keeps the dashboard order, with Clips that open their full Video', () => {
  const { strip, ribbon } = buildMoments(
    [{ type: 'image', image: photo(1, 'first', { is_lead: true }) }, clip('field'), { type: 'image', image: photo(2, 'amanha') }],
    groups,
  );

  assert.deepEqual(strip.map((item) => item.type), ['image', 'loop', 'image']);
  assert.deepEqual(ribbon, ['first', 'field', 'amanha']);
  const [, fieldClip] = strip;
  assert.equal(fieldClip.src, 'https://api.test/storage/moments/videos/field-clip.mp4');
  assert.equal(fieldClip.poster, 'https://api.test/storage/moments/videos/field-cover.webp');
  assert.equal(fieldClip.video, 'https://api.test/storage/moments/videos/field.mp4');
  assert.deepEqual(fieldClip.alt, { AR: 'لقطة حيّة من التدريب الميداني', EN: 'A live moment from Field Training' });
});

test('Short films keep the dashboard order and show their group name and duration', () => {
  const { films } = buildMoments([{ type: 'image', image: photo(1, 'first') }], groups, [
    { group: 'amanha', video: 'https://api.test/storage/a.mp4', cover: 'https://api.test/storage/a.webp', duration: 31.4 },
    { group: 'field', video: 'https://api.test/storage/f.mp4', cover: 'https://api.test/storage/f.webp', duration: 84 },
  ]);

  assert.deepEqual(films.map((film) => [film.activity, film.src, film.poster, film.duration]), [
    ['amanha', 'https://api.test/storage/a.mp4', 'https://api.test/storage/a.webp', '0:31'],
    ['field', 'https://api.test/storage/f.mp4', 'https://api.test/storage/f.webp', '1:24'],
  ]);
  // مجموعة بلا عنوان إنجليزي تستخدم عنوانها العربي
  assert.deepEqual(films[0].alt, { AR: 'فيلم من مبادرة أمانها قوة', EN: 'Film from مبادرة أمانها قوة' });
});

test('only the Strip shows photos: there is no Collage', () => {
  const moments = buildMoments([{ type: 'image', image: photo(1, 'first') }, clip('field'), { type: 'image', image: photo(2, 'amanha') }], groups, []);

  assert.equal('more' in moments, false);
  assert.deepEqual(moments.photos.map((item) => item.id), [1, 2]);
});

test('the Strip starts with a photo and skips items of groups that are not published', () => {
  const { strip, films } = buildMoments(
    [clip('field'), clip('hidden'), { type: 'image', image: photo(3, 'amanha') }],
    groups,
    [{ group: 'hidden', video: 'https://api.test/storage/h.mp4', cover: null, duration: 10 }],
  );

  assert.deepEqual(strip.map((item) => item.id ?? item.activity), [3, 'field']);
  assert.deepEqual(films, []);
  assert.deepEqual(buildMoments([clip('field')], groups).strip, []);
});
