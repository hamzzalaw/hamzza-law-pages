import type { Metadata } from 'next';
import { PortalHeader } from './PortalHeader';
import s from './portal.module.css';

// بوابة الموكل — مساحة منفصلة عن مساحة المكتب.
//
// الشكل هنا مقصود إنه مختلف: هيدر بسيط فيه اسم المكتب و«بوابة الموكل» وزرار
// خروج. مفيش سايدبار، مفيش توب بار موظف، ومفيش أي لينك بيوصل لشاشة إدارة.
// الموكل مش موظف: أي لينك مكتب هنا يبقى ثغرة مش غلطة تصميم.

export const metadata: Metadata = {
  title: 'بوابة الموكل — HAMZZA LAW',
  // التوكن بييجي في الرابط، فلازم ما يتسرّبش في Referer لأي طلب خارج الصفحة.
  referrer: 'no-referrer',
};

// أول حاجة بتحصل في الصفحة: نشيل توكن الدعوة من العنوان قبل أي طلب.
//
// الرابط بيوصل `?t=…`، والـquery بتتحفظ في تاريخ المتصفح وبتتبعت في Referer
// لأي مورد بيتحمّل من الصفحة. السكربت ده بيشتغل قبل أي حاجة تانية (وقبل ما
// React يقوم)، بينقل التوكن لمتغير في الـwindow، وبيشيله من العنوان فورًا.
// وبيقرا `#t=` كمان: الـfragment مش بيتبعت للسيرفر ولا في Referer أصلًا، فده
// الشكل اللي المفروض الـAPI يبعته بعد كده — والشاشة بتقبل الاتنين عشان التحويل
// ما يكسرش حاجة.
const stripInvite = `(function(){try{
  var q=new URLSearchParams(location.search),t=q.get('t'),h=location.hash||'',m=/[#&]t=([^&]+)/.exec(h);
  if(!t&&m)t=decodeURIComponent(m[1]);
  if(t)window.__HL_PORTAL_INVITE__=t;
  if(q.has('t')||m){var keep=m?'':h;history.replaceState(null,'',location.pathname+keep);}
}catch(e){}})();`;

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={s.shell}>
      <script dangerouslySetInnerHTML={{ __html: stripInvite }} />
      <PortalHeader />
      <main className={s.main}>{children}</main>
      <footer className={s.footer}>مساحة الموكل — بتشوف فيها اللي المكتب شاركه معاك بس.</footer>
    </div>
  );
}
