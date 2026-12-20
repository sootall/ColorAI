import {catalogPalettes} from './catalog-palettes.js?v=7931bd99c2';
import {featured,profileFor,recipeFor,roleNames,roleEnglish,shapeEnglish} from './character-identity.js?v=7931bd99c2';
import {hsl,generate,rgb,toHsl} from './color.js?v=7931bd99c2';
export const nav=[['home','HOME','首頁'],['explore','EXPLORE','靈感探索'],['academy','ACADEMY','知識學院'],['lab','COLOR LAB','色彩實驗室'],['arcade','ARCADE','色彩遊樂場'],['commission','DESIGN STUDIO','設計師事務所'],['dex','COLORDEX','生物圖鑑'],['studio','MY STUDIO','我的工作室'],['space','3D SPACE','3D 室內規劃'],['vector','VECTOR','2D 向量排版']];
export const palettes=[
['p1','草莓唱片行','STRAWBERRY VINYL',['#F6C9DC','#F34D93','#242424','#F9E15B','#F8F6F0'],'快樂','復古','時尚','分裂互補色'],
['p2','森林裡的慢日子','SLOW FOREST',['#DCE6CD','#284A38','#97B478','#D0AA72','#F7F6E8'],'療癒','日系','教育','類似色'],
['p3','午夜訊號','MIDNIGHT SIGNAL',['#20204A','#9F95ED','#D7E349','#F3F1FA'],'神秘','科技','科技','互補色'],
['p4','海鹽蘇打','SALT & SODA',['#D9F0F2','#226C84','#8CC1C8','#F2B57C','#FAF7EE'],'溫柔','極簡','醫療','互補色'],
['p5','橘子俱樂部','ORANGE CLUB',['#EF713E','#2E3B78','#F3E7CA','#242424'],'活力','街頭','娛樂','互補色'],
['p6','午後咖啡','AFTERNOON BREW',['#EBDAC0','#4C332B','#AA795B','#D2A88A'],'療癒','復古','餐飲','單色'],
['p7','粉紅噪音','PINK NOISE',['#EE7BA7','#443C88','#F2DD61','#F9F4ED'],'浪漫','包浩斯','美妝','三角色'],
['p8','靜靜的白','QUIET SPACE',['#F4F3EF','#363A38','#B5BBB6'],'孤獨','極簡','醫療','單色'],
['p9','夏日祭典','SUMMER FEST',['#FAD956','#C93B4D','#276A86','#F7F1D9'],'快樂','日系','娛樂','三角色'],
['p10','薄荷實驗','MINT EXPERIMENT',['#B4E2D1','#273D49','#D8BBE9','#F6F4ED'],'療癒','科技','醫療','分裂互補色'],
['p11','月光花園','MOON GARDEN',['#48405E','#C6A9CE','#84AAA0','#F1E8D9'],'神秘','奇幻','時尚','類似色'],
['p12','紙上建築','PAPER STRUCTURE',['#E6C744','#B74035','#274F7B','#F3EEE3','#242424'],'活力','包浩斯','教育','三角色']
].map(([id,name,en,colors,mood,style,industry,relation],i)=>({id,name,en,colors,mood,style,industry,relation,character:i+1,ratios:colors.length===5?[60,20,10,5,5]:colors.length===4?[60,25,10,5]:[60,30,10],use:`適合${industry}品牌、海報與社群視覺。可從大面積淺底與少量強調色開始。`}));
export const families=['甜點夢境','自然森林','海洋深藍','宇宙星空','復古懷舊','日系清新','街頭潮流','科技未來','四季氣候','情緒心理','藝術流派','奇幻魔法','極簡中性','異想世界','專業設計','隱藏神秘'];
const prefixes=['奶油','松露','星糖','軟軟','泡泡','琥珀','微光','斑點','圓圓','絨絨'];
const creatures=['小旅人','跳跳獸','耳朵精','口袋靈','圓舞怪','小畫家','漫遊者','捲捲怪','球球精','收藏家'];
const bases=[335,130,205,260,30,165,355,195,65,290,45,275,0,310,210];
const secretNames=['腐爛果凍','眼睛爆炸怪','隱形幽靈','無光之眼','尖叫刺蝟','厭世小石頭','負片外星人','再大一點怪','熬夜幽靈','創世星靈'];
const secretPalettes=[['#7A8142','#9B5D78','#BDC46A'],['#FF00EE','#00FF80','#FFFF00'],['#EEEEEE','#EFEFEF','#F1F1F1'],['#09091A','#181122','#111D22'],['#FF2200','#00EEFF','#C000FF'],['#444444','#888888','#DDDDDD'],['#093623','#0CB26C','#DBDBDB'],['#F6C9DC','#242424','#F34D93'],['#17172C','#BAB6DE','#F9E15B'],['#F6C9DC','#F9E15B','#8ABAD4','#242424','#FFFFFF']];
export const characters=Array.from({length:1500},(_,i)=>{const id=i+1,f=i<1490?Math.floor(i/100):15,k=i%100,secret=id>1490;const base=hsl(bases[f] +(k%10-5)*3.7,f===12?3+(k%4):40+(k%7)*6,32+Math.floor(k/10)*4.6);const colors=secret?secretPalettes[id-1491]:generate(base,3+k%3,['類似色','互補色','三角色','單色','分裂互補色'][k%5]);const name=secret?secretNames[id-1491]:families[f]+prefixes[Math.floor(k/10)]+creatures[k%10];return {id,name,en:secret?['Jelly Oddity','Neon Burst','Invisible Ghost','Lightless Eye','Screaming Hedgehog','Quiet Pebble','Negative Alien','Make It Bigger','Night Owl','Genesis Spirit'][id-1491]:`Chromatic ${f+1}-${String(k+1).padStart(2,'0')}`,family:families[f],rarity:secret?'SECRET':id<=750?'N':id<=1200?'R':id<=1420?'SR':id<=1480?'SSR':'UR',colors,codes:colors.map(c=>({hex:c,rgb:rgb(c),hsl:toHsl(c).map(Math.round)})),relation:['類似色','互補色','三角色','單色','分裂互補色'][k%5],personality:['好奇而安靜','喜歡和朋友分享靈感','熱愛觀察細微變化','充滿行動力','擅長整理創作'][k%5],story:`住在${families[f]}星域的${secret?secretNames[id-1491]:prefixes[Math.floor(k/10)]+creatures[k%10]}，每天將沿途發現的光影收進色彩筆記。牠的第 ${k+1} 次旅行，留下了這組專屬配色。`,habitat:families[f]+'星域',feeling:['柔和與親近','安定與秩序','活力與對比','沉靜與專注','奇想與探索'][k%5],use:['品牌識別','海報設計','包裝設計','網頁介面','空間提案'][k%5],ratios:colors.length===3?[60,30,10]:colors.length===4?[60,25,10,5]:[60,20,10,5,5],cost:id<=750?15:id<=1200?25:id<=1420?40:id<=1480?60:100,condition:secret?'在創作旅途中尋找線索。':`透過學習獎勵，或使用 ${id<=750?15:id<=1200?25:id<=1420?40:id<=1480?60:100} 色彩幣解鎖。`,seed:id,body:i%40,eyes:Math.floor(i/7)%20,mouth:Math.floor(i/11)%15,limbs:i%15,hat:Math.floor(i/3)%30,accessory:Math.floor(i/5)%40,pattern:i%25};});
// Art edition keeps all IDs, rarity, costs and unlock rules stable. Saved user palettes stay untouched.
for(const c of characters){const p=profileFor(c.id),f=featured[c.id],secret=c.id>1490;c.legacyName=c.name;Object.assign(c,recipeFor(c.id));c.theme=p.theme;c.artEdition=3;c.colors=catalogPalettes[c.id];c.codes=c.colors.map(hex=>({hex,rgb:rgb(hex),hsl:toHsl(hex).map(Math.round)}));c.ratios=c.colors.length===3?[60,30,10]:c.colors.length===4?[60,25,10,5]:[60,20,10,5,5];if(!secret){c.name=f?.name||c.family+'・'+p.theme+roleNames[p.variant];c.en=f?.en||(shapeEnglish[p.body]+' '+roleEnglish[p.variant]+' / '+String(p.family+1).padStart(2,'0'));c.personality=f?.personality||['先觀察輪廓，再決定下一步','珍惜細節，喜歡整理不同材質','隨性而勇敢，把沿途的色彩帶回家','愛實驗，總想找到新的主次關係','耐心而敏銳，記得每一個細微差異','安靜可靠，擅長修好不平衡的構圖','熱情輕快，把靈感分享給遠方朋友','有自己的節奏，喜歡替畫面留下空白','直率活潑，常用一個重點吸引目光','沉穩又好奇，守護尚未成形的點子'][p.variant];c.story=f?.story||'在'+c.family+'的街角，'+p.theme+roleNames[p.variant]+'每天練習'+['觀察光線在物件上的位置','收集被忽略的小小紋理','把旅程畫成一本色彩地圖','用三種色塊調出不同氣氛','記下每一次明暗變化','修補失去主次的海報','替朋友傳遞新的配色提案','將複雜畫面整理得清楚','用節奏打開大家的想像','為新創作留下一盞小燈'][p.variant]+'。牠以 '+c.colors[0]+' 作為主色，讓 '+c.colors[2]+' 留在最有個性的細節裡。';c.habitat=f?.habitat||c.family+'・'+['觀察台','素材小舖','步行小徑','配色工房','手帳書房','修補室','郵務站','編輯部','小劇場','夜間展台'][p.variant];c.feeling=f?.feeling||'主色建立家族氣氛；輔色提供面積層次，強調色集中於配件與紋理。這是創作方向，不是固定心理規則。';c.relation='家族主色與對比層次';c.designNote='造型主題：'+p.theme+'。以固定姿態、表情與配件組合建立個性；主色 '+c.colors[0]+'、輔色 '+c.colors[1]+'、強調色 '+c.colors[2]+'。';}}
export const lessons=[
['色彩的三種個性','色相、明度、彩度','色相是顏色的種類；明度是明暗感受；彩度描述鮮豔程度。此處的滑桿採 HSL 模型，其中 L 不等同於人眼感知明度。','將彩度調到 0，會發生什麼？',['變成無彩色','一定變白色','色相增加'],0,'彩度為 0 時成為灰階；是否偏白還取決於明度。'],
['走進色相環','RGB 與色相關係','此實驗以 RGB 衍生的 HSL 色相環呈現。相差 180° 為此模型的互補色；傳統 RYB 色輪的對應關係不同，不能直接混用。','HSL 色相環中紅色的互補色是？',['綠色','青色','紫色'],1,'在 RGB／HSL 模型中，紅色與青色相隔 180°。'],
['螢幕與印刷','RGB、CMY、CMYK、RYB','RGB 是加法混色，三色光全開接近白光。CMY 是理想減法模型；實際印刷加入 K 黑墨。RYB 是傳統美術色輪，並非螢幕運算模型。','RGB 三色光全開時接近？',['黑色','棕色','白色'],2,'光相加越亮；理想紅、綠、藍光相加得到白光。'],
['混色的兩種方向','加法與減法','RGB 加法混合光，CMY 減法吸收光。此處的 CMY 示範是理想模型，不是顏料、油墨或印刷色彩的精準模擬。','理想 CMY 的青與黃混合為？',['紅','綠','藍'],1,'青吸收紅，黃吸收藍，留下綠光。'],
['靠近或對望','互補與類似色','類似色的色相相近，容易建立連續感。互補色對比較強，可調整彩度與面積，避免每個區域都爭取注意。','希望畫面更連續，可先嘗試？',['類似色','全部滿彩度','所有色票等量'],0,'類似色是可行起點，不是唯一方案。'],
['三角形的平衡','三角色與分裂互補','HSL 三角色以 120° 間隔分布。分裂互補色取基色對面兩側的色相，例如 150° 與 210°。','HSL 三角色的間隔是？',['30°','120°','180°'],1,'三個色相以 120° 間隔分布在環上。'],
['顏色有溫度嗎','冷暖與相對性','紅橘常被感受為暖，藍青常被感受為冷；但冷暖也取決於周圍色彩。這是視覺感受，與物理溫度不同。','色彩冷暖會受到什麼影響？',['旁邊的顏色','只有色碼','檔案大小'],0,'周圍色彩及使用情境都會影響判斷。'],
['讀懂色彩情緒','心理與文化','粉色可能聯想到柔和，也能在黑色、粗體與街頭圖像中展現力量。聯想受文化、經驗、材質及情境影響。','藍色一定代表冷靜嗎？',['一定','不一定','只在手機上'],1,'色彩與情緒沒有跨所有文化情境的絕對對應。'],
['讓配色有主次','比例與視覺重量','60／30／10 是主色、輔色、強調色的設計起點。高彩度或高對比的小面積也可能有很大的視覺重量。','60／30／10 是？',['必須遵守的標準','參考原則','色彩模型'],1,'它是協助安排主次的參考，不是所有作品都適用。'],
['把焦點留下來','對比與視覺焦點','對比包含明暗、色相、彩度、大小與位置。先決定資訊順序，再選擇少量需要突出的元素。','要突出主要行動，適合？',['每個按鈕都最鮮豔','建立主次對比','刪除所有文字'],1,'主要行動與次要資訊應有可辨識的層級。'],
['眼睛會被騙嗎','同時對比','相同灰色放在深底上可能顯得更亮，放在淺底上可能顯得更暗。背景改變感受，沒有改變色碼。','同時對比中，中心色碼？',['必然改變','可以完全相同','無法測量'],1,'相同實際色碼可能有不同的視覺感受。'],
['讓品牌被記得','品牌色彩','品牌配色需要考慮使用場景、文字、印刷與螢幕，建立主色、輔色與功能色的角色，比單純挑喜歡的色票更重要。','品牌配色應檢查？',['只有 Logo','不同使用情境','只看自己的螢幕'],1,'配色需要能跨不同場景穩定使用。'],
['讓每個人都看得清楚','無障礙色彩','WCAG 一般文字 AA 對比至少 4.5：1，大型文字至少 3：1；AAA 分別為 7：1 與 4.5：1。大型文字約為 18 pt，或 14 pt 粗體。還需標籤與圖示，不能只靠顏色。','一般文字 AA 最低對比是？',['3：1','4.5：1','2：1'],1,'一般文字 AA 為 4.5：1；對比通過不等於整站無障礙驗證通過。'],
['從紙張走進空間','平面與立體應用','材質、光源、反射與觀看角度會影響色彩外觀。螢幕上的配色應搭配實體打樣，空間提案需考慮現場照明。','空間配色完成前應？',['只看 HEX','實際檢查材質與照明','提高所有彩度'],1,'色碼不能完整描述材質和照明造成的外觀差異。']
].map(([name,subtitle,text,question,options,answer,explanation],i)=>({id:'lesson-'+i,name,subtitle,text,question,options,answer,explanation}));
export const games=[['找出不一樣','COLOR DETECTIVE','在相似色塊中找出亮度不同的一塊。'],['修復色相環','HUE REPAIR','依 HSL 色相由 0° 起，從小到大點選色票。'],['色彩記憶','COLOR MEMORY','記住色票順序，再依序點選。'],['比例挑戰','PERFECT BALANCE','使用滑桿重現題目比例。'],['情緒調色師','MOOD MAKER','為故事設計配色，取得情境建議。'],['設計急救室','DESIGN RESCUE','調整文字與背景，改善可讀性。'],['色彩魔法工坊','MIXING MAGIC','依指定色碼調整 RGB 或理想 CMY。'],['錯覺研究所','ILLUSION LAB','觀察不同背景上的中心色塊，判斷色碼。']].map(([name,en,rule],i)=>({id:i,name,en,rule}));
export const briefs=[
['森日咖啡','餐飲','為社區咖啡廳設計外帶包裝，讓附近居民有放慢腳步的感受。','25～45 歲社區居民','#284A38',[15,60],'pack',1],
['莓好日子','美妝','替植物保養品牌設計新品網頁，保留柔和粉色，文字必須清楚。','18～35 歲保養愛好者','#F6C9DC',[20,65],'web',1],
['LOUD 明日音樂祭','娛樂','用鮮明的主視覺吸引年輕樂迷，保留識別黃。','18～30 歲樂迷','#F9E15B',[40,85],'poster',2],
['安和健康','醫療','為健康教育平台建立清楚易讀的首頁，避免過度刺激的滿版高彩度。','各年齡層使用者','#D9F0F2',[10,55],'web',3],
['未來製造所','科技','替設計科技展建立海報，用秩序與少量亮色表達探索精神。','設計師與科技創作者','#20204A',[25,75],'poster',3],
['夜航工作室','專業設計','限時三分鐘完成品牌夜間活動海報。保留底色並確保文案清楚。','夜間展覽觀眾','#17172C',[15,80],'poster',4],
['花間通信','花藝','為社區花店設計名片，保留溫暖粉色並建立清楚的聯絡資訊。','喜歡植物與送禮的居民','#F6C9DC',[10,65],'card',1],
['尾巴商店','寵物用品','為友善寵物品牌設計包裝，以明亮但易讀的配色傳達陪伴。','毛孩照護者','#F9E15B',[20,75],'pack',1],
['半糖點心','餐飲','為手作甜點店設計飲料杯，強調自然與日常的小快樂。','學生與上班族','#EBDAC0',[15,65],'cup',1],
['形狀之間','展覽','規劃幾何設計展海報，讓展覽名稱成為視覺焦點。','設計學生','#B74035',[25,80],'poster',2],
['街角節拍','時尚','為街頭品牌製作社群貼文，以對比構成和清楚的標題吸引注意。','年輕創作者','#EE7BA7',[25,85],'social',2],
['一起學習','教育','替線上課程建立網頁配色，以清晰閱讀及溫和氣氛為優先。','學生與自學者','#DCE6CD',[10,60],'web',3],
['序列研究','企業識別','為材料研究公司建立 Logo 配色，保留深藍主色並避免過多強調色。','研究與設計團隊','#20204A',[10,65],'logo',3],
['慢生活空間','空間','將閱讀空間的品牌色延伸到室內示意，設定牆面、家具和重點色。','共享空間使用者','#D9F0F2',[10,55],'room',4],
['四季選物','產品系列','建立季節選物的包裝配色，讓主色與輔色具有一致的角色。','生活風格消費者','#284A38',[15,70],'pack',4],
['跨域創作節','跨產業','為結合設計、科技與教育的活動建立社群識別，兼顧清楚與探索感。','跨領域創作者','#F9E15B',[20,80],'social',4]
].map(([name,industry,story,audience,required,sat,template,level],i)=>({id:'brief-'+i,name,industry,story,audience,required,sat,template,level,revision:i%3===1?'soft':i%3===2?'focus':'size',reward:60+level*20,restriction:'至少三色色票；前兩色對比達 4.5：1；保留指定品牌色。避免以顏色作為唯一資訊線索。',avoid:'避免所有色彩同時占據同樣視覺權重。'}));

// Additional curated theme starting colors; each palette follows an explicit HSL relationship.
const extraThemes=[['夕陽海岸','#DF835C','活力','日系','餐飲'],['雨後花園','#639C81','療癒','日系','教育'],['藍色房間','#537EAD','孤獨','極簡','醫療'],['紫藤便箋','#AA8DC5','溫柔','日系','美妝'],['琥珀書店','#B48745','療癒','復古','教育'],['草地音樂','#85A951','快樂','街頭','娛樂'],['未來電波','#4F94A8','神秘','科技','科技'],['莓果星期天','#C46C8E','浪漫','復古','美妝'],['霧中森林','#577F73','療癒','極簡','醫療'],['辣椒派對','#D55A45','活力','街頭','餐飲'],['月球漫步','#7673B6','神秘','奇幻','娛樂'],['奶油早晨','#D9B96E','溫柔','日系','餐飲']];
extraThemes.forEach(([name,base,mood,style,industry],i)=>{const relation=['類似色','互補色','三角色','單色'][i%4],colors=generate(base,2+i%4,relation);palettes.push({id:'p'+(13+i),name,en:'CHROMATIC STUDY '+(i+1),mood,style,industry,relation,colors,ratios:colors.length===2?[70,30]:colors.length===3?[60,30,10]:colors.length===4?[60,25,10,5]:[60,20,10,5,5],character:i+13,use:'適合'+industry+'的品牌提案與版面練習。'});});
