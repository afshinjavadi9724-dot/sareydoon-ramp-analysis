const Charts = (() => {
  const F=Number.isFinite;
  const colors=light=>{
    if(light) return {chart:'#b15f2c',design:'#0a0a0a',area:'rgba(177,95,44,.12)',orange:'#97501f',blue:'#3f5a74',muted:'#8d8d8d',line:'#e6e5e2',panel:'#ffffff',soft:'#f1f0ee',danger:'#a33b2a'};
    const s=getComputedStyle(document.documentElement);
    return Object.fromEntries(['chart','design','area','orange','blue','muted','line','panel','soft','danger'].map(k=>[k,s.getPropertyValue('--'+k).trim()]));
  };
  const axisNumber=new Intl.NumberFormat('en-US',{maximumFractionDigits:2,useGrouping:false});
  function surface(cv,size) {
    const w=size?.w||cv.clientWidth,h=size?.h||cv.clientHeight;
    if(!w||!h) return null;
    const d=size?.d||Math.min(2,window.devicePixelRatio||1), W=Math.round(w*d),H=Math.round(h*d);
    if(cv.width!==W) cv.width=W;if(cv.height!==H) cv.height=H;
    const g=cv.getContext('2d');g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h);
    return {g,w,h};
  }
  function ticks(min,max,want,extend=false) {
    const raw=(max-min)/want, base=10**Math.floor(Math.log10(raw)), x=raw/base, step=(x<=1.35?1:x<=2.6?2:x<=6?5:10)*base;
    if(!F(step)||step<=0) return [min,max];
    const lo=(extend?Math.floor:Math.ceil)(min/step), hi=(extend?Math.ceil:Math.floor)(max/step), a=[];
    for(let i=0;i<=hi-lo&&i<30;i++) a.push((lo+i)*step);
    return a;
  }
  function blank(g,w,h,c,message){g.fillStyle=c.muted;g.textAlign='center';g.font='13px Vazirmatn, Tahoma, sans-serif';g.direction='rtl';g.fillText(message,w/2,h/2);}
  function roundBox(g,x,y,w,h,r){
    r=Math.min(r,w/2,h/2);g.beginPath();g.moveTo(x+r,y);g.lineTo(x+w-r,y);g.quadraticCurveTo(x+w,y,x+w,y+r);g.lineTo(x+w,y+h-r);g.quadraticCurveTo(x+w,y+h,x+w-r,y+h);g.lineTo(x+r,y+h);g.quadraticCurveTo(x,y+h,x,y+h-r);g.lineTo(x,y+r);g.quadraticCurveTo(x,y,x+r,y);g.closePath();
  }
  function plot(cv,rows,series,opt={}) {
    const b=surface(cv,opt.size); if(!b)return;
    const {g,w,h}=b, c=colors(opt.light);g.fillStyle=c.panel;g.fillRect(0,0,w,h);cv.domain=null;
    let y0=Infinity,y1=-Infinity;
    for(const r of rows) for(const s of series) if(F(r[s.key])) {y0=Math.min(y0,r[s.key]);y1=Math.max(y1,r[s.key]);}
    if(!F(y0)){blank(g,w,h,c,opt.empty||'داده‌ای برای نمایش نیست');return;}
    const s0=rows[0].s,s1=rows.at(-1).s, p=(y1-y0)*.05||Math.max(.5,Math.abs(y0)*.0004);
    const yr=ticks(y0-p,y1+p,h>=175?5:4,true);y0=yr[0];y1=yr.at(-1);
    g.font='11px Vazirmatn, Tahoma, sans-serif';g.direction='ltr';
    const left=Math.max(33,...yr.map(y=>g.measureText(axisNumber.format(y)).width+11)), right=13, top=17,bottom=25, ww=w-left-right, hh=h-top-bottom;
    if(ww<=1||hh<=1)return;
    const X=s=>left+ww*(s-s0)/(s1-s0||1),Y=y=>top+hh*(y1-y)/(y1-y0||1);
    g.lineWidth=1;g.strokeStyle=c.line;g.fillStyle=c.muted;
    g.textAlign='right';for(const y of yr){const yy=Y(y);g.beginPath();g.moveTo(left,yy);g.lineTo(w-right,yy);g.stroke();g.fillText(axisNumber.format(y),left-7,yy+4);}
    g.textAlign='center';for(const s of ticks(s0,s1, Math.max(3,Math.floor(ww/67)))){const xx=X(s);g.beginPath();g.moveTo(xx,top);g.lineTo(xx,h-bottom);g.stroke();g.fillText(axisNumber.format(s),xx,h-7);}
    g.save();g.beginPath();g.rect(left-5,top-5,ww+10,hh+10);g.clip();
    for(const s of series) {
      const runs=[];let a=[];
      for(const r of rows){if(F(r[s.key]))a.push([X(r.s),Y(r[s.key])]);else if(a.length){runs.push(a);a=[];}}if(a.length)runs.push(a);
      const color=c[s.color||'chart'];
      for(const run of runs){
        if(s.area&&run.length>1){const gr=g.createLinearGradient(0,top,0,h-bottom);gr.addColorStop(0,c.area);gr.addColorStop(1,'rgba(177,95,44,.012)');g.fillStyle=gr;g.beginPath();g.moveTo(run[0][0],h-bottom);for(const [x,y] of run)g.lineTo(x,y);g.lineTo(run.at(-1)[0],h-bottom);g.closePath();g.fill();}
        g.strokeStyle=color;g.fillStyle=color;g.lineWidth=2.4;g.lineJoin='round';g.lineCap='round';g.setLineDash(s.dash?[6,5]:[]);g.beginPath();
        if(run.length===1){g.arc(run[0][0],run[0][1],3,0,Math.PI*2);g.fill();}else {g.moveTo(...run[0]);for(let i=1;i<run.length;i++)g.lineTo(...run[i]);g.stroke();}
      }
      g.setLineDash([]);
    }
    const hit=rows[opt.active];
    if(hit){const x=X(hit.s);g.beginPath();g.strokeStyle=c.muted;g.lineWidth=1;g.setLineDash([4,4]);g.moveTo(x,top);g.lineTo(x,h-bottom);g.stroke();g.setLineDash([]);
      for(const s of series){if(!F(hit[s.key]))continue;g.fillStyle=c[s.color||'chart'];g.strokeStyle=c.panel;g.lineWidth=2;g.beginPath();g.arc(x,Y(hit[s.key]),4.5,0,Math.PI*2);g.fill();g.stroke();}}
    g.restore();
    if(opt.unit){g.font='10px Vazirmatn, Tahoma, sans-serif';g.fillStyle=c.muted;g.textAlign='left';g.fillText(opt.unit,3,10);}
    if(opt.caption){g.font='11px Vazirmatn, Tahoma, sans-serif';g.textAlign='right';g.fillText(opt.caption,w-12,11);}
    const tip=opt.tip;
    if(tip){
      const row=rows[tip.i];
      if(row&&F(tip.ux)&&F(tip.uy)&&F(tip.fx)&&F(tip.fy)){
        const fmt=(n,d=2)=>opt.format?opt.format(n,d):axisNumber.format(n);
        const lines=[`x: ${fmt(tip.ux,3)} m`,`y: ${fmt(tip.uy,3)} m`];
        g.font='600 11px Vazirmatn, Tahoma, sans-serif';g.direction='ltr';g.textAlign='left';g.textBaseline='middle';
        const padX=8,padY=7,lineH=15,textW=Math.max(...lines.map(t=>g.measureText(t).width));
        const bw=Math.ceil(padX*2+textW),bh=lineH*lines.length+padY*2,sx=tip.fx*w,sy=tip.fy*h;
        let bx=sx+10,by=sy-bh-10;
        if(bx+bw>w-4)bx=sx-bw-10;
        if(by<4)by=sy+10;
        bx=Math.min(Math.max(4,bx),Math.max(4,w-bw-4));by=Math.min(Math.max(4,by),Math.max(4,h-bh-4));
        g.save();
        g.strokeStyle=c.chart;g.lineWidth=1;g.beginPath();g.moveTo(sx,sy);g.lineTo(bx+bw/2,by+bh/2);g.stroke();
        g.fillStyle=c.panel;g.strokeStyle=c.chart;g.lineWidth=1.2;roundBox(g,bx,by,bw,bh,7);g.fill();g.stroke();
        g.fillStyle=c.design;g.fillText(lines[0],bx+padX,by+padY+lineH*.5);g.fillText(lines[1],bx+padX,by+padY+lineH*1.5);
        g.beginPath();g.arc(sx,sy,4,0,Math.PI*2);g.fillStyle=c.chart;g.fill();g.strokeStyle=c.panel;g.lineWidth=2;g.stroke();
        g.restore();
      }
    }
    cv.domain={s0,s1,left,ww};
  }
  function nearest(cv,e,rows){
    if(!cv.domain||!rows.length)return -1;
    const {s0,s1,left,ww}=cv.domain,x=e.clientX-cv.getBoundingClientRect().left,s=s0+(x-left)*(s1-s0)/ww;
    let i=0,j=rows.length-1;
    while(j-i>1){const m=(i+j)>>1;if(rows[m].s<=s)i=m;else j=m;}
    return Math.abs(rows[i].s-s)<=Math.abs(rows[j].s-s)?i:j;
  }
  const camera=()=>({yaw:-.7,pitch:.85,zoom:1,ex:1});
  function rotate(S,mode){S.yaw=mode==='plan'?0:-.7;S.pitch=mode==='plan'?Math.PI/2:.85;S.zoom=1;}
  const widthStops=[[63,90,116],[92,134,120],[207,128,71]];
  function widthColor(t){
    const u=Math.max(0,Math.min(1,t))*2,i=Math.min(1,Math.floor(u)),f=u-i;
    return `rgba(${widthStops[i].map((v,j)=>Math.round(v+(widthStops[i+1][j]-v)*f)).join(',')},.82)`;
  }
  function scene(cv,C,rows,widths,edges,S,opt={}) {
    const b=surface(cv,opt.size);if(!b)return;
    const {g,w,h}=b,c=colors(opt.light);g.fillStyle=c.panel;g.fillRect(0,0,w,h);
    const hasWidth=widths.some(q=>F(q.w));
    if(!C?.p.length||(opt.width?!hasWidth:!rows.length)){blank(g,w,h,c,'داده‌ای برای نمایش نیست');return;}
    const spikes=!!opt.width&&opt.model!=='ribbon'&&opt.model!=='ribs';
    const ribs=!!opt.width&&opt.model==='ribs';
    const ribbon=hasWidth&&(opt.width?opt.model==='ribbon':opt.mode==='ribbon'),curtain=opt.mode==='curtain'&&!opt.width;
    const css=opt.light?null:getComputedStyle(document.documentElement);
    const tone=(name,fallback)=>css?.getPropertyValue('--scene-'+name).trim()||fallback;
    const left=tone('left','#20567f'),right=tone('right','#237644'),marker=tone('pick','#dc3835');
    const co=Math.cos(S.yaw),si=Math.sin(S.yaw),sp=Math.sin(S.pitch),cp=Math.cos(S.pitch);
    const origin=C.p[0];let lx=Infinity,ly=Infinity,hx=-Infinity,hy=-Infinity,base=Infinity;
    let wx0=Infinity,wx1=-Infinity,wy0=Infinity,wy1=-Infinity;
    for(const q of C.p){wx0=Math.min(wx0,q.x);wx1=Math.max(wx1,q.x);wy0=Math.min(wy0,q.y);wy1=Math.max(wy1,q.y);}
    let maxW=0,minW=Infinity;for(const q of widths)if(F(q.w)){maxW=Math.max(maxW,q.w);minW=Math.min(minW,q.w);}
    const span=Math.max(wx1-wx0,wy1-wy0)||1,hm=span*.2;
    const normW=w=>maxW-minW>1e-8?(w-minW)/(maxW-minW):.5,spikeH=w=>hm*(.28+.72*normW(w));
    const mid=q=>({x:(q.l.x+q.r.x)/2,y:(q.l.y+q.r.y)/2,z:(q.l.z+q.r.z)/2});
    const view=q=>{const x=q.x-origin.x,y=q.y-origin.y,z=(q.z-origin.z)*S.ex,u=x*co-y*si,v=x*si+y*co;return {x:u,y:-(v*sp+z*cp),d:v*cp-z*sp};};
    function include(q){const v=view(q);lx=Math.min(lx,v.x);hx=Math.max(hx,v.x);ly=Math.min(ly,v.y);hy=Math.max(hy,v.y);}
    for(const q of C.p){include(q);base=Math.min(base,q.z);}
    for(const edge of [edges?.L||[],edges?.R||[]])for(const q of edge)include(q);
    if(curtain)for(const q of rows)include({...q,z:base});
    if(spikes)for(const q of widths)if(F(q.w)&&q.l&&q.r){const b=mid(q);include({...b,z:b.z+spikeH(q.w)});}
    const scale=Math.min((w*.78)/(hx-lx||1e-9),(h*.73)/(hy-ly||1e-9))*S.zoom,mx=(lx+hx)/2,my=(ly+hy)/2;
    const P=q=>{const p=view(q);return {x:w/2+(p.x-mx)*scale,y:h/2+(p.y-my)*scale,d:p.d};};
    function path(points,color,lineWidth=1,fill=false){if(!points.length)return;g.beginPath();g.moveTo(points[0].x,points[0].y);for(let i=1;i<points.length;i++)g.lineTo(points[i].x,points[i].y);if(fill){g.closePath();g.fillStyle=color;g.fill();}else{g.strokeStyle=color;g.lineWidth=lineWidth;g.stroke();}}
    function dot(q,r){const p=P(q);g.beginPath();g.arc(p.x,p.y,r,0,Math.PI*2);g.fillStyle=marker;g.fill();g.lineWidth=1.5;g.strokeStyle=c.panel;g.stroke();}
    const planes=[],quad=(p,color)=>{const a=p.map(P);planes.push({a,color,d:a.reduce((d,q)=>d+q.d,0)/a.length});};
    // Extrudes a width station backwards along the ramp, so each section reads as a rib.
    const slab=(q,frac)=>{
      const i=widths.indexOf(q);let n=-1;
      for(let k=i-1;k>=0;k--)if(F(widths[k].w)){n=k;break;}
      if(n<0)for(let k=i+1;k<widths.length;k++)if(F(widths[k].w)){n=k;break;}
      if(n<0||!q.l||!q.r)return null;
      const a=widths[n],back=(p,r)=>({x:p.x+(r.x-p.x)*frac,y:p.y+(r.y-p.y)*frac,z:p.z+(r.z-p.z)*frac});
      return {l:back(q.l,a.l),r:back(q.r,a.r)};
    };
    if(ribs){
      let lo=Infinity,hi=-Infinity;for(const q of widths)if(F(q.w)){lo=Math.min(lo,q.w);hi=Math.max(hi,q.w);}
      for(const q of widths){
        if(!F(q.w))continue;
        const s=slab(q,.34);if(!s)continue;
        quad([q.l,q.r,s.r,s.l],widthColor(hi-lo>1e-8?(q.w-lo)/(hi-lo):.5));
      }
    }
    if(ribbon){
      let lo=Infinity,hi=-Infinity;for(const q of widths)if(F(q.w)){lo=Math.min(lo,q.w);hi=Math.max(hi,q.w);}
      for(let i=1;i<widths.length;i++){
        const a=widths[i-1],b=widths[i];if(!F(a.w)||!F(b.w))continue;
        quad([a.l,b.l,b.r,a.r],widthColor(hi-lo>1e-8?((a.w+b.w)/2-lo)/(hi-lo):.5));
      }
    }
    if(curtain)for(let i=1;i<rows.length;i++){const a=rows[i-1],b=rows[i];quad([a,b,{...b,z:base},{...a,z:base}],'rgba(177,95,44,.16)');}
    let zmin=Infinity,zmax=-Infinity;for(const q of C.p){zmin=Math.min(zmin,q.z);zmax=Math.max(zmax,q.z);}
    const lift=Math.max((zmax-zmin)*.5,4);
    const fence=(l,r,fill)=>quad([l,r,{...r,z:r.z+lift},{...l,z:l.z+lift}],fill);
    if(ribbon){
      // Cross-section cuts standing on the ramp surface, as the section set of a survey plan.
      const step=Math.max(1,Math.round(widths.length/14));
      for(let i=0;i<widths.length;i+=step){const q=widths[i];if(F(q.w))fence(q.l,q.r,opt.light?'rgba(120,150,170,.16)':'rgba(160,190,205,.13)');}
    }
    const picked=(()=>{
      const q=widths[opt.active];
      if(opt.width)return F(q?.w)?q:null;
      if(!rows[opt.active])return null;
      let best=null;for(const x of widths)if(F(x.w)&&(!best||Math.abs(x.s-rows[opt.active].s)<Math.abs(best.s-rows[opt.active].s)))best=x;
      return best;
    })();
    const pickedSlab=ribs&&picked?slab(picked,.5):null;
    if(picked){
      if(pickedSlab)quad([picked.l,picked.r,pickedSlab.r,pickedSlab.l],marker+'66');
      else if(!spikes)fence(picked.l,picked.r,marker+'55');
    }
    planes.sort((a,b)=>b.d-a.d).forEach(q=>path(q.a,q.color,1,true));
    if(picked&&pickedSlab){
      const pts=[picked.l,picked.r,pickedSlab.r,pickedSlab.l].map(P);
      path([...pts,pts[0]],marker,2.2);
      path([pts[0],pts[1]],marker,3.2);
      g.font='10px Vazirmatn, Tahoma, sans-serif';g.direction='rtl';g.textAlign='center';g.fillStyle=marker;
      g.fillText('مقطع '+(opt.station??''), (pts[0].x+pts[1].x)/2, Math.min(...pts.map(p=>p.y))-6);
    } else if(picked&&!spikes){
      const l=P(picked.l),r=P(picked.r),lt=P({...picked.l,z:picked.l.z+lift}),rt=P({...picked.r,z:picked.r.z+lift});
      path([l,lt,rt,r,{...l}],marker,2.2);
      path([lt,rt],marker,2.6);
      path([l,r],marker,3.2);
      g.font='10px Vazirmatn, Tahoma, sans-serif';g.direction='rtl';g.textAlign='center';g.fillStyle=marker;
      g.fillText('مقطع '+(opt.station??''), (lt.x+rt.x)/2, Math.min(lt.y,rt.y)-5);
    }
    g.lineJoin='round';g.lineCap='round';
    if(ribbon){
      g.globalAlpha=.57;
      for(const q of widths)if(F(q.w))path([P(q.l),P(q.r)],c.muted,1);
      g.globalAlpha=1;
    }
    if(opt.width){
      g.globalAlpha=ribs?.4:.7;path(C.p.map(P),c.muted,1);g.globalAlpha=1;
    }
    if(edges){path(edges.L.map(P),left,ribbon?2.8:ribs?2.4:1.6);path(edges.R.map(P),right,ribbon?2.8:ribs?2.4:1.6);}
    if(opt.width){
      const q=widths[opt.active];
      if(q?.l){path([P(q.l),P(q.r)],c.panel,5.5);path([P(q.l),P(q.r)],marker,3.1);dot(q.l,4.3);dot(q.r,4.3);}
    }else {
      // Include original vertices so a station interval never cuts off a tight bend in plan.
      let j=0;for(let i=1;i<rows.length;i++){
        const a=rows[i-1],b=rows[i],segment=[P(a)];
        while(j<C.p.length&&C.cum[j]<b.s){if(C.cum[j]>a.s)segment.push(P(C.p[j]));j++;}
        segment.push(P(b));
        const t=opt.limit>0?Math.min(1,Math.abs(a.grade)/opt.limit):0;
        path(segment,`hsl(${153-147*t},61%,43%)`,ribbon?1.8:3.3);
      }
      if(rows[opt.active]){
        const p=rows[opt.active];
        if(hasWidth){
          // Same station the profile is pointing at, cut across the ramp.
          let best=null;for(const q of widths)if(F(q.w)&&(!best||Math.abs(q.s-p.s)<Math.abs(best.s-p.s)))best=q;
          if(best){path([P(best.l),P(best.r)],c.panel,5.5);path([P(best.l),P(best.r)],marker,3.1);dot(best.l,4.3);dot(best.r,4.3);}
        }
        dot(p,6);
      }
    }
    if(spikes){
      // One column per station: the taller and warmer the column, the wider that section.
      const items=widths.map((q,i)=>({q,i})).filter(o=>F(o.q.w)&&o.q.l&&o.q.r).sort((a,b)=>view(mid(b.q)).d-view(mid(a.q)).d);
      for(const {q,i} of items){
        const t=Math.max(0,Math.min(1,normW(q.w))),col=widthColor(t);
        const b=mid(q),pb=P(b),pt=P({...b,z:b.z+spikeH(q.w)}),active=i===opt.active;
        g.globalAlpha=.5;path([P(q.l),P(q.r)],col,1.4);g.globalAlpha=1;
        path([pb,pt],active?marker:col,active?4:2.4);
        const r=(active?8.5:4.6)*(.55+.45*t);
        g.beginPath();g.arc(pt.x,pt.y,r,0,Math.PI*2);g.fillStyle=active?marker:col;g.fill();g.lineWidth=1.5;g.strokeStyle=c.panel;g.stroke();
        if(active){
          g.font='600 11px Vazirmatn, Tahoma, sans-serif';g.direction='rtl';g.textAlign='center';g.fillStyle=marker;
          g.fillText('عرض '+q.w.toFixed(1)+' م',pt.x,pt.y-r-7);
        }
      }
    }
    const tail={x:27,y:h-25},north={x:tail.x-si*21,y:tail.y-co*sp*21};
    path([tail,north],c.muted,1.5);g.font='11px sans-serif';g.textAlign='center';g.fillStyle=c.muted;g.fillText('N',north.x,north.y-6);
    if(!opt.width&&w>=235){g.font='11px Vazirmatn, Tahoma, sans-serif';g.textAlign='right';g.direction='rtl';g.fillText(ribbon&&!hasWidth?'برای نمایش نوار، ابتدا لبه‌ها را تعیین کنید.':opt.limit>0?'سبز: شیب کم  ·  قرمز: رسیدن به حد شیب':'محور مسیر',w-9,h-9);}
    if(spikes&&w>=235){g.font='11px Vazirmatn, Tahoma, sans-serif';g.textAlign='right';g.direction='rtl';g.fillStyle=c.muted;g.fillText('بلندی و رنگ ستون = عرض مقطع (متر)',w-9,h-9);}
  }
  function plan(cv,items,S,opt={}) {
    cv.pickLine=null;
    const b=surface(cv,opt.size);if(!b)return;
    const {g,w,h}=b,c=colors(opt.light);g.fillStyle=c.panel;g.fillRect(0,0,w,h);
    const list=(items||[]).map((it,i)=>({...it,i})).filter(it=>it.points?.length);
    if(!list.length){blank(g,w,h,c,opt.empty||'فایل طرحی برای نمایش نیست');return;}
    const css=opt.light?null:getComputedStyle(document.documentElement);
    const tone=(name,fallback)=>css?.getPropertyValue('--scene-'+name).trim()||fallback;
    const axisColor=tone('left','#20567f'),edgeColor=tone('right','#237644'),pickColor=tone('pick','#dc3835');
    const co=Math.cos(S.yaw),si=Math.sin(S.yaw),sp=Math.sin(S.pitch),cp=Math.cos(S.pitch),origin=list[0].points[0];
    const view=q=>{const x=q.x-origin.x,y=q.y-origin.y,z=(q.z-origin.z)*S.ex,u=x*co-y*si,v=x*si+y*co;return {x:u,y:-(v*sp+z*cp),d:v*cp-z*sp};};
    let lx=Infinity,hx=-Infinity,ly=Infinity,hy=-Infinity;
    for(const it of list)for(const q of it.points){const v=view(q);lx=Math.min(lx,v.x);hx=Math.max(hx,v.x);ly=Math.min(ly,v.y);hy=Math.max(hy,v.y);}
    const scale=Math.min((w*.8)/(hx-lx||1e-9),(h*.74)/(hy-ly||1e-9))*S.zoom,mx=(lx+hx)/2,my=(ly+hy)/2;
    const P=q=>{const p=view(q);return {x:w/2+(p.x-mx)*scale,y:h/2+(p.y-my)*scale,d:p.d};};
    const projected=list.map(it=>{
      const pts=it.points.map(P);
      let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
      for(const p of pts){x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);y0=Math.min(y0,p.y);y1=Math.max(y1,p.y);}
      return {i:it.i,role:it.role,closed:it.closed,pts,box:{x0,y0,x1,y1}};
    });
    const line=(it,color,width,alpha=1)=>{
      const pts=it.pts;g.globalAlpha=alpha;g.strokeStyle=color;g.fillStyle=color;g.lineJoin='round';g.lineCap='round';
      if(pts.length<2){g.beginPath();g.arc(pts[0].x,pts[0].y,Math.max(2.4,width),0,Math.PI*2);g.fill();g.globalAlpha=1;return;}
      g.lineWidth=width;g.beginPath();g.moveTo(pts[0].x,pts[0].y);
      for(let i=1;i<pts.length;i++)g.lineTo(pts[i].x,pts[i].y);
      if(it.closed)g.closePath();
      g.stroke();g.globalAlpha=1;
    };
    const groups={other:[],edge:[],axis:[]};
    for(const it of projected)(groups[it.role]||groups.other).push(it);
    for(const it of groups.other)line(it,c.muted,1.25,.7);
    for(const it of groups.edge)line(it,edgeColor,2.9);
    for(const it of groups.axis)line(it,axisColor,3.3);
    const hover=Number.isInteger(opt.hover)?projected.find(it=>it.i===opt.hover):null;
    if(hover)line(hover,pickColor,hover.role==='axis'?3.9:3.4);
    const tail={x:27,y:h-25},north={x:tail.x-si*21,y:tail.y-co*sp*21};
    g.strokeStyle=c.muted;g.lineWidth=1.5;g.beginPath();g.moveTo(tail.x,tail.y);g.lineTo(north.x,north.y);g.stroke();
    g.font='11px sans-serif';g.direction='ltr';g.textAlign='center';g.fillStyle=c.muted;g.fillText('N',north.x,north.y-6);
    cv.pickLine=(clientX,clientY)=>{
      const r=cv.getBoundingClientRect();if(!r.width||!r.height)return -1;
      const x=clientX-r.left,y=clientY-r.top,slack=Math.max(14,Math.min(w,h)*.045);
      let best=-1,bd=slack;
      for(const it of projected){
        if(x<it.box.x0-slack||x>it.box.x1+slack||y<it.box.y0-slack||y>it.box.y1+slack)continue;
        const pts=it.pts,n=pts.length;
        if(n===1){const d=Math.hypot(x-pts[0].x,y-pts[0].y);if(d<bd){bd=d;best=it.i;}continue;}
        for(let k=1;k<n+(it.closed?1:0);k++){
          const a=pts[k-1],b=pts[k%n],dx=b.x-a.x,dy=b.y-a.y,L=dx*dx+dy*dy;
          const t=L?Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/L)):0;
          const d=Math.hypot(x-(a.x+t*dx),y-(a.y+t*dy));
          if(d<bd){bd=d;best=it.i;}
        }
      }
      return best;
    };
  }
  function pickLine(cv,clientX,clientY){return cv?.pickLine?cv.pickLine(clientX,clientY):-1;}
  function bindScene(cv,S,draw,onRotate){
    const p=new Map(), gap=()=>{const [a,b]=p.values();return Math.hypot(a.x-b.x,a.y-b.y);};
    cv.addEventListener('pointerdown',e=>{if(p.size>=2||e.button>0)return;cv.setPointerCapture(e.pointerId);p.set(e.pointerId,{x:e.clientX,y:e.clientY});});
    cv.addEventListener('pointermove',e=>{const a=p.get(e.pointerId);if(!a)return;
      const d=p.size===2?gap():0,dx=e.clientX-a.x,dy=e.clientY-a.y;a.x=e.clientX;a.y=e.clientY;
      if(p.size===2){if(d>0)S.zoom=Math.max(.3,Math.min(9,S.zoom*gap()/d));}
      else if(dx||dy){S.yaw+=dx*.009;S.pitch=Math.min(Math.PI/2,Math.max(.08,S.pitch+dy*.009));onRotate();} draw();});
    for(const ev of ['pointerup','pointercancel','lostpointercapture'])cv.addEventListener(ev,e=>p.delete(e.pointerId));
    cv.addEventListener('wheel',e=>{e.preventDefault();S.zoom=Math.max(.3,Math.min(9,S.zoom*(e.deltaY<0?1.12:1/1.12)));draw();},{passive:false});
  }
  return {plot,scene,plan,pickLine,nearest,camera,rotate,bindScene};
})();
