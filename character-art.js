import {profileFor,recipeFor,featured} from './character-identity.js?v=7931bd99c2';
import {contrast} from './color.js?v=7931bd99c2';
const ink='#242424';
const path=d=>`<path d="${d}"/>`;
export const bodies=[
path('M47 99Q33 69 63 60Q69 34 94 45Q120 29 143 44Q175 25 183 61Q211 62 198 99Q218 167 180 183Q121 208 60 183Q28 169 47 99Z'),
path('M42 179L32 112Q35 63 76 47Q117 18 157 49Q201 62 205 112L191 182L160 160L132 183L101 161L75 182L59 168Z'),
'<circle cx="120" cy="120" r="76"/>',
path('M43 137Q40 70 112 65Q190 64 194 137Q194 187 149 190H86Q43 190 43 137Z'),
path('M48 128Q45 67 119 65Q194 62 194 130Q195 193 122 195Q48 194 48 128Z'),
path('M37 65L82 80L104 33L129 78L179 37L170 91L218 102L181 132L205 181L149 170L111 207L91 160L37 172L53 128L18 108L58 98Z'),
path('M40 105Q43 31 120 32Q196 31 201 105L167 115L174 177Q154 200 120 191Q85 201 66 177L74 115Z'),
path('M83 180V133Q43 147 39 113V83Q40 65 55 66Q71 66 70 85V105H83V58Q83 31 110 32Q136 32 136 59V117H150V89Q150 70 166 70Q182 70 182 88V125Q184 152 136 145V180Z'),
path('M37 170Q24 80 105 47Q150 23 192 42Q216 125 151 173Q97 206 37 170Z'),
path('M65 174Q21 155 46 120Q15 85 59 70Q61 25 101 43Q133 13 158 51Q201 37 197 84Q229 108 191 138Q192 184 151 177Q108 210 87 176Z'),
path('M39 130Q33 42 121 41Q205 43 202 132Q189 157 171 138Q154 161 135 140Q118 163 99 139Q80 159 63 138Q47 152 39 130Z'),
path('M53 132Q9 121 29 80L66 95Q105 46 164 69Q215 88 207 129Q196 171 147 178Q91 190 60 152L26 177Q9 144 53 132Z'),
path('M62 178Q13 153 31 118Q11 82 45 68Q46 33 77 41Q101 17 122 43Q153 16 171 44Q206 37 201 72Q234 91 210 119Q220 157 180 177Z'),
path('M58 128Q32 42 120 39Q209 43 183 128Q220 138 204 165Q194 184 170 161Q177 198 146 194Q127 192 127 167Q112 211 88 187Q76 178 88 158Q45 195 28 168Q15 144 58 128Z'),
'<circle cx="120" cy="116" r="72"/>',
path('M46 168Q19 103 76 78L173 29L160 67L213 53L178 97Q216 144 171 176Q111 209 65 181Z'),
path('M70 158L46 182L50 122L69 109Q73 59 120 28Q169 61 171 111L193 128L194 181L169 158L156 183H83Z'),
'<rect x="45" y="59" width="151" height="125" rx="23"/>',
path('M57 96Q33 25 64 20Q83 12 94 82H139Q140 12 169 18Q202 23 178 97Q218 129 185 173Q158 202 103 191Q31 190 39 137Q39 111 57 96Z'),
path('M55 171Q17 170 22 132Q24 101 54 99Q48 57 87 53Q118 37 140 67Q183 39 199 85Q231 90 225 131Q220 175 184 174Z'),
path('M65 70L28 53L33 100L16 141L61 156Q104 190 159 163L205 182L201 139L223 99L181 82Q128 44 65 70Z'),
path('M120 27Q107 62 68 99Q26 143 64 178Q117 215 174 179Q215 141 172 96Q135 61 120 27Z'),
path('M28 178L84 62Q99 42 114 71L131 99L155 46Q163 28 174 48L220 178Z'),
'<path d="M37 77L120 33L204 77V182H37Z"/>',
path('M84 112Q51 78 80 43Q103 17 113 29Q150 41 150 75Q155 100 134 112L142 181Q120 204 99 182Z'),
path('M79 181V72L119 23L161 72V181Z'),
path('M51 65H166V86Q212 72 210 114Q206 149 167 143Q170 186 118 190Q51 188 51 151Z'),
'<circle cx="120" cy="116" r="80"/>',
path('M56 66Q40 34 60 28L79 27Q94 27 100 63L94 84H149L144 61Q150 24 168 28L186 31Q202 39 183 75L170 100Q197 132 201 181H39Q41 130 68 102Z'),
path('M65 76Q80 68 95 76Q110 62 124 77Q142 64 155 78Q174 65 179 80V182Q121 199 65 182Z'),
path('M108 96Q59 19 33 57Q12 96 63 122Q15 139 48 174Q82 204 112 146Q120 171 127 145Q167 206 198 170Q226 138 177 120Q221 80 191 49Q157 26 129 98Z'),
path('M55 168Q24 107 66 67Q108 27 153 61Q181 82 172 134L200 133L204 95Q220 82 224 102L218 163Q208 186 169 187H77Z'),
path('M51 153L42 88L85 38L129 54L160 27L196 87L186 161L123 196Z'),
path('M39 170L72 141L118 29L145 57L159 138L201 165Q125 209 39 170Z'),
path('M54 71L121 34L190 71V160L123 199L54 160Z'),
path('M43 130Q29 76 87 63Q135 42 169 89L206 104L178 120Q191 169 140 187Q90 208 54 167L29 185L37 151Z'),
path('M40 153Q27 79 102 58Q179 43 193 119Q218 113 224 82Q243 126 210 161Q159 199 83 187Q56 181 40 153Z'),
path('M65 112L22 51L27 129L57 142L60 181L91 169Q119 198 151 170L182 183L185 145L218 127L218 48L173 109L152 80L137 45L120 75L102 43L86 79Z'),
path('M120 24L139 53L171 34L172 69L209 67L188 97L219 118L188 139L205 172L170 171L166 207L138 185L116 215L98 182L63 201L65 164L28 163L51 135L20 111L53 92L38 57L75 61L83 28L104 51Z'),
path('M73 58H168V86L188 109V177Q123 199 53 177V110L73 87Z')
];
export const eyes=Array.from({length:20},(_,i)=>{const v=i%5,t=Math.floor(i/5),y=111+v%2*3;return [92,145].map((x,j)=>t===0?`<ellipse cx="${x}" cy="${y}" rx="${7+v%3}" ry="${12+v}" fill="var(--face)" stroke="none"/>`:t===1?`<path d="M${x-9} ${y}Q${x} ${y-12-v} ${x+9} ${y}" fill="none" stroke="var(--face)"/>`:t===2?`<ellipse cx="${x}" cy="${y}" rx="${10+v}" ry="${14-v}" fill="white"/><ellipse cx="${x+(j?1:-1)*(v%3)}" cy="${y+2}" rx="4" ry="${7+v}" fill="${ink}" stroke="none"/>`:`<path d="M${x-10} ${y-8+v}l20 ${j?-v:v}M${x-6} ${y+5}h12" stroke="var(--face)" fill="none"/>`).join('');});
export const mouths=Array.from({length:15},(_,i)=>{const v=i%5;return i<5?`<path d="M${108-v} 140Q120 ${155+v} ${132+v} 140" fill="none" stroke="var(--face)"/>`:i<10?`<ellipse cx="120" cy="144" rx="${4+v}" ry="${6+v}" fill="var(--face)" stroke="none"/>`:`<path d="M${104-v} 137Q120 ${169-v} ${136+v} 137Z" fill="var(--face)" stroke="var(--face)"/><path d="M113 149q8 -5 16 0" fill="none" stroke="var(--accent)" stroke-width="3"/>`;});
export const limbs=Array.from({length:15},(_,i)=>{const up=i%3===0;return `<path d="M62 141Q${22+i} ${up?110:164} 27 ${up?98:171}M179 139Q${217-i} ${up?115:169} 216 ${up?104:169}" fill="none"/><ellipse cx="27" cy="${up?98:171}" rx="10" ry="12" fill="white"/><ellipse cx="216" cy="${up?104:169}" rx="10" ry="12" fill="white"/><path d="M88 175L${80+i} 208M151 174L${160-i} 208" fill="none"/><ellipse cx="${72+i}" cy="211" rx="20" ry="9" fill="var(--secondary)"/><ellipse cx="${169-i}" cy="211" rx="20" ry="9" fill="var(--secondary)"/>`;});
export const hats=Array.from({length:30},(_,i)=>{const v=i%5,t=Math.floor(i/5);return t===0?`<path d="M84 56L${80+v} 28L103 43L120 ${19+v}L139 43L${162-v} 29L157 57Z"/>`:t===1?`<path d="M115 62Q${73+v} 26 91 19Q121 19 121 55Q138 16 ${170-v} 25Q166 52 121 64Z"/>`:t===2?`<ellipse cx="120" cy="50" rx="${39+v*2}" ry="8"/><path d="M94 47V${25+v}H145V47Z"/>`:t===3?`<path d="M105 58L${118+v} 20L139 58Z"/><circle cx="${118+v}" cy="20" r="5" fill="var(--secondary)"/>`:t===4?`<path d="M120 60V35" fill="none"/><circle cx="120" cy="${27+v}" r="${9+v}"/>`:`<path d="M99 56Q${68+v} 20 116 42Q${170-v} 20 142 56Z"/><circle cx="120" cy="49" r="${5+v}"/>`;});
const propShapes=[
'<rect x="-14" y="-18" width="28" height="36" rx="2"/><path d="M-6-10h12M-6-2h12M-6 6h8" fill="none"/>',
'<circle r="16"/><circle r="6" fill="var(--secondary)"/><path d="M0-16v-8M-16 0h-8"/>',
'<path d="M-10-16h20v8h5v20h-30v-20h5Z"/><path d="M-8-2h16"/>',
'<path d="M-16 12L8-16L16-8L-8 20Z"/><path d="M8-16l3-9l10 10l-5 7" fill="var(--secondary)"/>',
'<rect x="-17" y="-12" width="34" height="25"/><circle r="8" fill="var(--secondary)"/><path d="M-10-12v-6h10v6"/>',
'<path d="M-16-10H12V12H-16Z M12-7Q27-7 20 6H12"/><path d="M-8-17q-5-5 0-9M3-17q-5-5 0-9" fill="none"/>',
'<path d="M0-22L8-6L25-5L12 6L16 22L0 14L-16 22L-12 6L-25-5L-8-6Z"/>',
'<path d="M-18-13L18-13L12 18H-12Z"/><path d="M-14-5h28"/>',
'<path d="M0 18V-12Q-18-25-17-9Q-16 2 0 4Q18-3 17-16Q7-23 0-12"/>',
'<path d="M-18-16H18V17H-18Z"/><path d="M-12 8l8-12l9 9l8-16" fill="none"/>'
];
export const accessories=Array.from({length:40},(_,i)=>`<g transform="translate(${177+i%4*2} ${160-i%4*3}) rotate(${i%4*8-12}) scale(${.65+i%4*.07})" fill="var(--accent)">${propShapes[Math.floor(i/4)]}</g>`);
export const patterns=Array.from({length:25},(_,i)=>{const v=i%5,t=Math.floor(i/5);return t===0?`<path d="M48 ${164-v*3}Q120 ${135+v*3} 195 ${164-v*3}V200H40Z"/>`:t===1?Array.from({length:3+v},(_,j)=>`<circle cx="${60+j*20}" cy="${162+j%2*9}" r="${3+v/2}"/>`).join(''):t===2?`<path d="M45 ${69+v*4}l35-25l22 16l22-16l30 25l25-18l24 18" fill="none" stroke-width="${5+v}"/>`:t===3?`<path d="M54 150l${16+v*2} 23m8-23l${16+v*2} 23m8-23l${16+v*2} 23" fill="none" stroke-width="${5+v}"/>`:`<ellipse cx="120" cy="${166+v}" rx="${31+v*4}" ry="${15+v}"/>`;});
function anatomy(body,accent,secondary){return ({0:`<path d="M72 62Q114 17 164 61Q122 87 72 62Z" fill="${secondary}"/>`,1:`<circle cx="113" cy="42" r="22" fill="${secondary}"/><path d="M162 52l8 15l16 2l-12 11l3 17l-16-8l-15 9l3-18l-13-11l18-2Z" fill="${accent}"/>`,2:`<circle cx="48" cy="51" r="18" fill="${secondary}"/><circle cx="194" cy="66" r="23" fill="${accent}"/>`,3:`<path d="M118 66Q62 12 87 13Q139 16 118 66Q150 7 177 28Q191 45 118 66Z" fill="${secondary}"/>`,4:`<circle cx="66" cy="64" r="28" fill="${secondary}"/><circle cx="173" cy="64" r="28" fill="${secondary}"/>`,5:`<path d="M64 83L85 37L108 70L130 33L154 79Z" fill="${accent}"/>`,7:`<path d="M92 75v12m30 8v12m-30 36v12m65-43v12" fill="none" stroke="${secondary}"/>`,10:`<path d="M65 143q-20 36 0 54m30-52q-10 45 4 61m28-61q18 33 0 56m28-58q-7 42 17 49" fill="none" stroke="${secondary}" stroke-width="8"/>`,11:`<path d="M114 69l26-21l18 25M155 145l-15 30l-18-25" fill="${accent}"/>`,12:`<path d="M120 180L65 73M120 180L119 54M120 180L176 73" fill="none" stroke="${secondary}"/>`,14:`<ellipse cx="120" cy="129" rx="102" ry="25" transform="rotate(-20 120 129)" fill="none" stroke="${accent}" stroke-width="12"/>`,16:`<circle cx="120" cy="84" r="23" fill="${accent}"/><path d="M95 184L105 211L120 192L136 211L145 184" fill="${secondary}"/>`,17:`<path d="M120 57V32"/><circle cx="120" cy="26" r="10" fill="${accent}"/><rect x="33" y="93" width="14" height="46" fill="${secondary}"/><rect x="195" y="93" width="14" height="46" fill="${secondary}"/>`,19:`<path d="M65 190l-6 17m45-17l-6 17m45-17l-6 17m45-17l-6 17" stroke="${accent}" fill="none"/>`,23:`<path d="M38 79L120 135L203 79" fill="none" stroke="${secondary}"/>`,24:`<path d="M88 112H137V135H92Z" fill="${accent}"/>`,25:`<path d="M80 73H159M105 74V177M135 74V177" fill="none" stroke="${secondary}"/><path d="M108 39l11-15l12 15" fill="${accent}"/>`,27:`<circle cx="120" cy="116" r="53" fill="none" stroke="${secondary}" stroke-width="3"/><circle cx="120" cy="116" r="31" fill="${accent}"/>`,29:`<path d="M123 68Q91 40 124 15Q152 43 123 68Z" fill="${accent}"/>`,31:`<path d="M119 154Q62 157 61 113Q61 76 100 75Q138 74 140 109Q138 138 110 133Q91 128 102 110" fill="none" stroke="${secondary}" stroke-width="7"/>`,32:`<path d="M86 39L100 166L123 195L144 102L161 29M43 88L100 166L187 162" fill="none" stroke="${secondary}"/>`,33:`<path d="M73 142L158 139L163 155L66 158Z" fill="${accent}"/>`,34:`<path d="M55 72L122 111L190 72M122 111V198" fill="none" stroke="${secondary}"/>`,35:`<path d="M74 147Q106 184 148 141Q119 157 74 147Z" fill="${secondary}"/>`,36:`<path d="M112 55Q80 23 107 15M119 54Q151 21 165 41" fill="none" stroke="${accent}" stroke-width="6"/>`,39:`<path d="M74 59V38H167V59Z" fill="${secondary}"/>`})[body]||'';}
export const moduleCounts={body:bodies.length,eyes:eyes.length,mouth:mouths.length,limbs:limbs.length,hat:hats.length,accessory:accessories.length,pattern:patterns.length};
export const characterParts=recipeFor;
export function characterSVG({seed=1,colors=['#F6C9DC','#F34D93','#F9E15B'],locked=false}={}){
const p=recipeFor(seed),profile=profileFor(seed),special=!!featured[seed],secret=seed>1490,[a,b,c,d=b,e=c]=colors,face=seed===301?'#FFFFFF':contrast(a,ink)>=3?ink:contrast(a,c)>=3?c:'#FFFFFF',body=bodies[p.body],clip='cv-body-'+seed;
const limbsOn=!special&&![1,2,8,10,11,12,13,14,15,19,20,21,22,30,32,36,37,38].includes(p.body);
const transform=special?'':`transform="translate(120 120) rotate(${profile.tilt}) scale(${profile.scaleX} ${profile.scaleY}) translate(-120 -120)"`;
const baseAnatomy=anatomy(p.body,seed===601?b:c,b),behind=[4,10,16,17,19,36].includes(p.body)?baseAnatomy:'';
let featureFace=special?`<ellipse cx="93" cy="119" rx="7" ry="13" fill="${face}" stroke="none"/><ellipse cx="146" cy="119" rx="7" ry="13" fill="${face}" stroke="none"/><path d="M108 145Q120 160 132 145" fill="none" stroke="${face}"/><ellipse cx="69" cy="142" rx="13" ry="7" fill="${seed===601?b:c}" stroke="none"/><ellipse cx="172" cy="142" rx="13" ry="7" fill="${seed===601?b:c}" stroke="none"/>`:eyes[p.eyes]+mouths[p.mouth];
if(!special&&[7,24,25,29,33,35].includes(p.body))featureFace='<g transform="translate(120 130) scale(.63 .75) translate(-120 -111)">'+featureFace+'</g>';
if(seed===401)featureFace=`<ellipse cx="120" cy="145" rx="43" ry="30" fill="${seed===601?b:c}" stroke="none"/>`+featureFace;
if(!special&&[10,15,16,30,37].includes(p.body))featureFace='<g transform="translate(120 110) scale(.72 .68) translate(-120 -122)">'+featureFace+'</g>';
const secretOverlay=secret?[`<path d="M73 69q6 44 18 0m28-4q8 49 19 0" stroke="${c}" stroke-width="9" fill="none"/>`,`<path d="M53 68l-14-23m145 12l22-17" stroke="${c}" stroke-width="7"/>`,`<path d="M47 83V63H68m105 0h20v20M47 157v20h21m105 0h20v-20" fill="none" stroke-dasharray="4 5"/>`,`<ellipse cx="120" cy="118" rx="43" ry="32" fill="${c}"/><ellipse cx="120" cy="118" rx="12" ry="24" fill="${b}"/>`,`<path d="M50 58l-16-20m162 19l18-21" stroke="${c}" stroke-width="7"/>`,`<path d="M80 107h22m31 0h23M108 147h25" stroke="${b}" stroke-width="6"/>`,`<circle cx="75" cy="47" r="14" fill="${c}"/><circle cx="169" cy="47" r="14" fill="${b}"/>`,`<path d="M43 82V55H70m104 0h25v27M43 151v27h27m104 0h25v-27" fill="none" stroke="${c}"/>`,`<path d="M164 70l8-18l-16-1l12-19" stroke="${c}" fill="none"/>`,`<circle cx="120" cy="119" r="103" fill="none" stroke="${d}" stroke-width="3" stroke-dasharray="5 12"/>`][seed-1491]:'';
return `<svg xmlns="http://www.w3.org/2000/svg" class="creature ${locked?'locked':''} ${seed>1420?'rare-creature':''}" viewBox="${special?'5 5 230 230':'-15 -15 270 270'}" role="img" aria-label="${locked?'尚未解鎖的角色剪影':'原創色彩生物'}" style="--secondary:${b};--accent:${c};--face:${face}"><defs><clipPath id="${clip}">${body}</clipPath></defs><g stroke="${ink}" stroke-width="3.8" stroke-linejoin="round" stroke-linecap="round" ${transform}>${limbsOn?limbs[p.limbs]:''}${behind}<g fill="${a}">${body}</g>${!special?`<g clip-path="url(#${clip})" fill="${d}" stroke="${e}" opacity="1">${patterns[p.pattern]}</g>`:''}${behind?'':baseAnatomy}${!special&&[0,2,4,18,21,22,34].includes(p.body)?`<g fill="${c}">${hats[p.hat]}</g>`:''}${featureFace}${!special&&profile.variant%3===1?accessories[p.accessory]:''}${secretOverlay}</g></svg>`;
}
