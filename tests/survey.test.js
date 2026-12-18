const assert = require('node:assert/strict');
const test = require('node:test');
const Survey = require('../survey.js');

const pts = (...rows) => rows.map(([x,y,z]) => ({x,y,z}));
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-8, `${a} is not near ${b}`);

test('stationing includes both endpoints and interpolates the full 10 m grade', () => {
  const C = Survey.line(pts([0,0,10],[5,0,11],[5,7,11.7]));
  const p = Survey.profile(C,5);
  assert.deepEqual(p.map(q=>q.s),[0,5,10,12]);
  near(p[0].grade,20);
  near(p[0].grade10,15);
  near(p[2].grade,10);
  assert.equal(p[3].grade,undefined);
  near(Survey.profile(Survey.line(C.p,true),5)[0].grade,-10);
});

test('width is the horizontal normal distance, and reversal swaps left and right', () => {
  const p=pts([0,0,0],[20,0,2]);
  const a={points:pts([0,4,0],[20,4,3])},b={points:pts([20,-7,3],[0,-7,0])};
  for(const rev of [false,true]){
    const C=Survey.line(p,rev), E=Survey.sides(C,a,b), rows=Survey.widths(C,E,6);
    assert.deepEqual(rows.map(q=>q.s),[0,6,12,18,20]);
    for(const q of rows){near(q.w,11);assert.equal(q.l.y,rev?-7:4);}
  }
});

test('comparison keeps missing width blank and evaluates height and grade tolerances', () => {
  const C=Survey.line(pts([0,0,0],[20,0,2]));
  const r=Survey.compare(C,null,{start:0,grade:8,width:20},5,{z:.25,s:3,w:.5});
  near(r[0].dg,2);assert.equal(r[0].over,false);
  near(r.at(-1).dz,.4);assert.equal(r.at(-1).over,true);
  assert.equal(r[0].wa,null);assert.equal(r[0].dw,null);
});

test('text input recognizes reordered columns and preserves missing coordinates', () => {
  const data=Survey.textData('Code;Northing;Point_ID;Elevation;Easting\nCL;۲۰۰;P2;۱۰٫۵;۱۰۵\nCL;۲۰۰;P1;۱۰;۱۰۰\nCL;۲۰۱;P3;;۱۱۰');
  const r=Survey.fromText(data,data.mapping);
  assert.equal(r.skipped,1);
  assert.deepEqual(r.candidates[0].points.map(q=>[q.x,q.y,q.z]),[[100,200,10],[105,200,10.5]]);
});

test('DXF imports 3D vertices and joins only connected LINE entities', () => {
  const d=['0','SECTION','2','ENTITIES','0','POLYLINE','8','CL_MAIN','70','8','0','VERTEX','10','0','20','0','30','10','0','VERTEX','10','10','20','0','30','12','0','SEQEND','0','LINE','8','edge','10','4','20','4','11','0','21','4','0','LINE','8','edge','10','4','20','4','11','8','21','4','0','LINE','8','edge','10','20','20','4','11','25','21','4','0','ENDSEC','0','EOF'].join('\n');
  const {candidates}=Survey.dxf(d), main=candidates[Survey.best(candidates)];
  near(Survey.profile(Survey.line(main.points),5)[0].grade,20);
  assert.deepEqual(candidates.filter(c=>c.label.endsWith('edge')).map(c=>c.total).sort((a,b)=>a-b),[5,8]);
});

test('demo includes a complete width survey', () => {
  const list=Survey.sample(), i=Survey.best(list), C=Survey.line(list[i].points), [a,b]=Survey.chooseEdges(C,list,i);
  const widths=Survey.widths(C,Survey.sides(C,list[a],list[b]),5);
  assert.ok(widths.length>50 && widths.every(q=>q.w>16&&q.w<24));
});


test('DXF detection accepts uppercase extensions, a .txt copy and recognizable DXF contents', () => {
  const d='\uFEFF\r\n999\r\nCreated by CAD\r\n  0\r\nSECTION\r\n  2\r\nENTITIES\r\n0\r\nLINE\r\n10\r\n0\r\n20\r\n0\r\n11\r\n20\r\n21\r\n0\r\n0\r\nENDSEC\r\n0\r\nEOF';
  assert.equal(Survey.isDXF('axis.DXF',''),true);
  assert.equal(Survey.isDXF('axis.dxf.txt',''),true);
  assert.equal(Survey.isDXF('axis.txt',d),true);
  near(Survey.dxf(d).candidates[0].total,20);
  assert.equal(Survey.isDXF('points.csv','X,Y,Z\n0,5,10'),false);
});

test('DXF preserves explicit meter units and reports absent units as unknown', () => {
  const entities=['0','SECTION','2','ENTITIES','0','LINE','10','0','20','0','11','10','21','0','0','ENDSEC','0','EOF'];
  const withMeters=['0','SECTION','2','HEADER','9','$INSUNITS','70','6','0','ENDSEC',...entities].join('\n');
  assert.equal(Survey.dxf(withMeters).unit,6);
  assert.equal(Survey.dxf(entities.join('\n')).unit,null);
});

test('axis auto-selection favors a line flanked by opposing edges', () => {
  const candidates=[
    {label:'route A',score:0,points:pts([0,5,0],[10,5,1],[20,5,2])},
    {label:'route B',score:0,points:pts([0,0,10],[10,0,11],[20,0,12])},
    {label:'route C',score:0,points:pts([0,-5,0],[10,-5,1],[20,-5,2])}
  ];
  const axis=Survey.best(candidates);
  assert.equal(axis,1);
  assert.deepEqual(Survey.chooseEdges(Survey.line(candidates[axis].points),candidates,axis),[0,2]);
});

test('file comparison calculates nonzero design grades in execution direction', () => {
  const actual=Survey.line(pts([0,0,100],[10,0,102],[20,0,104]));
  const design=Survey.line(pts([20,0,101],[10,0,100],[0,0,99]));
  const rows=Survey.compare(actual,null,{C:design},10,{z:.1,s:1,w:.5});
  near(rows[0].ga,20);
  near(rows[0].gd,10);
  near(rows[0].dg,10);
});

test('DXF preserves per-vertex elevations for design polylines', () => {
  const d=['0','SECTION','2','ENTITIES',
    '0','POLYLINE','8','DESIGN_AXIS_3D','70','0','30','900',
    '0','VERTEX','10','0','20','0','30','1500',
    '0','VERTEX','10','10','20','0','30','1501',
    '0','VERTEX','10','20','20','0','30','1502',
    '0','SEQEND',
    '0','POLYLINE','8','FLAT_OFFSET','70','0','30','1800',
    '0','VERTEX','10','0','20','20',
    '0','VERTEX','10','10','20','20',
    '0','SEQEND',
    '0','LWPOLYLINE','8','LW_PROFILE','70','0','38','500',
    '10','0','20','10','30','600','10','10','20','10','30','602',
    '0','ENDSEC','0','EOF'].join('\n');
  const {candidates}=Survey.dxf(d);
  const axis=candidates.find(c=>c.label==='پلی‌لاین DESIGN_AXIS_3D');
  const flat=candidates.find(c=>c.label==='پلی‌لاین FLAT_OFFSET');
  const profile=candidates.find(c=>c.label==='پلی‌لاین LW_PROFILE');
  assert.deepEqual(axis.points.map(p=>p.z),[1500,1501,1502]);
  assert.deepEqual(flat.points.map(p=>p.z),[1800,1800]);
  assert.deepEqual(profile.points.map(p=>p.z),[600,602]);
  const actual=Survey.line(pts([0,0,1400],[10,0,1401],[20,0,1402]));
  const rows=Survey.compare(actual,null,{C:Survey.line(axis.points)},10,{z:.1,s:1,w:.5});
  near(rows[0].zd,1500);
  near(rows[0].gd,10);
});



test('combined design edge candidates split into left and right boundaries', () => {
  const C=Survey.line(pts([0,0,0],[20,0,2]));
  const left=pts([0,5,0],[20,5,2]),right=pts([20,-5,2],[0,-5,0]);
  const edges=Survey.sides(C,{points:[...left,...right]});
  const rows=Survey.widths(C,edges,10);
  assert.deepEqual(rows.map(q=>q.s),[0,10,20]);
  for(const q of rows)near(q.w,10);
});
