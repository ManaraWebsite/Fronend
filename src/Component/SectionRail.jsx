import React, { useContext, useEffect, useState } from 'react';
import { motion, useMotionValue } from 'framer-motion';
import { LanguageContext } from '../LanguageContext';
import { pageTop, watchPageLayout } from '../lib/pageGeometry';
import { SECTIONS } from '../lib/sections';

// سكة المنارات (الصفحة الرئيسية بدل شريط التنقل): نقطة لكل قسم على خط عمودي في طرف الشاشة، والخط يمتلئ بضوء برتقالي
// مع التمرير حتى يبلغ نقطة القسم الحالي ثم يتقدّم نحو التالية. اسم القسم يظهر عند المرور أو التركيز، والنقر ينقل إليه.
// الأقسام المخفية في lib/sections.js لا نقطة لها.
const RAIL = [
  { id: 'home', AR: 'حكاية منارة', EN: 'Our story' },
  { id: 'workshops', AR: 'ورش العمل', EN: 'Workshops' },
  { id: 'services', AR: 'الخدمات', EN: 'Services' },
  { id: 'activities', AR: 'لحظات حقيقية', EN: 'Real moments' },
  { id: 'stories', AR: 'أصوات من الميدان', EN: 'Field Voices' },
  { id: 'posts', AR: 'المنشورات', EN: 'Posts' },
  { id: 'contact', AR: 'تواصل معنا', EN: 'Contact' },
].filter((item) => SECTIONS[item.id] !== false);

export default function SectionRail({ hidden }) {
  const { lang } = useContext(LanguageContext);
  const isAr = lang === 'AR';
  const [items, setItems] = useState(RAIL);
  const [active, setActive] = useState(0);
  const fill = useMotionValue(0);

  useEffect(() => {
    let raf = 0;
    // أعلى كل قسم بإحداثيات الصفحة، تُقاس عند تغيّر الأحجام فقط (lib/pageGeometry)؛ التمرير يقارنها بـ scrollY
    let tops = [];
    let pageHeight = 0;
    const update = () => {
      raf = 0;
      const n = tops.length;
      if (!n) return;
      // «خط القراءة» نفسه الذي يميّز به شريط التنقل القسم الحالي: 35% من الشاشة
      const line = window.scrollY + window.innerHeight * 0.35;
      let i = 0;
      tops.forEach((top, k) => { if (top <= line) i = k; });
      let p = i < n - 1 ? i + Math.min(1, Math.max(0, (line - tops[i]) / (tops[i + 1] - tops[i]))) : n - 1;
      // آخر الصفحة: القسم الأخير قد لا يبلغ خط القراءة أبداً
      if (window.scrollY + window.innerHeight >= pageHeight - 4) { i = n - 1; p = n - 1; }
      fill.set(n > 1 ? p / (n - 1) : 1);
      setActive(i);
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(update); };
    const unwatch = watchPageLayout(() => {
      const present = RAIL.filter((item) => document.getElementById(item.id));
      tops = present.map((item) => pageTop(document.getElementById(item.id)));
      pageHeight = document.documentElement.scrollHeight;
      setItems((prev) => (prev.length === present.length && prev.every((item, k) => item.id === present[k].id) ? prev : present));
      update();
    });
    window.addEventListener('scroll', schedule, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      unwatch();
      window.removeEventListener('scroll', schedule);
    };
  }, [fill]);

  return (
    <nav className={`section-rail${hidden ? ' is-hidden' : ''}`} inert={hidden} aria-label={isAr ? 'أقسام الصفحة' : 'Page sections'}>
      <span className="section-rail-track" aria-hidden="true">
        <motion.span className="section-rail-fill" style={{ scaleY: fill }} />
      </span>
      <ol className="section-rail-list">
        {items.map((item, i) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              className={`section-rail-dot${i === active ? ' is-active' : i < active ? ' is-past' : ''}`}
              aria-current={i === active ? 'true' : undefined}
            >
              <span className="section-rail-label">{item[lang]}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
