const Outputs = (() => {
  const F=Number.isFinite;
  function download(name,data,type) {
    const blob=data instanceof Blob?data:new Blob([data],{type});
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  let library;
  function excelLibrary(){
    if(window.ExcelJS)return Promise.resolve(window.ExcelJS);
    if(!library)library=new Promise((resolve,reject)=>{
      const s=document.createElement('script');s.src='./assets/exceljs.min.js';
      s.onload=()=>window.ExcelJS?resolve(window.ExcelJS):reject(new Error('کتابخانهٔ اکسل بارگذاری نشد.'));
      s.onerror=()=>{s.remove();reject(new Error('کتابخانهٔ اکسل بارگذاری نشد.'));};document.head.append(s);
    }).catch(e=>{library=null;throw e;});
    return library;
  }
  async function excel(filename,section,images) {
    const Excel=await excelLibrary(), book=new Excel.Workbook();
    const sheet=book.addWorksheet(section.sheet,{views:[{rightToLeft:true,state:'frozen',ySplit:1}]});
    section.headers.forEach((_,i)=>{sheet.getColumn(i+1).width=i?17:15;});
    const header=sheet.addRow(section.headers);header.height=32;
    header.eachCell(c=>{c.font={bold:true,color:{argb:'FFFFFFFF'}};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF146B57'}};c.alignment={horizontal:'center',vertical:'middle',wrapText:true};});
    section.cells.forEach((values,i)=>{
      const row=sheet.addRow(values.map((v,j)=>section.formula?.(i,j,v)??(F(v)?v:null)));
      row.eachCell(c=>{c.numFmt='0.00#';c.alignment={horizontal:'center'};if(section.flags?.[i]){c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFFFEEE8'}};c.font={color:{argb:'FF9E381F'}};}});
    });
    if(images.length){
      const charts=book.addWorksheet('نمودارها',{views:[{rightToLeft:true}]});let r=0;
      for(const {title,url,w,h} of images){const id=book.addImage({base64:url,extension:'png'}),cell=charts.getCell(r+1,1);cell.value=title;cell.font={bold:true,size:13};charts.addImage(id,{tl:{col:0,row:r+1},ext:{width:750,height:750*h/w}});r+=Math.ceil(750*h/w/20)+3;}
    }
    const buffer=await book.xlsx.writeBuffer();download(filename,buffer,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function html(info,sections){
    const table=s=>'<table><thead><tr>'+s.headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+s.cells.map((row,i)=>'<tr'+(s.flags?.[i]?' class="over"':'')+'>'+row.map(n=>'<td>'+esc(F(n)?n.toFixed(3):'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
    const sectionsHtml=sections.map(s=>'<section><h2>'+esc(s.title)+'</h2>'+(s.summary?.length?'<div class="stats">'+s.summary.map(([a,b,u])=>'<div><small>'+esc(a)+'</small><strong>'+esc(b)+(u?' '+esc(u):'')+'</strong></div>').join('')+'</div>':'')+(s.note?'<p class="note">'+esc(s.note)+'</p>':'')+s.images.map(({title,url})=>'<figure><figcaption>'+esc(title)+'</figcaption><img src="'+esc(url)+'" alt="'+esc(title)+'"></figure>').join('')+'<div class="table">'+table(s)+'</div></section>').join('');
    return '<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+esc(info.title)+'</title><style>*{box-sizing:border-box}body{margin:0;color:#19313a;background:#fff;font:14px/1.65 Tahoma,Arial,sans-serif}main{max-width:1080px;margin:auto;padding:22px}header{border-bottom:3px solid #0a0a0a;padding:0 0 12px}h1{font-size:23px;margin:.2em 0}h2{font-size:17px;color:#111;margin:24px 0 8px;border-bottom:1px solid #e6e5e2;padding-bottom:4px}small{display:block;color:#8d8d8d}.meta{display:flex;flex-wrap:wrap;gap:5px 15px;margin:9px 0;color:#8d8d8d}.note{background:#f8ede3;padding:5px 8px;color:#97501f;border:1px solid #e8d5c4}.stats{display:flex;flex-wrap:wrap;gap:6px}.stats div{border:1px solid #e6e5e2;border-radius:.6rem;padding:7px 10px;background:#fbfaf9}.stats div small{font-size:10px;text-transform:uppercase;letter-spacing:.06em}.stats strong{display:block;font-size:15px}figure{margin:12px 0;break-inside:avoid}figcaption{font-weight:bold}img{display:block;max-width:100%;height:auto}.table{overflow:auto}table{border-collapse:collapse;width:100%;font-size:11px;text-align:center}th,td{border:1px solid #e6e5e2;padding:3px 5px}th{background:#f1f0ee;color:#111}td{direction:ltr}.over{background:#fbeee9;color:#a33b2a}@media print{main{padding:0}h2,figcaption{break-after:avoid}.table{overflow:visible}thead{display:table-header-group}tr{break-inside:avoid}th,td{padding:3px 2px}table{font-size:8px}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}}</style></head><body><main><header><small>معدن سریدون · گزارش نقشه‌برداری</small><h1>'+esc(info.title)+'</h1><div class="meta">'+info.meta.filter(([,v])=>v).map(([k,v])=>'<span>'+esc(k)+': <bdi>'+esc(v)+'</bdi></span>').join('')+'</div>'+(info.sample?'<p class="note">این گزارش از دادهٔ نمونهٔ آزمایشی تهیه شده و برداشت واقعی معدن نیست.</p>':'')+'</header>'+sectionsHtml+'</main></body></html>';
  }
  return {download,excel,html};
})();
