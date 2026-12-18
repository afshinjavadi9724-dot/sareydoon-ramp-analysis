const Survey = (() => {
  const finite = Number.isFinite, eps = 1e-8, maxStations = 20000;
  const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  const numeric = v => v == null || v.trim() === '' ? NaN : Number(v.replace(/[۰-۹٠-٩]/g,c => String(c.charCodeAt(0)&15)).replace('٫','.').replaceAll('٬','').replace('−','-'));
  function line(points, reverse = false) {
    const p = [], cum = [];
    for (const q of reverse ? [...points].reverse() : points) {
      if (!finite(q?.x) || !finite(q.y) || !finite(q.z)) continue;
      const d = p.length ? dist(p.at(-1),q) : 0;
      if (p.length && d <= eps) continue;
      cum.push((cum.at(-1) || 0)+d); p.push(q);
    }
    return {p,cum,total:cum.at(-1)||0};
  }
  function at(C, s) {
    s = Math.max(0,Math.min(C.total,s));
    let lo=0, hi=C.p.length-1;
    while (hi-lo>1) { const m=(hi+lo)>>1; if(C.cum[m]<=s) lo=m; else hi=m; }
    const a=C.p[lo], b=C.p[hi], d=C.cum[hi]-C.cum[lo], f=(s-C.cum[lo])/d;
    return {s,x:a.x+f*(b.x-a.x),y:a.y+f*(b.y-a.y),z:a.z+f*(b.z-a.z),tx:(b.x-a.x)/d,ty:(b.y-a.y)/d};
  }
  function stations(lo,hi,step) {
    if (!(hi>lo) || !(step>0)) return [];
    if (!finite(hi) || (hi-lo)/step>=maxStations) throw new Error('تعداد ایستگاه‌ها زیاد است. گام اندازه‌گیری را افزایش دهید یا مسیر کوتاه‌تری انتخاب کنید.');
    const a=[lo]; for(let i=1;lo+i*step<hi-eps;i++) a.push(lo+i*step); a.push(hi); return a;
  }
  function profile(C,step) {
    const rows=stations(0,C.total,step).map(s=>at(C,s));
    for(let i=0;i<rows.length;i++) {
      const a=rows[i],b=rows[i+1];
      if(b){ a.dz=b.z-a.z; a.grade=100*a.dz/(b.s-a.s); }
      if(a.s+10<=C.total+eps) a.grade10=(at(C,a.s+10).z-a.z)*10;
    }
    return rows;
  }
  function project(C,q) {
    let best;
    for(let k=1;k<C.p.length;k++) {
      const a=C.p[k-1], b=C.p[k], d=C.cum[k]-C.cum[k-1], tx=(b.x-a.x)/d, ty=(b.y-a.y)/d, x=q.x-a.x, y=q.y-a.y;
      const u=Math.min(d,Math.max(0,x*tx+y*ty)), d2=(x-u*tx)**2+(y-u*ty)**2;
      if(!best||d2<best.d2) best={s:C.cum[k-1]+u,d2,off:tx*y-ty*x};
    }
    return best;
  }
  function sides(C, first, second) {
    if(!first || !C.total) return null;
    const annotate=pts=>pts.map(q=>{const a=project(C,q);return {...q,s:a.s,off:a.off};});
    const A=annotate(first.points), B=second?annotate(second.points):null;
    let L,R;
    if(B) {
      const left=a=>a.filter(q=>q.off>eps).length>a.length/2, right=a=>a.filter(q=>q.off < -eps).length>a.length/2;
      if(left(A)&&right(B)) {L=A;R=B;} else if(right(A)&&left(B)) {L=B;R=A;} else return null;
    } else {
      L=A.filter(q=>q.off>eps).sort((a,b)=>a.s-b.s); R=A.filter(q=>q.off < -eps).sort((a,b)=>a.s-b.s);
    }
    if(L.length<2||R.length<2) return null;
    const limits=a=>a.reduce(([lo,hi],p)=>[Math.min(lo,p.s),Math.max(hi,p.s)],[Infinity,-Infinity]);
    const l=limits(L),r=limits(R),lo=Math.max(l[0],r[0]),hi=Math.min(l[1],r[1]);
    return hi>lo?{L,R,lo,hi}:null;
  }
  function chooseEdges(C,candidates,axis) {
    let l=null,r=null,both=null;
    for (const [i,item] of candidates.entries()) {
      if(i===axis||!C.total) continue;
      const points=item.points, jump=Math.ceil(points.length/60), score=[];
      for(let j=0;j<points.length;j+=jump) score.push(project(C,points[j]));
      if(score.length<2) continue;
      const left=score.filter(q=>q.off>eps).length, right=score.filter(q=>q.off < -eps).length;
      const clue=item.label, named=/edge|berm|left|right|لبه|چپ|راست/i.test(clue);
      const stations=score.map(q=>q.s),coverage=Math.min(1,(Math.max(...stations)-Math.min(...stations))/C.total);
      const d=score.reduce((v,q)=>v+Math.sqrt(q.d2),0)/score.length/(named?4:1)*(2-coverage);
      if(left>=Math.max(2,.65*score.length)&&(!l||d<l.d)) l={i,d};
      if(right>=Math.max(2,.65*score.length)&&(!r||d<r.d)) r={i,d};
      if(left>=2&&right>=2&&Math.min(left,right)>=.22*score.length&&(!both||d<both.d)) both={i,d};
    }
    return l&&r?[l.i,r.i]:both?[both.i,-1]:[-1,-1];
  }
  function hit(edge,c,sign) {
    let best=null;
    for(let i=1;i<edge.length;i++) {
      const a=edge[i-1], b=edge[i], A=(a.x-c.x)*c.tx+(a.y-c.y)*c.ty, B=(b.x-c.x)*c.tx+(b.y-c.y)*c.ty;
      if((A>eps&&B>eps)||(A < -eps&&B < -eps)||Math.abs(A-B)<eps) continue;
      const f=Math.max(0,Math.min(1,A/(A-B))),x=a.x+f*(b.x-a.x),y=a.y+f*(b.y-a.y),off=(y-c.y)*c.tx-(x-c.x)*c.ty;
      if(sign*off>eps&&(!best||Math.abs(off)<Math.abs(best.off))) best={x,y,z:a.z+f*(b.z-a.z),off};
    }
    return best;
  }
  function section(C,E,s) {
    if(!E||s<E.lo-eps||s>E.hi+eps) return null;
    const c=at(C,s), l=hit(E.L,c,1), r=hit(E.R,c,-1);
    return l&&r?{s,l,r,w:dist(l,r)}:null;
  }
  function widths(C,E,step) { return E?stations(E.lo,E.hi,step).map(s=>section(C,E,s)||{s,w:null}):[]; }
  function compare(C,E,design,step,tol) {
    const actual=profile(C,step), F=finite;
    const rows=actual.map(a=>{
      const p=design.C?project(design.C,a):null;
      const zd=p?at(design.C,p.s).z:design.start+design.grade*a.s/100;
      const wa=section(C,E,a.s)?.w??null;
      const wd=design.edges?(section(design.C,design.edges,p.s)?.w??null):design.width;
      return {s:a.s,sd:p?.s??a.s,offset:p?Math.sqrt(p.d2)*(p.off<0?-1:1):null,za:a.z,zd,dz:a.z-zd,ga:a.grade,wa,wd,dw:F(wa)&&F(wd)?wa-wd:null};
    });
    rows.forEach((q,i)=>{
      const b=rows[i+1],d=b?Math.abs(b.sd-q.sd):0;
      if(d>eps){q.gd=(b.zd-q.zd)*100/d;q.dg=q.ga-q.gd;}
      q.over=Math.abs(q.dz)>tol.z+eps || (F(q.dg)&&Math.abs(q.dg)>tol.s+eps) || (F(q.dw)&&Math.abs(q.dw)>tol.w+eps);
    });
    return rows;
  }
  function candidate(label,points, unscaled=false) {
    const C=line(points);
    if(!finite(C.total)||C.total<=eps) return null;
    const closed=dist(C.p[0],C.p.at(-1))<C.total*.001;
    let peak=0; for(let i=1;i<C.cum.length;i++) peak=Math.max(peak,C.cum[i]-C.cum[i-1]);
    return {label,points:C.p,total:C.total,closed,unscaled,score:(closed?400:0)+(C.total<20?100:0)+peak*(C.p.length-1)/C.total+(/(?:^|[^a-z0-9])(?:cl|axis|center|centre|centerline)(?![a-z0-9])|وسط|محور/i.test(label)?-220:0)+(/edge|left|right|لبه|چپ|راست/i.test(label)?100:0)};
  }
  function best(c) {
    let chosen=-1,lowest=Infinity;
    const shortlist=c.map((q,i)=>({i,score:q.score??0})).sort((a,b)=>a.score-b.score).slice(0,16);
    for(const {i,score} of shortlist) {
      let rank=score;
      const q=c[i],points=q.points.length<=48?q.points:Array.from({length:48},(_,j)=>q.points[Math.round(j*(q.points.length-1)/47)]),C=line(points);
      if(C.total) {
        const [a,b]=chooseEdges(C,c,i);
        if(a>=0&&b>=0)rank-=360;else if(a>=0)rank-=180;
      }
      if(chosen<0||rank<lowest){chosen=i;lowest=rank;}
    }
    return chosen;
  }
  function pointGroups(items) {
    const groups=new Map();
    for(const q of items){const k=q.code?'نقاط کد '+q.code:'نقاط '+(q.layer||'برداشت'); if(!groups.has(k)) groups.set(k,[]);groups.get(k).push(q);}
    return [...groups].map(([label,g])=>{
      const n=q=>q.name?.match(/(\d+)\s*$/)?.[1];
      if(g.every(q=>n(q)!=null)) g.sort((a,b)=>Number(n(a))-Number(n(b)));
      return candidate(label,g);
    }).filter(Boolean);
  }
  function textData(text) {
    const lines=text.replace(/^\uFEFF/,'').split(/\r\n?|\n/).filter(s=>s.trim()&&!/^\s*#/.test(s));
    if(!lines.length) throw new Error('فایل متنی خالی است.');
    const sep=['\t',';',','].find(v=>lines[0].includes(v));
    function split(s) {
      if(!sep) return s.trim().split(/\s+/);
      const a=[]; let field='',quote=false;
      for(let i=0;i<s.length;i++) {const c=s[i];if(c==='"'){if(quote&&s[i+1]==='"'){field+='"';i++;}else quote=!quote;}else if(c===sep&&!quote){a.push(field.trim());field='';}else field+=c;}
      a.push(field.trim()); return a;
    }
    const rows=lines.map(split); let count=0; for(const row of rows) count=Math.max(count,row.length);
    if(count<3||count>100) throw new Error('فایل متنی باید حداقل سه ستون مختصات داشته باشد.');
    const first=rows[0], known=[/^(?:x|e|easting|شرق|شرقی)$/i,/^(?:y|n|northing|شمال|شمالی)$/i,/^(?:z|elev(?:ation)?|height|ارتفاع|تراز)$/i,/^(?:id|name|point(?:[ _]id)?|نام|شماره)$/i,/^(?:code|description|desc|کد)$/i];
    const h=known.map(re=>first.findIndex(v=>re.test(v))); const hasHeader=h.slice(0,3).every(i=>i>=0);
    if(hasHeader) return {names:first,count,rows:rows.slice(1),mapping:h,preview:lines.slice(0,3),inferred:false};
    const probe=rows.slice(0,100), cols=[];
    for(let i=0;i<count;i++) {
      const values=probe.map(r=>numeric(r[i])).filter(finite);
      if(values.length>=Math.max(1,probe.length*.6)) cols.push(i);
    }
    if(cols.length<3) throw new Error('سه ستون عددی X، Y و Z پیدا نشد.');
    const [x,y,z]=cols.length>=4&&cols[0]===0?cols.slice(1):cols;
    const extra=Array.from({length:count},(_,i)=>i).filter(i=>![x,y,z].includes(i));
    return {count,rows,mapping:[x,y,z,extra[0]??-1,extra[1]??-1],preview:lines.slice(0,3),inferred:true};
  }
  function fromText(data, map) {
    const [x,y,z,n,c]=map;
    if([x,y,z].some(i=>i<0)||new Set([x,y,z]).size<3) throw new Error('برای X، Y و Z سه ستون جدا انتخاب کنید.');
    const items=[]; let skipped=0;
    for(const r of data.rows){const p={x:numeric(r[x]),y:numeric(r[y]),z:numeric(r[z]),name:r[n],code:r[c]};if([p.x,p.y,p.z].every(finite)) items.push(p);else skipped++;}
    return {candidates:pointGroups(items),skipped};
  }
  function dxf(text) {
    text=text.trimStart();
    if(/^AutoCAD Binary DXF/i.test(text)) throw new Error('این DXF باینری است. فایل را به صورت DXF متنی (ASCII) ذخیره کنید.');
    const rows=text.split(/\r\n?|\n/), list=[]; let entity;
    for(let i=0;i+1<rows.length;i+=2){const k=Number(rows[i].trim()), v=rows[i+1].trim();if(k===0){entity={type:v.toUpperCase(),tags:[]};list.push(entity);}else if(entity) entity.tags.push([k,v]);}
    const start=list.findIndex(e=>e.type==='SECTION'&&e.tags.some(([k,v])=>k===2&&v.toUpperCase()==='ENTITIES'));
    const stop=start<0?-1:list.findIndex((e,i)=>i>start&&e.type==='ENDSEC');
    const ents=start>=0?list.slice(start+1,stop<0?undefined:stop):list.some(e=>e.type==='SECTION')?[]:list;
    const attr=(e,k)=>e.tags.find(t=>t[0]===k)?.[1];
    const val=(e,k)=>numeric(attr(e,k));
    const pt=(e,i=10,z=0)=>({x:val(e,i),y:val(e,i+10),z:finite(val(e,i+20))?val(e,i+20):z});
    const items=[], out=[], lines=new Map(), texts=new Map(); let approximated=false, skipped=0;
    const grid=(x,y)=>`${x},${y}`;
    for(const e of ents) if(e.type==='TEXT'||e.type==='MTEXT') {
      const layer=attr(e,8)||'', key=/code|کد/i.test(layer)?'code':/name|num|id|نام|شماره/i.test(layer)?'name':null, q=pt(e), s=(attr(e,1)||'').replace(/^[^:]*:\s*/,'').trim();
      if(!key||!s||![q.x,q.y].every(finite)) continue;
      const k=grid(Math.floor(q.x/2),Math.floor(q.y/2));if(!texts.has(k)) texts.set(k,[]);texts.get(k).push({...q,key,s});
    }
    function annotation(p) {
      const q={},d={code:2,name:2}, x=Math.floor(p.x/2),y=Math.floor(p.y/2);
      for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) for(const t of texts.get(grid(x+i,y+j))||[]){const z=dist(p,t);if(z<d[t.key]){d[t.key]=z;q[t.key]=t.s;}}
      return q;
    }
    for(let i=0;i<ents.length;i++) {
      const e=ents[i], layer=attr(e,8)||'0', flags=val(e,70)||0;
      if(e.type==='POINT'){const q=pt(e);if([q.x,q.y,q.z].every(finite)) items.push({...q,layer,...annotation(q)});else skipped++;}
      if(e.type==='LINE'){const a=pt(e),b=pt(e,11);if(![a.x,a.y,b.x,b.y].every(finite)||dist(a,b)<=eps){skipped++;continue;}if(!lines.has(layer)) lines.set(layer,[]);lines.get(layer).push([a,b]);}
      if(e.type!=='LWPOLYLINE'&&e.type!=='POLYLINE') continue;
      const pts=[]; const nx=val(e,210),ny=val(e,220),nz=val(e,230);
      if((finite(nx)&&nx!==0)||(finite(ny)&&ny!==0)||(finite(nz)&&nz!==1)||(e.type==='POLYLINE'&&(flags&80))){skipped++;continue;}
      if(e.type==='LWPOLYLINE') {
        const z=val(e,38)||0;
        for(const [k,v] of e.tags){if(k===10)pts.push({x:numeric(v),y:NaN,z});else if(k===20&&pts.length)pts.at(-1).y=numeric(v);else if(k===30&&pts.length)pts.at(-1).z=numeric(v);else if(k===42&&numeric(v))approximated=true;}
      }else {
        const z=val(e,30)||0, vertices=[];
        for(let j=i+1;j<ents.length&&ents[j].type==='VERTEX';j++)vertices.push(ents[j]);
        const elevations=vertices.reduce((range,v)=>{const value=val(v,30);if(finite(value)){range.min=Math.min(range.min,value);range.max=Math.max(range.max,value);range.count++;}return range;},{min:Infinity,max:-Infinity,count:0});
        const hasVertexElevations=Boolean(flags&8)||(elevations.count>1&&elevations.max-elevations.min>eps);
        for(const vertex of vertices){if(val(vertex,42)) approximated=true;const q=pt(vertex),vertexZ=val(vertex,30);if(!(hasVertexElevations&&finite(vertexZ)))q.z=z;pts.push(q);}
      }
      if(flags&1&&pts.length) pts.push(pts[0]);
      if(!pts.every(p=>finite(p.x)&&finite(p.y))){skipped++;continue;}
      out.push(candidate('پلی‌لاین '+layer,pts));
    }
    const endpoint=p=>[p.x,p.y,p.z].map(v=>v.toFixed(5)).join(',');
    for(const [layer,segments] of lines){
      const links=new Map(), used=new Set();
      segments.forEach(([a,b],i)=>[a,b].forEach((p,j)=>{const k=endpoint(p);if(!links.has(k))links.set(k,[]);links.get(k).push({i,j});}));
      function chain(i,j){const pts=[segments[i][j]];while(!used.has(i)){used.add(i);const p=segments[i][1-j];pts.push(p);const touch=links.get(endpoint(p));if(touch.length!==2)break;const next=touch.find(q=>!used.has(q.i));if(!next)break;({i,j}=next);}out.push(candidate('خطوط '+layer,pts));}
      for(const group of links.values()) if(group.length!==2) for(const {i,j} of group) if(!used.has(i))chain(i,j);
      segments.forEach((_,i)=>{if(!used.has(i))chain(i,0);});
    }
    const unitsAt=rows.findIndex((v,i)=>i%2===1&&v.trim()==='$INSUNITS');
    const unit=unitsAt>=0?numeric(rows[unitsAt+2]):null;
    const candidates=[...out.filter(Boolean),...pointGroups(items)];
    return {candidates,approximated,skipped,unit};
  }
  function isDXF(name,t) { return /\.dxf(?:\.txt)?$/i.test(name)||/^\s*(?:999[^\S\r\n]*(?:\r\n?|\n)[^\r\n]*(?:\r\n?|\n)\s*)*0[^\S\r\n]*(?:\r\n?|\n)[^\S\r\n]*SECTION\b/i.test(t)||/^\s*AutoCAD Binary DXF/i.test(t); }
  function sample() {
    const knots=[[0,1534],[30,1537.3],[60,1539.2],[95,1542.7],[135,1544.7],[175,1549.1],[210,1551.7],[255,1556.8],[300,1559.1],[328,1562.1]];
    const y=x=>17*Math.sin(x/76)+10*Math.sin(x/33);
    const center=[], left=[],right=[];
    for(let x=0;x<=328;x+=4){
      const i=knots.findIndex((p,j)=>j>0&&x<=p[0]),a=knots[i-1],b=knots[i],t=(x-a[0])/(b[0]-a[0]),z=a[1]+t*(b[1]-a[1])+.19*Math.sin(x/7);
      const xx=434700+x, yy=3316200+y(x), dy=(y(x+.05)-y(x-.05))/.1, n=Math.hypot(1,dy), w=(20+2.1*Math.sin(x/31)+.6*Math.cos(x/15))/2;
      center.push({x:xx,y:yy,z});
      const cap=x===0?-.8:x===328?.8:0;
      left.push({x:xx+(-dy*w+cap)/n,y:yy+(w+cap*dy)/n,z:z+.11});
      right.push({x:xx+(dy*w+cap)/n,y:yy+(-w+cap*dy)/n,z:z-.14});
    }
    return [candidate('محور رمپ — برداشت نمونه',center),candidate('لبهٔ چپ — برداشت نمونه',left),candidate('لبهٔ راست — برداشت نمونه',right)];
  }
  return {line, at, profile, sides, chooseEdges, section, widths, compare, best, textData, fromText, isDXF, dxf, sample};
})();
if(typeof module!=='undefined') module.exports=Survey;
