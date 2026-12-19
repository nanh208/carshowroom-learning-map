(() => {
'use strict';
const q=id=>get('q-'+id);
const graph=JSON.parse(get('code-data').textContent);
const bank=graph.exam, names=Object.keys(bank);
const storageKey='ares.quiz.v1';
const labels={new:'Chưa học',review:'Cần ôn',known:'Đã nhớ'};
const drafts=new Map();
let member, rows, results, current, opened=false;
let memory={};
function warn(){
  q('help').textContent='Trình duyệt không lưu được tiến độ. Đánh dấu và câu trả lời tạm sẽ mất khi đóng trang.';
}
try {
  const saved=JSON.parse(localStorage.getItem(storageKey)||'{}');
  if(saved&&typeof saved==='object'&&!Array.isArray(saved)) memory=saved;
} catch {warn();}
function save(){
  try {localStorage.setItem(storageKey,JSON.stringify(memory));} catch {warn();}
}
function btn(text,fn){
  const b=node('button',text); b.type='button'; b.onclick=fn; return b;
}
function progress(n){
  const scores=Object.values(memory[n]?.marks||{});
  return ['known','review'].map(status=>scores.filter(s=>s===status).length);
}
function state(row){ return memory[member].marks[row.i]||'new'; }
function totals(){
  [...q('people').children].forEach((el,i)=>{
    el.setAttribute('aria-pressed',String(member===names[i]));
    el.lastElementChild.textContent=progress(names[i])[0]+' / 100 đã nhớ';
  });
  const [known,review]=progress(member);
  q('person').textContent=member;
  q('progress').value=known;
  q('percent').textContent=known+'% đã nhớ';
  q('totals').textContent=known+' đã nhớ · '+review+' cần ôn · '+(100-known-review)+' chưa học';
}
function learn(n){
  if(!names.includes(n))return;
  member=n;
  memory[n]??={marks:{},last:1}; memory[n].marks??={};
  memory.active=n;
  rows=bank[n].flatMap((unit,k)=>unit.items.map((r,j)=>{
    const i=10*k+j+1, ep=graph.endpoints[r.api];
    const search=normalize([String(i).padStart(3,'0'),unit.title,r.kind,r.q,r.a,r.sample,ep.verb,ep.route,ep.key,r.branch,...r.refs.map(ref=>ref[0])].join(' '));
    return {...r,i,topic:k,title:unit.title,search};
  }));
  q('topic').replaceChildren(new Option('Tất cả 10 chủ đề',''),...bank[n].map((u,i)=>new Option((i+1)+'. '+u.title,String(i))));
  clear(); apply(memory[n].last);
}
function clear(){
  q('find').value=''; q('topic').value=''; q('state').value='';
}
function apply(wanted,keep=false){
  const raw=normalize(q('find').value.trim()),words=raw.split(/\s+/).filter(Boolean);
  const topic=q('topic').value,status=q('state').value;
  results=rows.filter(r=>(!topic||String(r.topic)===topic)&&(!status||state(r)===status)&&
    (/^\d{1,3}$/.test(raw)?Number(raw)===r.i:words.every(w=>r.search.includes(w))));
  const next=results.find(r=>r.i===wanted)||results.find(r=>r.i>wanted)||results[0];
  choose(next,keep&&next?.i===wanted);
}
function nav(){
  totals();
  q('count').textContent=results.length+' câu phù hợp';
  q('random').disabled=results.length<2;
  q('grid').replaceChildren(...results.map(r=>{
    const b=btn(String(r.i),()=>{choose(r);focusReader();});
    b.className=state(r);
    b.title=r.q;
    b.setAttribute('aria-label','Câu '+r.i+' · '+labels[state(r)]);
    if(r===current)b.setAttribute('aria-current','true');
    return b;
  }));
  q('list').hidden=!results.length;
  if(q('list').open)list();
}
function list(){
  const panel=q('questions');
  panel.replaceChildren();
  let topic;
  for(const r of results){
    if(topic!==r.topic){panel.append(node('strong',r.title));topic=r.topic;}
    const b=btn(r.i+'. '+r.q,()=>{choose(r);focusReader();});
    b.setAttribute('aria-pressed',String(r===current));
    panel.append(b);
  }
}
function focusReader(){
  if(q('reader').getBoundingClientRect().top<0||q('prompt').getBoundingClientRect().bottom>innerHeight)
    q('reader').scrollIntoView({block:'start'});
}
function choose(r,keep=false){
  current=r; q('live').textContent='';
  q('body').hidden=!r; q('empty').hidden=!!r;
  nav();
  if(!r)return;
  memory[member].last=r.i; save();
  const index=results.indexOf(r);
  q('number').textContent=member+' · Câu '+r.i+'/100';
  q('category').textContent=r.kind;
  q('mark').textContent=labels[state(r)];q('mark').className=state(r);
  q('title').textContent='Chủ đề '+(r.topic+1)+' · '+r.title;
  q('prompt').textContent=r.q;
  q('answer').value=drafts.get(member+r.i)||'';
  q('position').textContent=(index+1)+' / '+results.length;
  q('prev').disabled=index===0;
  q('next').disabled=index===results.length-1;
  reveal(keep&&opened);
}
function reveal(show){
  opened=show;
  q('solution').hidden=!show;
  q('reveal').setAttribute('aria-expanded',String(show));
  q('reveal').textContent=show?'Ẩn đáp án':'Xem đáp án';
  q('explanation').textContent=show?current.a:'';
  q('snippet').hidden=!current.sample;
  q('snippet').textContent=show?current.sample:'';
  q('refs').replaceChildren();
  if(show){
    q('refs').append(...current.refs.map(([file,n])=>window.quizSource(file,n)));
    q('clear').hidden=state(current)==='new';
    q('review').setAttribute('aria-pressed',String(state(current)==='review'));
    q('known').setAttribute('aria-pressed',String(state(current)==='known'));
  }
}
function mark(status){
  const n=current.i;
  if(status==='new')delete memory[member].marks[n];
  else memory[member].marks[n]=status;
  save();
  apply(n,true);
  q('live').textContent=member+' · Câu '+n+' · '+labels[status];
  if(current&&current.i!==n)focusReader();
}
function move(step){
  const r=results[results.indexOf(current)+step];
  if(r){ choose(r); focusReader(); }
}
function full(){const old=current?.i||memory[member].last;clear();apply(old);}
q('people').append(...names.map(n=>{
  const b=btn(n,()=>learn(n));b.append(node('small'));return b;
}));
q('answer').oninput=()=>drafts.set(member+current.i,q('answer').value);
q('reveal').onclick=()=>reveal(!opened);
q('review').onclick=()=>mark('review');
q('known').onclick=()=>mark('known');
q('clear').onclick=()=>mark('new');
q('prev').onclick=()=>move(-1);
q('next').onclick=()=>move(1);
q('all').onclick=q('reset').onclick=full;
q('list').ontoggle=()=>{if(q('list').open)list();};
q('random').onclick=()=>{
  const pool=results.filter(r=>r!==current);
  if(pool.length)choose(pool[Math.floor(Math.random()*pool.length)]);
};
for(const id of ['find','topic','state']) q(id).oninput=()=>apply(0);
q('trace').onclick=()=>{
  const ret=get('quiz-return');
  ret.hidden=false;
  ret.replaceChildren(btn('← Quay lại câu '+current.i+' của '+member,()=>{
    ret.hidden=true;get('on-tap').scrollIntoView();
  }));
  window.traceQuestion(current.api,current.branch);
};
window.studyQuestions=n=>{learn(n);get('on-tap').scrollIntoView();};
learn(names.includes(memory.active)?memory.active:names[0]);
})();
