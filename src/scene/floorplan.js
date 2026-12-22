// Simplified drawing in plan centimetres. The labels are real, keyboard-accessible buttons.
const destinations = [
  [1, 727, 921, '玄关'],
  [2, 538, 919, '厨房'],
  [3, 648, 374, '客厅'],
  [4, 654, 86, '阳台'],
  [5, 651, 685, '餐厅'],
  [6, 383, 714, '卫生间'],
  [7, 132, 635, '次卧'],
  [8, 340, 309, '主卧'],
  [9, 432, 567, '廊厅'],
];
const roomPaths = [
  'M650 810H810V1040H650Z',
  'M430 810H650V1040H430Z',
  'M500 170H810V511H500Z',
  'M500 0H810V170H500Z',
  'M500 511H810V810H500Z',
  'M269 625H500V810H269Z',
  'M0 490H18V435H185V510H364V625H269V810H0Z',
  'M185 110H500V510H185Z',
  'M364 510H500V625H364Z',
];
function mapDialog() {
  const active = camera?.site || 0;
  const zoneBySite = [-1, 6, 3, 0, 5, 0, 4, 2, 1, 7];
  const on = (i) => zoneIds[zoneBySite[i]].some((k) => (review ? review.after : lab.s.dev)[k] > 0);
  const dashes = (a, b, step, pos, dir) =>
    Array.from({ length: Math.floor((b - a) / step) + 1 }, (_, i) =>
      dir ? `M${pos} ${a + i * step}h52` : `M${a + i * step} ${pos}v47`,
    ).join(' ');
  const widths = [0, 185, 430, 500, 650, 810];
  const table = Array.from(
    { length: 4 },
    (_, i) =>
      `<rect x="${i % 2 === 0 ? 519 : 626}" y="${i < 2 ? 673 : 730}" width="37" height="41" rx="7"/>`,
  ).join('');
  const shape = `<svg class="footprint" viewBox="-32 -127 970 1215" aria-hidden="true">
 <g fill="none" stroke="#8c88ae" stroke-width="2"><path d="M0 -58V-103M810 -58V-103M0 -89H810M0 -44H810M840 110H917M840 1040H917M900 110V1040"/>
 ${widths.map((x) => `<path d="M${x} -55v21"/>`).join('')}<path d="M-7 -82l14 -14M803 -82l14 -14M893 117l14 -14M893 1047l14 -14"/></g>
 <g font-size="25" font-weight="500" text-anchor="middle" fill="#b4b2ce">${widths
   .slice(1)
   .map((x, i) => `<text x="${(x + widths[i]) / 2}" y="-55">${(x - widths[i]) * 10}</text>`)
   .join('')}
 <g font-size="31" fill="#e3dcfa"><rect x="313" y="-122" width="184" height="43" rx="10" fill="#1e1f2e"/><text x="405" y="-89">8100 mm</text><g transform="translate(899 576) rotate(90)"><rect x="-103" y="-26" width="206" height="51" fill="#1e1f2e"/><text y="10">9300 mm</text></g></g></g>
 <path d="M364 510h136v115H364Z" fill="#302f42"/>
 ${destinations.map(([i], j) => `<path class="spaceShape" data-enter="${i}" id="space${i}" d="${roomPaths[j]}" fill="${i === active ? '#493c65' : on(i) ? '#433a36' : '#2d3346'}"/>`).join('')}
 <g fill="none" stroke="#a09cac" stroke-width="3.2" stroke-linejoin="round" opacity=".72">
 <path d="M192 170h301M192 115h301M198 501v-56h152v56M442 181h46v177h-46zM205 224h202v178H205zM214 224v178M263 224v178M215 313h48M21 505h155M20 788V588h163v200zM20 737h163M19 765h164M207 635h52v165h-52zM8 517h54v52H8z"/>
 <rect x="510" y="195" width="87" height="250" rx="16"/><path d="M539 196v248M540 278h56M540 361h56M511 457h83v47h-83zM754 185h47v314h-47zM787 255v183M761 636h40v399h-40zM785 813h-23M708 9h90v146h-90zM512 17h64v134h-64zM528 51v64M512 79h15"/>
 <circle cx="620" cy="84" r="27"/><circle cx="754" cy="81" r="35"/><circle cx="754" cy="81" r="24"/>
 ${table}<rect x="551" y="656" width="81" height="133" rx="8"/>
 <path d="M279 795v-87h48q46 0 46 46v41zM391 795v-46h95v46zM283 653h42q31 0 31 21t-31 21h-42zM439 1029V821h200v50H488v158zM549 961h89v67h-89zM451 893h27v58h-27zM430 813h-72v216h72"/>
 <path d="${dashes(838, 1020, 13, 366, true)}" stroke-width="2"/><circle cx="570" cy="847" r="15"/><circle cx="609" cy="847" r="15"/>
 <path stroke-dasharray="6 6" d="M471 508v-81a81 81 0 0 0-81 81M364 523h-83a83 83 0 0 0 83 83M487 626v78a78 78 0 0 1-78-78M772 1038v-98a98 98 0 0 0-98 98"/>
 </g>
 <g fill="none" stroke="#d9d6e3" stroke-width="10" stroke-linejoin="round"><path d="M500 1V510h-25M389 510H185V110h31M467 110H500M500 170h32M740 170h70M810 0v1040h-39M673 1040H430V810H0V490h18v-55h12M163 435h22M364 510v12M364 612v13M408 625H269v185M489 625h11v185H430M500 810H650v18M650 959v81M185 490h-24"/></g>
 <path d="M500 0h310M500 7h305M216 110h251M216 117h251M30 435h133M30 442h133M650 820v84M657 820v84" stroke="#9cc9e7" fill="none" stroke-width="4"/>
 </svg>`;
  const buttons = destinations
    .map(
      ([i, x, y, name]) =>
        `<button data-enter="${i}" class="roomTarget ${i === active ? 'selected' : ''}" style="left:${(x + 32) / 9.7}%;top:${(y + 127) / 12.15}%" aria-label="进入${name}"><span class="dot ${on(i) ? 'lit' : ''}"></span>${name}</button>`,
    )
    .join('');
  modal.classList.add('mapOpen');
  dialog(
    '户型导览',
    `<div class="planNote"><span><i class="dot lit"></i>有灯开启</span><span>图纸轴线尺寸 · 点击房间进入</span></div><div class="drawing">${shape}${buttons}</div><button class="allHome" data-enter="0">${icon('House')}返回全屋俯瞰</button>`,
  );
  const drawing = $('.drawing');
  drawing.onpointerover = (e) => {
    const i = e.target.closest('[data-enter]')?.dataset.enter;
    $$('.spaceShape').forEach((r) => r.classList.toggle('hovered', r.dataset.enter === i));
  };
  drawing.onpointerleave = () => $$('.spaceShape').forEach((r) => r.classList.remove('hovered'));
}
$('#map').onclick = mapDialog;
