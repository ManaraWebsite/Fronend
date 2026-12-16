// SuccessStories.jsx — «أصوات من الميدان» كشريط متحرك: صف واحد من البطاقات يتحرك باتجاه القراءة.
// الحركة تتوقف عند المرور أو التركيز، والاقتباس الطويل يُقرأ كاملاً في نافذة.
// لمن يفضّل تقليل الحركة: صف ثابت يُمرَّر أفقياً بدل الحركة التلقائية.

import React, { useState, useEffect, useContext, useCallback, useRef } from 'react';
import { FiRefreshCw, FiX } from 'react-icons/fi';
import { FaQuoteLeft, FaQuoteRight } from 'react-icons/fa6';
import { useReducedMotion } from 'framer-motion';
import { LanguageContext } from '../LanguageContext';
import axiosClient from '../Api/axiosClient';
import { localize } from '../lib/localize';
import { resolveMediaUrl } from '../lib/media';
import { SectionHeading } from './brand';

const MAX_STORIES = 12;
// عدد البطاقات في دورة واحدة على الأقل، حتى تكون الدورة أعرض من الشاشات الواسعة فلا يظهر فراغ قبل تكرارها
const MIN_LOOP = 6;
// ثوانٍ لكل بطاقة (≈40px/ث): سرعة تسمح بقراءة بداية الاقتباس أثناء مروره
const SECONDS_PER_CARD = 9;
// الاقتباس الأطول من هذا يُقصّ في البطاقة ويُقرأ كاملاً في النافذة
const LONG_QUOTE = 170;

function VoiceCard({ story, lang, isAr, copy, onOpen }) {
  const quote = localize(story.quote, lang);
  const name = localize(story.name, lang);
  const role = localize(story.role, lang);
  const Mark = isAr ? FaQuoteRight : FaQuoteLeft;

  return (
    // النسخ المكررة لإكمال الدورة مخفية عن قارئات الشاشة ولوحة المفاتيح
    <figure className="voice-card" dir={isAr ? 'rtl' : 'ltr'} aria-hidden={copy || undefined} inert={copy || undefined}>
      <Mark aria-hidden="true" className="voice-mark" />
      <blockquote className="voice-quote">
        <p dir="auto">{quote}</p>
      </blockquote>
      {quote.length > LONG_QUOTE && (
        <button type="button" className="voice-more" onClick={() => onOpen(story)}>
          {isAr ? 'اقرأ القصة كاملة' : 'Read the full story'}
        </button>
      )}
      <figcaption className="voice-person">
        <span className="voice-avatar" aria-hidden="true">
          {story.image ? <img src={resolveMediaUrl(story.image)} alt="" loading="lazy" /> : (name?.[0] || 'ع')}
        </span>
        <span className="min-w-0">
          <span className="voice-name" dir="auto">{name}</span>
          {role && <span className="voice-role" dir="auto">{role}</span>}
        </span>
      </figcaption>
    </figure>
  );
}

// صف واحد: البطاقات تُكرر حتى تملأ دورة، ثم تُرسم الدورة مرتين فتنتقل الحركة من نهايتها إلى بدايتها بلا قفزة
function MarqueeRow({ items, reverse, still, renderCard }) {
  const repeats = still ? 1 : Math.ceil(MIN_LOOP / items.length);
  const loop = Array.from({ length: repeats }, () => items).flat();
  const copies = still ? [loop] : [loop, loop];
  const duration = loop.length * SECONDS_PER_CARD;

  return (
    <div className={`voices-row${still ? ' voices-row--still' : ''}${reverse ? ' voices-row--reverse' : ''}`} dir="ltr">
      <div className="voices-track" style={{ '--voices-duration': `${duration}s` }}>
        {copies.map((set, c) => set.map((story, i) => renderCard(story, `${c}-${i}`, c > 0 || i >= items.length)))}
      </div>
    </div>
  );
}

// الاقتباس كاملاً: <dialog> أصلي (Esc والتركيز من المتصفح)، ويُغلق بالنقر خارج البطاقة
function VoiceDialog({ story, lang, isAr, onClose }) {
  const dialog = useRef(null);
  useEffect(() => {
    const el = dialog.current;
    if (story && !el.open) el.showModal();
    if (!story && el.open) el.close();
  }, [story]);

  return (
    <dialog
      ref={dialog}
      className="voice-dialog"
      dir={isAr ? 'rtl' : 'ltr'}
      aria-label={story ? localize(story.name, lang) : undefined}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === dialog.current) onClose(); }}
    >
      {story && (
        <div className="voice-dialog-body">
          <button type="button" className="voice-dialog-close" onClick={onClose} aria-label={isAr ? 'إغلاق' : 'Close'} autoFocus>
            <FiX aria-hidden="true" />
          </button>
          {isAr ? <FaQuoteRight aria-hidden="true" className="voice-mark" /> : <FaQuoteLeft aria-hidden="true" className="voice-mark" />}
          <p className="voice-dialog-quote" dir="auto">{localize(story.quote, lang)}</p>
          <p className="voice-name mt-6" dir="auto">{localize(story.name, lang)}</p>
          <p className="voice-role" dir="auto">{localize(story.role, lang)}</p>
        </div>
      )}
    </dialog>
  );
}

function SuccessStories() {
  const { lang } = useContext(LanguageContext);
  const isAr = lang === 'AR';
  const reduced = useReducedMotion();

  const [stories, setStories] = useState([]);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [reading, setReading] = useState(null);

  // GET /field-voices — القصص المنشورة فقط (تحتوي ترجمة إنجليزية تلقائية)
  const load = useCallback(() => {
    let cancelled = false;
    setStatus('loading');

    axiosClient.get('/field-voices')
      .then((response) => {
        if (cancelled) return;
        const fetched = Array.isArray(response.data.data) ? response.data.data : [];
        // أحدث القصص (حسب تاريخ الإنشاء، ثم المعرّف كاحتياط)
        const latest = [...fetched]
          .sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0) || (b.id ?? 0) - (a.id ?? 0))
          .slice(0, MAX_STORIES);
        setStories(latest);
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => load(), [load]);

  // القسم يظهر دائماً (رابطه في شريط التنقل يجب أن يقود إليه): أثناء التحميل، وعند الفشل مع إعادة المحاولة، وعند عدم وجود قصص

  const renderCard = (story, key, copy) => (
    <VoiceCard key={key} story={story} lang={lang} isAr={isAr} copy={copy} onOpen={setReading} />
  );

  return (
    <section id="stories" className="voices-section" aria-labelledby="stories-title" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="container mx-auto px-6 md:px-10">
        <SectionHeading
          id="stories-title"
          titleBeam
          title={isAr ? 'أصوات من الميدان' : 'Voices from the Field'}
          desc={isAr ? 'قصص نجاح كتبت بالتعب والأمل' : 'Success stories written with hardship and hope'}
        />

        {status === 'loading' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" aria-hidden="true">
            {[0, 1, 2].map(i => <div key={i} className="skeleton-block rounded-[1.5rem] h-56" />)}
            <span className="sr-only" role="status">{isAr ? 'جاري تحميل القصص…' : 'Loading stories…'}</span>
          </div>
        )}

        {status === 'error' && (
          <div className="workshop-state" role="alert">
            <p className="font-bold text-white">{isAr ? 'تعذّر تحميل القصص حالياً.' : 'Stories could not be loaded right now.'}</p>
            <button type="button" onClick={load} className="state-retry mt-4"><FiRefreshCw aria-hidden="true" />{isAr ? 'إعادة المحاولة' : 'Try again'}</button>
          </div>
        )}

        {status === 'ready' && stories.length === 0 && (
          <div className="workshop-state">
            <p className="text-brand-gray">{isAr ? 'لا توجد قصص منشورة بعد — ستظهر هنا قصص المتدرّبين فور نشرها.' : 'No stories yet — trainees’ stories will appear here once published.'}</p>
          </div>
        )}
      </div>

      {status === 'ready' && stories.length > 0 && (
        // صف واحد بعرض الشاشة كاملاً يتحرك باتجاه القراءة
        <div className="voices-marquee">
          <MarqueeRow items={stories} still={reduced} reverse={isAr} renderCard={renderCard} />
        </div>
      )}

      <VoiceDialog story={reading} lang={lang} isAr={isAr} onClose={() => setReading(null)} />
    </section>
  );
}

export default SuccessStories;
