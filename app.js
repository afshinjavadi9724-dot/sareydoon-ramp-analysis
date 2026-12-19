'use strict';

const $ = id => document.getElementById(id);
const F = Number.isFinite;
const formats = [0,1,2,3].map(d=>new Intl.NumberFormat('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}));
const formatNumber = (n,d=0) => F(n) ? formats[d].format(n) : '—';
const names = {profile:'شیب و پروفیل',width:'عرض رمپ',compare:'مقایسه با طرح',report:'گزارش و خروجی'};
const chartSets = {
  profile:[{key:'z',area:true}], width:[{key:'w',area:true}],
  'compare-z':[{key:'za',area:true},{key:'zd',color:'design',dash:true}],
  'compare-s':[{key:'ga'},{key:'gd',color:'design',dash:true}],
  'compare-w':[{key:'wa'},{key:'wd',color:'design',dash:true}]
};
const state = {view:'profile',step:5,sample:true,name:'برداشت نمونه',candidates:[],design:[],designEdgeOptions:[],designHover:-1,axis:null,edges:null,profile:[],width:[],compare:[],summaries:{},tips:{},active:{profile:-1,width:-1,compare:-1},camera:{profile:Charts.camera(),width:Charts.camera(),design:Charts.camera()}};
const columns = {
  profile:['ایستگاه (m)','X','Y','Z (m)','اختلاف ارتفاع (m)','شیب (%)','شیب 10 متری (%)'],
  width:['ایستگاه (m)','عرض (m)','X چپ','Y چپ','Z چپ','X راست','Y راست','Z راست'],
  compare:['ایستگاه (m)','Z اجرا','Z طرح','اختلاف Z','شیب اجرا (%)','شیب طرح (%)','اختلاف شیب','عرض اجرا (m)','عرض طرح (m)','اختلاف عرض','انحراف افقی علامت‌دار (m)']
};
const getters = {
  profile:r=>[r.s,r.x,r.y,r.z,r.dz,r.grade,r.grade10],
  width:r=>[r.s,r.w,r.l?.x,r.l?.y,r.l?.z,r.r?.x,r.r?.y,r.r?.z],
  compare:r=>[r.s,r.za,r.zd,r.dz,r.ga,r.gd,r.dg,r.wa,r.wd,r.dw,r.offset]
};
const digits={profile:[2,3,3,3,3,2,2],width:[2,2,3,3,3,3,3,3],compare:[2,3,3,3,2,2,2,2,2,2,2]};
const bookmarks = {};
const pinnedStation = {profile:-1,width:-1};
let noticeTimer, surveyLoad=0, designLoad=0, designMapItems=[];

function note(id,text,ok=false){const node=$(id);node.textContent=text||'';node.hidden=!text;if(id==='notice')node.classList.toggle('ok',ok);}
function notify(text,ok=false){clearTimeout(noticeTimer);note('notice',text,ok);if(ok) noticeTimer=setTimeout(()=>note('notice',''),4500);}
function setting(id,fallback,min=-Infinity){const n=$(id).valueAsNumber;return F(n)?Math.max(min,n):fallback;}
function choice(id){return $(id).value===''?-1:Number($(id).value);}
function fmtOption(c){return `${c.label} · ${formatNumber(c.total,1)} متر${c.closed?' (بسته)':''}`;}
function option(value,text){const o=document.createElement('option');o.value=value;o.textContent=text;return o;}
function fillSelect(id,candidates,selected,empty){
 const el=$(id);el.replaceChildren();if(empty)el.append(option(-1,empty));
 candidates.forEach((c,i)=>el.append(option(i,fmtOption(c))));el.value=String(selected);
}
function autoEdges(design=false) {
 const axis=choice(design?'design-axis':'axis'), list=design?state.design:state.candidates, c=list[axis], C=c?Survey.line(c.points,!design&&$('reverse').checked):null;
 const [a,b]=C?Survey.chooseEdges(C,list,axis):[-1,-1];
 if(!design){fillSelect('edge-a',list,a,'لبه‌ای انتخاب نشده');fillSelect('edge-b',list,b,'بدون لبهٔ دوم');return;}
 const options=[];
 if(a>=0&&b>=0)options.push({label:`لبه‌های شناسایی‌شده: ${list[a].label} + ${list[b].label}`,points:[...list[a].points,...list[b].points]});
 else if(a>=0)options.push({label:`مجموعهٔ دوطرفهٔ شناسایی‌شده: ${list[a].label}`,points:list[a].points});
 for(let i=0;i<list.length;i++)if(i!==axis)options.push({label:list[i].label,points:list[i].points});
 state.designEdgeOptions=options;
 const select=$('design-edges');select.replaceChildren(option(-1,options.length?'بدون لبه (عرض ثابت طرح)':'لبه‌ای برای طرح پیدا نشد'));
 options.forEach((edge,i)=>select.append(option(i,edge.label)));select.value=String(a>=0?0:-1);
}
function selectedEdges(C,list,axis,a,b) {
 if(a<0||a===axis||b===axis||b===a)return null;
 return Survey.sides(C,list[a],list[b]);
}
function uploadMessage(result){
 const messages=[];
 if(result.inferred)messages.push('چیدمان ستون‌ها حدسی است؛ پیش از استفاده، X، Y و Z را با فایل اصلی تطبیق دهید.');
 if(result.approximated)messages.push('قوس‌های DXF با پاره‌خط بین رأس‌ها تقریب زده شده‌اند؛ برای اندازه‌گیری دقیق، ابتدا قوس‌ها را در CAD قطعه‌بندی کنید.');
 if(result.skipped)messages.push(`${formatNumber(result.skipped)} ردیف یا موجودیت نامعتبر یا پشتیبانی‌نشده کنار گذاشته شد.`);
 if(result.unitAssumed)messages.push('واحد DXF مشخص نشده بود؛ با تأیید شما فرض متر استفاده شده است. واحد مختصات را با فایل منبع تطبیق دهید.');
 return messages.join('\n');
}
function checkedDXF(text){
 const parsed=Survey.dxf(text);
 if(F(parsed.unit)&&parsed.unit!==0&&parsed.unit!==6)throw new Error('واحد این DXF متر نیست. مختصات فایل را در نرم‌افزار مبدا به متر تبدیل کنید و دوباره بارگذاری کنید.');
 if(!F(parsed.unit)||parsed.unit===0){
  if(!window.confirm('واحد DXF مشخص نشده است. آیا مطمئن هستید مختصات فایل بر حسب متر هستند؟\n\nاگر تأیید کنید، محاسبات با فرض متر انجام می‌شوند. در غیر این صورت فایل بارگذاری نخواهد شد.'))return null;
  parsed.unitAssumed=true;
 }
 return parsed;
}
function requireCandidates(result){if(!result.candidates.length)throw new Error('مسیر قابل محاسبه پیدا نشد. محور باید دست‌کم دو نقطه با مختصات افقی متفاوت داشته باشد.');}
function useSurvey(result,name,sample=false){
 requireCandidates(result);state.sample=sample;state.name=name;state.candidates=result.candidates;state.surveyMessage=uploadMessage(result);
 fillSelect('axis',state.candidates,Survey.best(state.candidates));autoEdges();
 $('file-name').textContent=name;$('file-detail').textContent=sample?'داده آزمایشی داخلی':`${formatNumber(state.candidates.length)} مسیر قابل انتخاب · پردازش‌شده در مرورگر`;
 document.querySelectorAll('[data-badge]').forEach(b=>{b.classList.toggle('real',!sample);b.lastChild.textContent=sample?' دادهٔ نمونه':' برداشت بارگذاری‌شده';});
 recalculate();
}
function useDesign(result,name){
 requireCandidates(result);state.design=result.candidates;state.designMessage=uploadMessage(result);$('design-name').textContent=name;
 state.designHover=-1;$('design-scene-point').textContent='';
 fillSelect('design-axis',state.design,Survey.best(state.design));autoEdges(true);recalculate();
}
function useSample(){
 surveyLoad++;$('survey-mapping').replaceChildren();$('survey-mapping').hidden=true;clearTimeout(noticeTimer);note('notice','');useSurvey({candidates:Survey.sample()},'برداشت نمونه',true);navigate('profile');
}
function showMapping(hostId,data,apply){
 const host=$(hostId),title=document.createElement('h3'),form=document.createElement('div'),pre=document.createElement('pre'),message=document.createElement('p');
 title.textContent='تطبیق ستون‌های فایل متنی';form.className='fields';pre.dir='ltr';pre.textContent=data.preview.join('\n');message.className='inline-note';message.hidden=true;message.setAttribute('role','status');
 const selects=['X (Easting)','Y (Northing)','Z (ارتفاع)','نام نقطه','کد نقطه'].map((label,i)=>{
  const l=document.createElement('label'),s=document.createElement('select');l.append(label,s);s.append(option(-1,'—'));
  for(let j=0;j<data.count;j++)s.append(option(j,data.names?.[j]||'ستون '+formatNumber(j+1)));s.value=String(data.mapping[i]);form.append(l);return s;
 });
 function update(){try{apply({...Survey.fromText(data,selects.map(s=>+s.value)),inferred:data.inferred});message.hidden=true;}catch(e){message.hidden=false;message.textContent=e.message+' دادهٔ پیشین همچنان نمایش داده می‌شود.';}}
 selects.forEach(s=>s.addEventListener('change',update));host.replaceChildren(title,form,pre,message);host.hidden=false;update();
}
async function readFile(file,design=false){
 if(!file)return;
 const serial=design?++designLoad:++surveyLoad, host=design?'design-mapping':'survey-mapping';
 const apply=r=>design?useDesign(r,file.name):useSurvey(r,file.name);
 try{
  const text=await file.text();if(serial!==(design?designLoad:surveyLoad))return;
  if(Survey.isDXF(file.name,text)){const result=checkedDXF(text);if(!result)return;apply(result);$(host).replaceChildren();$(host).hidden=true;}
  else {const d=Survey.textData(text);showMapping(host,d,apply);}
  clearTimeout(noticeTimer);note('notice','');
  if(!design) navigate('profile');
 }catch(e){
  if(serial!==(design?designLoad:surveyLoad))return;
  notify((design?'فایل طرح بارگذاری نشد: ':'فایل برداشت بارگذاری نشد: ')+e.message);
  $('notice').scrollIntoView({block:'nearest'});
 }
}

function profileStats(){
 const r=state.profile;if(!r.length)return [];
 const end=r.at(-1),first=r[0],limit=state.limit;let high=first,over=0;
 for(const q of r){if(Math.abs(q.grade)>Math.abs(high.grade))high=q;if(q.over)over++;}
 return [
  ['طول افقی رمپ',formatNumber(end.s,2),'متر',`از ایستگاه ${formatNumber(0)} تا انتهای مسیر`,'ruler'],
  ['تعداد ایستگاه‌ها',formatNumber(r.length),'ایستگاه',`با گام ${formatNumber(state.step)} متر`,'flag','blue'],
  ['شیب کلی مسیر',formatNumber((end.z-first.z)*100/end.s,2),'%',`بیشترین قدر مطلق: ${formatNumber(Math.abs(high.grade),2)}%`,'chart'],
  ['بازه‌های خارج از حد',formatNumber(over),'بازه',limit>0?`آستانهٔ شیب: ${formatNumber(limit,1)}%`:'آستانه غیرفعال است','alert','orange']
 ];
}
function summarizeWidth(){
 const w=state.width.filter(q=>F(q.w));if(!w.length)return [];
 let a=w[0],b=a,sum=0;for(const q of w){if(q.w<a.w)a=q;if(q.w>b.w)b=q;sum+=q.w;}
 return [['میانگین عرض',formatNumber(sum/w.length,2),'متر','عرض افقی بین لبه‌ها','width'],['کمترین عرض',formatNumber(a.w,2),'متر',`ایستگاه ${formatNumber(a.s,2)}`,'ruler','blue'],['بیشترین عرض',formatNumber(b.w,2),'متر',`ایستگاه ${formatNumber(b.s,2)}`,'ruler'],['مقاطع معتبر',formatNumber(w.length),'مقطع',`از ${formatNumber(state.width.length)} ایستگاه`,'flag','orange']];
}
function summarizeCompare(){
 const r=state.compare;if(!r.length)return [];
 const metric=(key,title,unit,icon,style)=>{
  let max=null;for(const q of r)if(F(q[key])&&(!max||Math.abs(q[key])>Math.abs(max[key])))max=q;
  return [title,max?formatNumber(Math.abs(max[key]),2):'—',max?unit:'',max?`در ایستگاه ${formatNumber(max.s,2)}`:'دادهٔ مقایسه در دسترس نیست',icon,style];
 };
 const mean=key=>{let sum=0,n=0;for(const q of r)if(F(q[key])){sum+=q[key];n++;}return n?sum/n:null;};
 const count=key=>{let n=0;for(const q of r)if(F(q[key]))n++;return n;};
 const ga=mean('ga'),gd=mean('gd'),wa=mean('wa'),wd=mean('wd');
 const part=(value,unit,label)=>[formatNumber(value,2),F(value)?unit:'',label];
 return [metric('dz','بیشترین اختلاف ارتفاع','متر','chart'),metric('dg','بیشترین اختلاف شیب','واحد درصد','chart','blue'),['میانگین شیب اجرا / طرح',[part(ga,'%','شیب اجرا'),part(gd,'%','شیب طرح')],'',gd===null?'شیب طرح در دسترس نیست':`میانگین در ${formatNumber(r.length)} ایستگاه`,'chart','blue'],['میانگین عرض اجرا / طرح',[part(wa,'متر','عرض اجرا'),part(wd,'متر','عرض طرح')],'',wd===null?'عرض طرح در دسترس نیست':`میانگین در ${formatNumber(count('wa'))} ایستگاه`,'width','blue']];
}
function summarize(id,items) {
 const box=$(id+'-metrics'),frag=document.createDocumentFragment();
 for(const [label,value,unit,detail,icon,tone] of items){
  const el=document.createElement('article'),top=document.createElement('div'),name=document.createElement('span'),glyph=document.createElement('span'),val=document.createElement('div'),desc=document.createElement('div');
  el.className='metric';top.className='metric-top';glyph.className='mini-icon'+(tone?' '+tone:'');val.className='metric-value';desc.className='metric-detail';
  glyph.innerHTML=`<svg class="icon" aria-hidden="true"><use href="#i-${icon}"/></svg>`;
  name.textContent=label;desc.textContent=detail;top.append(name,glyph);
  if(Array.isArray(value)){
   val.classList.add('split');
   for(const [partValue,partUnit,partLabel] of value){
    const part=document.createElement('div'),line=document.createElement('div'),number=document.createElement('bdi'),suffix=document.createElement('small'),sub=document.createElement('span');
    part.className='metric-part';line.className='metric-part-value';number.textContent=partValue;suffix.textContent=partUnit;sub.textContent=partLabel;
    line.append(number,suffix);part.append(line,sub);val.append(part);
   }
  }else{
   const number=document.createElement('bdi'),suffix=document.createElement('small');
   number.textContent=value;suffix.textContent=unit;val.append(number,suffix);
  }
  el.append(top,val,desc);frag.append(el);
 }
 box.replaceChildren(frag);
}
function updateTable(id){
 const box=$(id+'-table'),rows=state[id], headers=columns[id];
 if(!rows.length){box.innerHTML='<p class="empty">داده‌ای برای نمایش در این جدول نیست.</p>';return;}
 const headings=headers.map(h=>`<th scope="col">${h}</th>`).join('');
 const body=rows.map((r,i)=>`<tr data-i="${i}"${r.over?' class="over"':''}>`+getters[id](r).map((v,j)=>`<td>${formatNumber(v,digits[id][j])}</td>`).join('')+'</tr>').join('');
 box.innerHTML=`<div class="table-wrap" tabindex="0" role="region" aria-label="جدول ${names[id]}"><table><thead><tr>${headings}</tr></thead><tbody>${body}</tbody></table></div>`;
}
function recalculate(){
 state.tips={};
 const ai=choice('axis'),a=state.candidates[ai];if(!a)return;
 const C=Survey.line(a.points,$('reverse').checked);state.axis=C;state.limit=setting('limit',10,0);
 const a0=choice('edge-a'),a1=choice('edge-b');state.edges=selectedEdges(C,state.candidates,ai,a0,a1);
 state.profile=[];state.width=[];state.compare=[];
 const axisNotes=[state.surveyMessage,a.closed?'محور انتخابی حلقهٔ بسته است؛ نقطه شروع و جهت را بررسی کنید.':'',a.points.every(p=>p.z===a.points[0].z)?'ارتفاع تمام نقاط محور یکسان است؛ اگر فایل دوبعدی است، برای محاسبهٔ شیب از برداشت دارای ارتفاع استفاده کنید.':''];
 try{
  state.profile=Survey.profile(C,state.step);state.profile.forEach(r=>{r.over=state.limit>0&&Math.abs(r.grade)>state.limit+1e-8;});
 }catch(e){axisNotes.push(e.message);}
 note('axis-note',axisNotes.filter(Boolean).join('\n'));
 try{
  state.width=Survey.widths(C,state.edges,setting('width-step',5,.5));
  const good=state.width.filter(q=>F(q.w)).length;
  note('width-note',!good?'مقطع معتبری پیدا نشد. مسیرهایی را انتخاب کنید که دو طرف محور را در یک بازه پوشش می‌دهند.':good<state.width.length?`در ${formatNumber(state.width.length-good)} مقطع، هر دو لبه یافت نشد. خط تیره یعنی عرض ناموجود، نه صفر.`:'');
 }catch(e){note('width-note',e.message);}
 recomputeComparison();
 for(const id of ['profile','width','compare']){
  state.active[id]=-1;
  state.summaries[id]=id==='profile'?profileStats():id==='width'?summarizeWidth():summarizeCompare();
  summarize(id,state.summaries[id]);updateTable(id);
 }
 pinnedStation.profile=pinnedStation.width=-1;
 $('png').disabled=!state.profile.length;
 document.querySelectorAll('[data-excel]').forEach(b=>{if(!b.dataset.busy)b.disabled=!state[b.dataset.excel].length;});
 drawView();
}
function recomputeComparison(){
 const fileMode=$('design-mode').value==='file',C=state.axis;
 $('design-file-settings').hidden=!fileMode;$('design-parameter').hidden=fileMode;
 $('design-plan').hidden=!fileMode||!state.design.length;
 if($('design-plan').hidden){state.designHover=-1;$('design-scene-point').textContent='';}
 const fixed=setting('design-width',20,.5), warning=[];
 let design;
 if(fileMode){
  const di=choice('design-axis'),item=state.design[di];
  if(!item){note('compare-note','فایل طرح اصلی را بارگذاری کنید یا طرح پارامتری را انتخاب کنید.');return;}
  let D=Survey.line(item.points);const p=C.p[0],dist=q=>Math.hypot(q.x-p.x,q.y-p.y);
  if(dist(D.p[0])>dist(D.p.at(-1)))D=Survey.line(item.points,true);
  const edge=state.designEdgeOptions[choice('design-edges')],edges=edge?Survey.sides(D,edge):null;
  design={C:D,edges,width:edges?null:fixed};
  warning.push(state.designMessage);
  if(D.p.every(p=>Math.abs(p.z-D.p[0].z)<1e-8))warning.push(Math.abs(D.p[0].z)<1e-8?'ارتفاع نقاط محور طرح در فایل همگی صفر است؛ احتمالاً مختصات Z در فایل ثبت نشده‌اند. برای محاسبهٔ پروفیل و شیب، محوری را انتخاب کنید که ارتفاع‌های واقعی Z دارد.':'ارتفاع محور طرح در این فایل ثابت است؛ شیب طرح صفر محاسبه می‌شود. برای مقایسهٔ شیب، فایل طرح باید ارتفاع‌های Z متغیر داشته باشد.');
  if(edge&&!edges)warning.push('برای محاسبهٔ عرض طرح باید لبه‌های هر دو طرف محور انتخاب شوند؛ عرض ثابت طرح به‌عنوان جایگزین استفاده می‌شود.');
  else if(edges)warning.push('در مقاطع خارج از پوشش لبه‌های طرح، عرض طرح خالی می‌ماند.');
 }else{
  const direction=+($('design-direction').value)||Math.sign(C.p.at(-1).z-C.p[0].z)||1;
  design={start:setting('design-start',C.p[0].z),grade:setting('design-grade',8,0)*direction,width:fixed};
 }
 state.tol={z:setting('tol-z',.3,0),s:setting('tol-s',1,0),w:setting('tol-w',.5,0)};
 try{
  state.compare=Survey.compare(C,state.edges,design,setting('compare-step',5,1),state.tol);
  if(!state.compare.some(q=>F(q.wa)))warning.push('عرض اجرا در دسترس نیست. لبه‌ها را در بخش عرض رمپ تعیین کنید.');
 }catch(e){warning.push(e.message);}
 note('compare-note',warning.filter(Boolean).join('\n'));
}


function chartData(key){return key.startsWith('compare-')?state.compare:state[key];}
function paintChart(key,cv,opt={}){
 const id=key.startsWith('compare-')?'compare':key;
 Charts.plot(cv,chartData(key),chartSets[key],{active:state.active[id],unit:key==='compare-s'?'%':'m',format:formatNumber,tip:opt.light?null:state.tips[key],...opt});
}
function paintScene(key,cv,opt={}){
 if(key==='design'){paintDesignScene(cv,opt);return;}
 const row=state[key==='width'?'width':'profile'][state.active[key==='width'?'width':'profile']];
 Charts.scene(cv,state.axis,state.profile,state.width,state.edges,state.camera[key],{width:key==='width',model:key==='width'?$('width-mode').value:'ribbon',mode:key==='width'?'ribbon':$('scene-mode').value,active:state.active[key],limit:state.limit,station:row?formatNumber(row.s,1):'',...opt});
}
function designItems(){
 const ai=choice('design-axis'),options=state.designEdgeOptions,opt=options[choice('design-edges')],set=opt?new Set(opt.points):null;
 if(ai<0||!state.design[ai])return [];
 return state.design.map((q,i)=>{
  if(i===ai)return {role:'axis',index:i,label:q.label,points:q.points,closed:q.closed};
  return {role:set&&q.points.every(p=>set.has(p))?'edge':'other',index:i,label:q.label,points:q.points,closed:q.closed};
 });
}
function designHoverText(item){
 return item?`${item.role==='axis'?'محور طرح':item.role==='edge'?'لبهٔ انتخاب‌شده':'خط طرح'} · ${item.label}`:'';
}
function paintDesignScene(cv,opt={}){
 designMapItems=designItems();
 const hover=designMapItems[state.designHover]?state.designHover:-1;
 cv.classList.toggle('is-pick',hover>=0);
 $('design-scene-point').textContent=designHoverText(designMapItems[hover]);
 Charts.plan(cv,designMapItems,state.camera.design,{...opt,hover,empty:state.design.length?'محور طرح را انتخاب کنید یا فایل طرح را دوباره بارگذاری کنید.':'فایل طرح را بارگذاری کنید تا نقشهٔ سه‌بعدی خطوط آن نمایش داده شود.'});
}
function hoverDesign(i){
 const next=designMapItems[i]?i:-1;
 if((state.designHover??-1)===next)return;
 state.designHover=next;paintDesignScene($('design-scene'));
}
function chooseDesignOption(i){
 if(i<0||choice('design-edges')===i)return;
 $('design-edges').value=String(i);recalculate();
}
function designOptionFor(q){
 const options=state.designEdgeOptions,current=options[choice('design-edges')],single=options.findIndex(o=>o.points===q.points);
 if(current){
  const set=new Set(current.points),inCurrent=q.points.every(p=>set.has(p));
  if(inCurrent)return current.points===q.points?-1:single;
  if(state.design.some(d=>d.points===current.points)){
   const combined=[...current.points,...q.points],axis=state.design[choice('design-axis')];
   if(axis&&Survey.sides(Survey.line(axis.points),{points:combined})){
    const points=new Set(combined),match=options.findIndex(o=>o.points.length===combined.length&&o.points.every(p=>points.has(p)));
    if(match>=0)return match;
    const entry={label:`لبه‌های انتخابی: ${current.label} + ${q.label}`,points:combined};
    options.push(entry);$('design-edges').append(option(options.length-1,entry.label));
    return options.length-1;
   }
  }
 }
 return single;
}
function pickDesignLine(x,y){
 const item=designMapItems[Charts.pickLine($('design-scene'),x,y)];
 if(!item)return;
 if(item.role==='axis'){
  const select=$('design-axis');
  if(select.value===String(item.index))return;
  select.value=String(item.index);autoEdges(true);recalculate();
 }else{
  chooseDesignOption(designOptionFor(state.design[item.index]));
 }
}
function paintActive(id,mark=false){
 const r=state[id][state.active[id]];
 if(id==='profile'){
  const station=r?`ایستگاه ${formatNumber(r.s,1)}`:'';
  $('profile-point').textContent=r?`${station}  ·  شیب ${formatNumber(r.grade,2)}%`:'';
  $('profile-scene-point').textContent=station;
  paintChart('profile',$('profile-chart'));paintScene('profile',$('profile-scene'));
 }else if(id==='width'){
  const text=r?`ایستگاه ${formatNumber(r.s,1)}  ·  ${F(r.w)?`عرض ${formatNumber(r.w,2)} متر`:'مقطع ناموجود'}`:'';
  $('width-point').textContent=text;$('width-scene-point').textContent=text;
  paintChart('width',$('width-chart'));paintScene('width',$('width-scene'));
 }else if(id==='compare'){
  for(const key of ['compare-z','compare-s','compare-w'])paintChart(key,$(key));
  const station=r?`ایستگاه ${formatNumber(r.s,1)}`:'',value=(n,d,unit)=>F(n)?`${formatNumber(n,d)}${unit}`:'—';
  $('compare-point').textContent=r?`${station}  ·  اختلاف ارتفاع ${formatNumber(r.dz,2)} متر`:'';
  $('compare-s-point').textContent=r?`${station}  ·  شیب اجرا ${value(r.ga,2,'%')}  ·  شیب طرح ${value(r.gd,2,'%')}`:'';
  $('compare-w-point').textContent=r?`${station}  ·  عرض اجرا ${value(r.wa,2,' متر')}  ·  عرض طرح ${value(r.wd,2,' متر')}`:'';
 }
 if(mark){
  bookmarks[id]?.classList.remove('is-active');
  const tr=r?$(id+'-table').querySelector(`[data-i="${state.active[id]}"]`):null;
  tr?.classList.add('is-active');bookmarks[id]=tr;
 }
}
function drawView(){
 if(state.view==='report')return;
 paintActive(state.view,true);
 if(state.view==='compare')paintDesignScene($('design-scene'));
}
function pick(id,i){if(state.active[id]===i)return;state.active[id]=i;paintActive(id,true);}
function hookChart(key,element){
 const cv=$(element),id=key.startsWith('compare-')?'compare':key;
 const canPin=id==='profile'||id==='width', indexFor=e=>Charts.nearest(cv,e,state[id]);
 cv.addEventListener('pointermove',e=>{if(e.pointerType!=='touch')pick(id,indexFor(e));});
 cv.addEventListener('pointerup',e=>{
  if(e.button!==0)return;
  const i=indexFor(e),rect=cv.getBoundingClientRect(),row=state[id][i],point=row&&F(row.s)&&state.axis?Survey.at(state.axis,row.s):null;
  state.tips={};state.tips[key]={i,fx:rect.width?Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width)):.5,fy:rect.height?Math.max(0,Math.min(1,(e.clientY-rect.top)/rect.height)):.5,ux:point?.x,uy:point?.y};
  if(canPin)pinnedStation[id]=i;
  state.active[id]=i;paintActive(id,true);
 });
 cv.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch')pick(id,canPin?pinnedStation[id]:-1);});
 if(canPin)cv.addEventListener('keydown',e=>{
  const last=state[id].length-1;if(last<0)return;
  const i=state.active[id];let next;
  switch(e.key){
   case 'ArrowRight':next=Math.min(last,i+1);break;
   case 'ArrowLeft':next=i<0?last:Math.max(0,i-1);break;
   case 'Home':next=0;break;
   case 'End':next=last;break;
   case 'Escape':next=-1;state.tips[key]=null;break;
   default:return;
  }
  e.preventDefault();pinnedStation[id]=next;pick(id,next);
 });
}
function hookTable(id){
 const box=$(id+'-table'),read=e=>{const tr=e.target.closest('tr[data-i]');if(tr)pick(id,+tr.dataset.i);};
 box.addEventListener('pointerover',e=>{if(e.pointerType!=='touch')read(e);});box.addEventListener('click',read);
 box.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch')pick(id,-1);});
}
function showMenu(on,restoreFocus=false){
 $('sidebar').classList.toggle('open',on);$('backdrop').hidden=!on;$('menu').setAttribute('aria-expanded',String(on));
 $('menu').setAttribute('aria-label',on?'بستن منو':'باز کردن منو');
 if(on)$('sidebar').querySelector('[aria-current]').focus();else if(restoreFocus)$('menu').focus();
}
function navigate(id,updateHash=true){
 if(!Object.hasOwn(names,id))id='profile';
 const changed=id!==state.view;state.view=id;
 for(const section of Object.keys(names))$(section).hidden=section!==id;
 document.querySelectorAll('[data-view]').forEach(a=>{if(a.dataset.view===id)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
 $('view-name').textContent=names[id];
 $('survey-mapping').hidden=id!=='profile'||!$('survey-mapping').childElementCount;
 if(updateHash&&location.hash!=='#'+id) history.pushState(null,'','#'+id);
 const wasOpen=$('sidebar').classList.contains('open');showMenu(false,wasOpen);
 if(changed)window.scrollTo(0,0);
 drawView();
}
function applyTheme(theme){
 document.documentElement.dataset.theme=theme;
 const dark=theme==='dark';$('theme').querySelector('use').setAttribute('href',dark?'#i-sun':'#i-moon');
 $('theme').setAttribute('aria-label',dark?'تغییر به پوسته روشن':'تغییر به پوسته تیره');
 drawView();
}
function cellFormula(id,i,j,v){
 if(!F(v))return null;
 const n=i+2, q=n+1;
 const formula=id==='profile'?({4:`D${q}-D${n}`,5:`E${n}/(A${q}-A${n})*100`})[j]:id==='width'?(j===1?`SQRT((C${n}-F${n})^2+(D${n}-G${n})^2)`:null):({3:`B${n}-C${n}`,6:`E${n}-F${n}`,9:`H${n}-I${n}`})[j];
 return formula?{formula,result:v}:null;
}
function snapImage(title,renderer,w=820,h=250){
 const c=document.createElement('canvas');renderer(c,{light:true,active:-1,size:{w,h,d:1.5}});
 return {title,url:c.toDataURL('image/png'),w,h};
}
function exportSection(id){
 const plot=(title,key,h)=>snapImage(title,(c,o)=>paintChart(key,c,{...o,caption:title}),820,h);
 const scene=(title,key)=>snapImage(title,(c,o)=>paintScene(key,c,o),820,320);
 const r=state[id], report={
  profile:()=>[plot('پروفیل طولی (ارتفاع بر حسب متر)','profile',250),scene('نمای محور رمپ','profile')],
  width:()=>[plot('عرض رمپ (متر)','width',250),scene('نمای مقاطع عرضی','width')],
  compare:()=>[plot('ارتفاع اجرا و طرح (m) | خط پُر: اجرا، خط‌چین: طرح','compare-z',240),plot('شیب اجرا و طرح (%)','compare-s',190),plot('عرض اجرا و طرح (m)','compare-w',190)]
 };
 const title=names[id], sheet={profile:'Slope',width:'Width',compare:'Compare'}[id];
 const extra=id==='profile'?[
  ['ارتفاع ابتدا',formatNumber(r[0].z,3),'متر'],['ارتفاع انتها',formatNumber(r.at(-1).z,3),'متر']
 ]:id==='compare'?[
  ['تلورانس ارتفاع','±'+formatNumber(state.tol.z,2),'متر'],['تلورانس شیب','±'+formatNumber(state.tol.s,2),'واحد درصد'],['تلورانس عرض','±'+formatNumber(state.tol.w,2),'متر']
 ]:[];
 return {title,sheet,headers:columns[id],cells:r.map(getters[id]),flags:r.map(q=>q.over),formula:(i,j,v)=>cellFormula(id,i,j,v),summary:[...state.summaries[id],...extra],images:report[id](),note:$(id==='profile'?'axis-note':id+'-note').textContent};
}
function fileStem(){return state.sample?'sareydoon_sample':state.name.replace(/\.[^.]+$/,'').replace(/[\\/:*?"<>|]/g,'_')||'sareydoon';}
async function saveExcel(button){
 const id=button.dataset.excel;if(!state[id].length||button.dataset.busy)return;
 button.dataset.busy='1';button.disabled=true;
 try{
  const s=exportSection(id);await Outputs.excel(`${fileStem()}_${s.sheet.toLowerCase()}.xlsx`,s,s.images);
 }catch(e){notify('ساخت خروجی اکسل انجام نشد: '+e.message);}
 finally{delete button.dataset.busy;button.disabled=!state[id].length;}
}
function reportDocument(){
 const ids=[...$('report-choices').querySelectorAll('input:checked')].map(e=>e.value).filter(id=>state[id].length);
 if(!ids.length){notify('برای گزارش دست‌کم یک بخش دارای داده را انتخاب کنید.');return null;}
 const title=$('report-title').value.trim()||'گزارش تحلیل رمپ';
 const meta=[['کارفرما',$('report-client').value],['تهیه‌کننده',$('report-author').value],['فایل برداشت',state.name],['محور',state.candidates[choice('axis')]?.label],['گام شیب',formatNumber(state.step)+' متر'],['جهت',$('reverse').checked?'معکوس':'اصلی'],['تاریخ',new Date().toLocaleDateString('fa-IR-u-nu-latn')]];
 if(ids.includes('compare'))meta.push(['منبع طرح',$('design-mode').value==='file'?$('design-name').textContent:'پارامتری']);
 return Outputs.html({title,meta,sample:state.sample},ids.map(exportSection));
}
function reportFrame(html,onLoad){
 const frame=document.createElement('iframe');frame.className='report-frame';frame.title='پیش‌نمایش گزارش';frame.setAttribute('sandbox','allow-same-origin allow-modals');
 if(onLoad)frame.addEventListener('load',()=>onLoad(frame),{once:true});
 frame.srcdoc=html;$('report-preview').replaceChildren(frame);
}
function safelyReport(show){try{const html=reportDocument();if(html)show(html);}catch(e){notify('ساخت گزارش انجام نشد: '+e.message);}}

$('sample').onclick=useSample;
for(const [id,isDesign] of [['survey-file',false],['design-file',true]])$(id).onchange=e=>{const file=e.target.files[0];e.target.value='';readFile(file,isDesign);};
$('axis').onchange=()=>{autoEdges();recalculate();};
$('design-axis').onchange=()=>{autoEdges(true);recalculate();};
for(const id of ['reverse','edge-a','edge-b','design-edges','design-direction','design-mode','limit','width-step','compare-step','tol-z','tol-s','tol-w','design-grade','design-start','design-width'])$(id).addEventListener('change',recalculate);
for(const b of document.querySelectorAll('[data-step]'))b.onclick=()=>{
 state.step=+b.dataset.step;document.querySelectorAll('[data-step]').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));recalculate();
};
for(const link of document.querySelectorAll('[data-view], .brand'))link.addEventListener('click',e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();navigate(link.dataset.view||'profile');});
window.addEventListener('hashchange',()=>navigate(location.hash.slice(1),false));
$('menu').onclick=()=>showMenu(!$('sidebar').classList.contains('open'));
$('backdrop').onclick=()=>showMenu(false,true);
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('sidebar').classList.contains('open'))showMenu(false,true);});
const media=matchMedia('(prefers-color-scheme: dark)');let themeChoice;
try{themeChoice=localStorage.getItem('sareydoon-theme');}catch{}
applyTheme(themeChoice||(media.matches?'dark':'light'));
media.addEventListener('change',e=>{if(!themeChoice)applyTheme(e.matches?'dark':'light');});
$('theme').onclick=()=>{themeChoice=document.documentElement.dataset.theme==='dark'?'light':'dark';try{localStorage.setItem('sareydoon-theme',themeChoice);}catch{}applyTheme(themeChoice);};

for(const row of document.querySelectorAll('[data-scene]')){
 const id=row.dataset.scene,C=state.camera[id],cv=$(id+'-scene'),draw=()=>paintScene(id,cv),buttons=row.querySelectorAll('[data-camera]');
 Charts.bindScene(cv,C,draw,()=>buttons.forEach(b=>b.setAttribute('aria-pressed','false')));
 for(const b of buttons)b.onclick=()=>{Charts.rotate(C,b.dataset.camera);buttons.forEach(q=>q.setAttribute('aria-pressed',String(q===b)));draw();};
 row.querySelector('input[type=range]').oninput=e=>{C.ex=+e.target.value;draw();};
}
const designCanvas=$('design-scene');let designPress=null;
designCanvas.addEventListener('pointerdown',e=>{if(e.button>0)return;if(designPress){designPress.multi=true;return;}designPress={id:e.pointerId,x:e.clientX,y:e.clientY,multi:false};});
designCanvas.addEventListener('pointerup',e=>{
 if(!designPress||designPress.id!==e.pointerId)return;
 const press=designPress;
 designPress=null;
 if(press.multi||e.button>0)return;
 if(Math.hypot(e.clientX-press.x,e.clientY-press.y)<=6)pickDesignLine(e.clientX,e.clientY);
});
for(const ev of ['pointercancel','lostpointercapture'])designCanvas.addEventListener(ev,e=>{if(designPress?.id===e.pointerId)designPress=null;});
designCanvas.addEventListener('pointermove',e=>{if(e.pointerType==='touch'||designPress||e.buttons)return;hoverDesign(Charts.pickLine(designCanvas,e.clientX,e.clientY));});
designCanvas.addEventListener('pointerleave',()=>hoverDesign(-1));
$('scene-mode').onchange=()=>paintScene('profile',$('profile-scene'));
$('width-mode').onchange=()=>paintScene('width',$('width-scene'));
for(const id of ['profile','width','compare'])hookTable(id);
for(const key of ['profile','width','compare-z','compare-s','compare-w'])hookChart(key,key.startsWith('compare-')?key:key+'-chart');
let resizeFrame;
window.addEventListener('resize',()=>{cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(drawView);});
if(document.fonts)document.fonts.ready.then(drawView);
$('png').onclick=()=>{
 if(!state.profile.length)return;
 const c=document.createElement('canvas');paintChart('profile',c,{light:true,active:-1,size:{w:1100,h:430,d:1},caption:'پروفیل طولی رمپ | فاصله افقی از ابتدا (متر)'});
 c.toBlob(blob=>{if(blob)Outputs.download(fileStem()+'_profile.png',blob,'image/png');else notify('ذخیرهٔ نمودار انجام نشد.');},'image/png');
};
for(const b of document.querySelectorAll('[data-excel]'))b.onclick=()=>saveExcel(b);
$('preview-report').onclick=()=>safelyReport(html=>reportFrame(html));
$('save-report').onclick=()=>safelyReport(html=>Outputs.download(fileStem()+'_report.html',html,'text/html;charset=utf-8'));
$('print-report').onclick=()=>safelyReport(html=>reportFrame(html,frame=>{
 try{frame.contentWindow.focus();frame.contentWindow.print();}catch{notify('چاپ مستقیم ممکن نیست؛ گزارش HTML را ذخیره کنید و از مرورگر چاپ بگیرید.');}
}));

useSurvey({candidates:Survey.sample()},'برداشت نمونه',true);
navigate(location.hash.slice(1),false);

/* ---------- intro loader ---------- */
(function runIntro(){
 const loader=$('loader');if(!loader)return;
 const fill=$('loader-fill'),count=$('loader-count'),reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 document.body.classList.add('intro');
 const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
 let finished=false;
 const done=()=>{
  if(finished)return;finished=true;
  fill.style.width='100%';count.textContent='100';
  loader.classList.add('out');
  setTimeout(()=>{loader.remove();document.body.classList.remove('intro');drawView();},reduce?0:700);
 };
 // A background tab may never run animation frames, so never leave the page covered.
 const guard=setTimeout(done,2600);
 if(reduce){clearTimeout(guard);done();return;}
 const start=performance.now();
 requestAnimationFrame(function frame(now){
  const t=Math.min(1,(now-start)/1300),p=Math.round(ease(t)*100);
  fill.style.width=p+'%';count.textContent=String(p).padStart(3,'0');
  if(t<1)requestAnimationFrame(frame);else{clearTimeout(guard);setTimeout(done,160);}
 });
})();
/* ---------- scroll reveals ---------- */
(function reveal(){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const targets=[];
 const add=(node,delay)=>{if(!node)return;node.classList.add('reveal');if(delay)node.style.setProperty('--d',delay+'ms');targets.push(node);};
 const hero=$('hero-title');
 if(hero&&!hero.dataset.split){
  const parts=hero.textContent.split('—').map(s=>s.trim()).filter(Boolean);
  hero.textContent='';
  parts.forEach(part=>{const line=document.createElement('span');line.className='line';const inner=document.createElement('span');inner.textContent=part;line.append(inner);hero.append(line);});
  hero.classList.add('line-head');hero.dataset.split='1';
  hero.style.setProperty('--d','120ms');targets.push(hero);
 }else if(hero)targets.push(hero);
 const heroContent=document.querySelector('.hero-content');
 if(heroContent)[...heroContent.children].forEach((el,i)=>{if(el!==hero)add(el,120+i*90);});
 add(document.querySelector('.hero-meta'),380);
 document.querySelectorAll('.view').forEach(view=>{
  view.querySelectorAll('.panel,.metric').forEach((el,i)=>add(el,Math.min(i,6)*60));
 });
 function show(node){node.classList.add('is-in');}
 const io=new IntersectionObserver(entries=>{
  entries.forEach(entry=>{if(!entry.isIntersecting)return;show(entry.target);io.unobserve(entry.target);});
 },{rootMargin:'0px 0px -8% 0px',threshold:.05});
 const viewport=innerHeight||800;
 targets.forEach(node=>{
  const top=node.getBoundingClientRect().top;
  if(top<viewport*.92)show(node);                 // already on screen: never wait for an observer
  else io.observe(node);
 });
 // Nothing that is on screen after the intro may stay invisible.
 setTimeout(()=>targets.forEach(node=>{if(!node.classList.contains('is-in')){show(node);io.unobserve(node);}}),1200);
})();