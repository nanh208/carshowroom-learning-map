(() => {
'use strict';
const g = JSON.parse(get('code-data').textContent);
const $ = id => get('cx-'+id), cls = key => key.split('.')[0], fn = key => key.split('.')[1]?.split('@')[0];
const label = ep => ep.verb+' '+ep.route, basename = p => p.split('/').pop();
const front = 'frontend/src/', axios = front+'api.js';
const screens = data.rows.filter(r=>r.owner), apiRows = data.rows.filter(r=>r.api!=null);
const names = Object.keys(data.team);
const make = (tag,txt='',css='') => node(tag,txt,css);
function button(txt,act,css) {
  const el=make('button',txt,css);
  el.type='button'; el.onclick=act; return el;
}
function options(el,rows,active=0) {
  el.replaceChildren(...rows.map((t,i)=>new Option(t,String(i))));
  el.selectedIndex=active;
}
function card(heading,content,code=false) {
  const el=make('div','','cx-box');
  el.append(make('strong',heading),make(code?'code':'div',content)); return el;
}
const disclosure = (label,...body) => {
  const el=make('details'); el.append(make('summary',label),...body); return el;
};
const text = (id,t) => $(id).textContent=t;
const defaultRoot = location.protocol==='file:' ? decodeURIComponent(new URL('../../CarShowroom-copy/',location.href).pathname).replace(/^\/([a-z]:)/i,'$1') : '';
const checkedRoot = s => /^(?:[a-z]:\/|\/[^/])/i.test(s) && !/[?#<>"]/.test(s);
let root=defaultRoot;
try { const path=localStorage.getItem('ares.localRoot'); if(checkedRoot(path)) root=path; } catch {}
window.codeRoot = () => root ? 'file://'+(root.startsWith('/')?'':'/')+encodeURI(root)+'/' : '';
$('root').value=root;
$('save').onclick=()=>{
  const path=$('root').value.trim().replace(/\\/g,'/').replace(/\/+$/,'');
  if(path && !checkedRoot(path)){ text('status','Cần đường dẫn tuyệt đối trên máy.'); return; }
  root=path||defaultRoot;
  try { localStorage.setItem('ares.localRoot',root); text('status','Đã cập nhật.'); }
  catch { text('status','Đã áp dụng cho lần mở này.'); }
  $('root').value=root;
  if(current) buildPath();
  render(); showMember(people.find(([n],i)=>get('team-people').children[i].getAttribute('aria-pressed')==='true')?.[0]||names[0],false);
};
function loc(file,at=1) {
  const el=make('div','','cx-loc'), path=file+':'+at;
  const full=make('span');
  path.split('/').forEach((part,i)=>{
    if(i) full.append('/',make('wbr'));
    full.append(part);
  });
  el.append(full,button('Sao chép',async e=>{
    const b=e.currentTarget;
    try { await navigator.clipboard.writeText(path); b.textContent='Đã chép'; }
    catch { const selection=window.getSelection(); selection.selectAllChildren(full); b.textContent='Bấm Ctrl+C'; }
    setTimeout(()=>b.textContent='Sao chép',1800);
  }));
  if(root){
    const link=make('a','Mở VS Code ↗','cx-vscode');
    link.href='vscode://file/'+encodeURI(root.replace(/^\//,'')+'/'+path); el.append(link);
  }
  return el;
}
const tableEntities = table => Object.keys(g.entities).filter(n=>g.entities[n].table===table||g.entities[n].extra.includes(table));
const entityFiles = entity => [g.classes[entity].file,...Object.keys(g.repos).filter(n=>g.repos[n].entity===entity).map(n=>g.classes[n].file)];
// Breadth-first traversal keeps the shortest real caller chain to each method.
const walks=new Map();
function walk(key) {
  if(walks.has(key)) return walks.get(key);
  const paths=new Map(),pending=[[{key}]];
  for(const path of pending){
    const last=path.at(-1).key;
    if(paths.has(last)) continue;
    paths.set(last,path);
    for(const [dest,at,obj,args] of g.methods[last]?.calls||[])
      if(!paths.has(dest)) pending.push([...path,{key:dest,at,obj,args,caller:last}]);
  }
  const sql=[],files=new Set(),terms=[];
  for(const [k] of paths){
    const c=cls(k), entity=g.repos[c]?.entity;
    files.add(g.classes[c].file);
    terms.push(k,g.methods[k]?.args||'');
    if(entity){
      const e=g.entities[entity]; files.add(g.classes[entity].file);
      sql.push(k); terms.push(entity,e.table,...e.extra);
    }
  }
  const result={paths,sql,files:[...files],terms:normalize(terms.join(' '))};
  walks.set(key,result);return result;
}
const views = screens.map(r=>{
  const ui=g.front[r.file];
  const calls=ui.http.map(a=>({...a,file:r.file}));
  for(const [file,k,via] of ui.via) calls.push({...g.front[file].http[k],file,via});
  return {kind:'screen',name:r.title+' · '+basename(r.file),row:r,calls,members:[r.owner],files:[r.file,...r.links]};
});
const apis=g.endpoints.map((ep,i)=>{
  const row=apiRows[i];
  const from=views.flatMap(v=>v.calls.filter(a=>a.api===i).map(a=>({...a,view:v.row})));
  // API sites in shared modules may have no unambiguous caller screen.
  for(const [file,u] of Object.entries(g.front)) u.http.forEach(a=>{
    if(a.api===i&&!from.some(x=>x.file===file&&x.at===a.at)) from.push({...a,file});
  });
  return {kind:'api',name:label(ep),ep,api:i,calls:from,members:row.relatedOwners,files:[row.file,...row.links]};
});
const tasks=g.jobs.map(key=>({kind:'job',name:'Lịch · '+key,key,files:walk(key).files,calls:[],members:[]}));
const tables=Object.keys(g.tables).map(table=>{
  const entities=tableEntities(table);
  const files=entities.flatMap(entityFiles);
  const members=names.filter(n=>views.some(v=>v.row.owner===n&&files.some(f=>v.files.includes(f))));
  return {kind:'sql',name:'SQL · '+table+' · '+entities.join(', '),table,files:[g.sql,...files],calls:[],members};
});
const all=[...views,...apis,...tasks,...tables];
const known=new Set(all.flatMap(l=>l.files));
window.hasCode=file=>known.has(file);
const byApi=a=>a.api!=null?g.endpoints[a.api]:null;
const priority=Object.keys(codeGuides);
for(const item of all){
  const keys=[...new Set([item.key,item.ep?.key,...item.calls.map(a=>byApi(a)?.key)].filter(Boolean))];
  item.search=normalize([item.name,item.row?.route,item.row?.description,...item.members,...item.files,
    ...item.calls.map(a=>a.func+' '+(byApi(a)?label(byApi(a)):a.path)),...keys.map(k=>walk(k).terms),
    item.table?g.tables[item.table].cols.join(' '):''].join(' '));
}
for(const n of names) $('member').add(new Option(n,n));
text('rev',g.rev+' · '+screens.length+' màn hình · '+apis.length+' API · '+tasks.length+' tác vụ · '+tables.length+' bảng');
text('scope',g.sites+' vị trí gọi Axios tạo '+Object.values(g.front).reduce((n,f)=>n+f.http.length,0)+' liên kết đến API, tính cả những URL được ghép động. Có '+Object.keys(g.repos).length+' repository và '+Object.keys(g.entities).length+' entity. Tên thuộc tính Java được đối chiếu với tên cột hiện có theo quy tắc camelCase → snake_case và hậu tố _id.');
let filtered=[],item,current,choices=[],branches=[],steps=[],active=0,timer,angle=.105,pitch=.53;
const picks=[
  ['Đặt hàng','Checkout','POST /api/orders'],['Sản phẩm','ProductDetail','GET /api/products/{id}'],
  ['Đăng nhập','Login','POST /api/auth/login'],['Đấu giá','AuctionDetail','POST /api/auctions/{id}/bids'],
  ['Báo ARES','AdminJournal','POST /api/admin/journal'],['POS','AdminPos','POST /api/admin/pos/orders'],
  ['IPN VNPay','','GET /api/payment/vnpay/ipn'],['Chấm công','AdminAttendance','POST /api/admin/hr/me/check-in'],
  ['Bot','AdminBots','POST /api/admin/bots/outbox/{id}/retry']
];
function clearFilters(){ for(const id of ['member','kind','find']) $(id).value=''; }
for(const [title,view,route] of picks){
  const entry=views.find(x=>x.row.file.endsWith('/'+view+'.vue'))||apis.find(x=>x.name===route);
  $('quick').append(button(title,()=>{clearFilters(); filter(entry,route);}));
}
$('empty').querySelector('button').onclick=()=>{clearFilters(); filter();};
function words(){return normalize($('find').value).trim().split(/\s+/).filter(Boolean);}
function filter(preferred,route,branch){
  stop();
  const member=$('member').value,kind=$('kind').value,query=words();
  filtered=all.filter(x=>(!member||x.members.includes(member))&&(!kind||x.kind===kind)&&query.every(q=>x.search.includes(q)));
  if(query.length) {
    const score=x=>{
      const exact=query.filter(w=>normalize(x.name+' '+(x.ep?.key||'')).includes(w)).length;
      const guided=x.calls.some(a=>byApi(a)&&query.some(w=>normalize(codeGuides[label(byApi(a))]?.[0]||'').includes(w)));
      return exact*10+(guided?2:0);
    };
    filtered.sort((a,b)=>score(b)-score(a));
  }
  if(!preferred&&member&&!query.length&&(!kind||kind==='screen')){
    const home={'Mạnh':'Checkout','Ngọc Anh':'ProductDetail','Nam':'AuctionDetail','Minh':'Login','Thịnh':'AdminJournal'}[member];
    preferred=filtered.find(x=>x.row?.file.endsWith('/'+home+'.vue'));
  }
  const index=Math.max(0,filtered.indexOf(preferred));
  options($('lesson'),filtered.map(x=>x.name),index);
  text('count','Điểm vào · '+filtered.length);
  $('main').hidden=!filtered.length; $('empty').hidden=!!filtered.length;
  if(filtered.length) choose(filtered[index],route,branch);
  else current=null;
}
function choose(entry,route,branch){
  item=entry;
  choices=item.calls.length ? item.calls.slice() : [{}];
  const terms=words();
  const score=a=>{
    const ep=byApi(a);
    if(!ep) return 0;
    let value=(priority.includes(label(ep))?20-priority.indexOf(label(ep)):0)-(a.via&&a.file.endsWith('.vue')?30:0);
    if(route===label(ep)) value+=1000;
    const index=normalize([label(ep),walk(ep.key).terms,a.func,a.file].join(' '));
    return value+terms.filter(w=>index.includes(w)).length*50;
  };
  choices.sort((a,b)=>score(b)-score(a));
  $('http-label').hidden=!item.calls.length;
  $('branch-label').hidden=!item.calls.length&&item.kind==='screen';
  options($('http'),choices.map(a=>{
    if(!a.file) return 'Điểm vào máy chủ';
    const ep=byApi(a);
    const name=item.kind==='api'?(a.via&&a.view?basename(a.view.file)+' → ':'')+basename(a.file):ep?label(ep):a.verb+' '+a.path;
    return name+' · '+(a.via&&item.kind!=='api'?'qua '+basename(a.file)+' · ':'')+(a.func||'dòng')+' '+a.at;
  }));
  selectCall(0,branch);
}
function selectCall(i,branch){
  const hit=choices[i],ep=item.ep||byApi(hit),key=item.key||ep?.key;
  const guide=ep?codeGuides[label(ep)]:null;
  const view=item.row||hit.view;
  current={hit,ep,key,guide,view,graph:key?walk(key):null};
  text('over',view?view.owner+' / '+view.route:({api:'Điểm vào HTTP',sql:'Cấu trúc SQL Server',job:'Tác vụ chạy theo lịch'}[item.kind]||'Vue'));
  text('title',guide?.[1]|| (ep?label(ep):item.name));
  [...$('quick').children].forEach((b,n)=>b.setAttribute('aria-pressed',String(!!ep&&picks[n][2]===label(ep))));
  branches=[];
  const graph=current.graph;
  if(graph){
    const query=words();
    const score=k=>{
      const model=g.repos[cls(k)]?.entity, t=g.entities[model]?.table;
      const idx=normalize([k,model,t].join(' '));
      return (k===branch?2000:0)+query.filter(q=>idx.includes(q)).length*100+(k===guide?.[0]?50:0)
        +(/^(save|delete|remove|update)/.test(fn(k))?2:0);
    };
    const targets=[...graph.sql,...[...graph.paths.keys()].filter(k=>!g.repos[cls(k)]&&k!==key)];
    if(!targets.length) targets.push(key);
    branches=targets.sort((a,b)=>score(b)-score(a));
    if(!branch&&!guide&&!query.length&&ep?.verb==='GET'&&graph.sql.length) {
      const first=graph.sql[0];branches.splice(branches.indexOf(first),1);branches.unshift(first);
    }
  }
  $('branch-label').hidden=!branches.length;
  $('http-label').style.gridColumn=branches.length?'':'1/-1';
  $('branch-label').style.gridColumn=item.calls.length?'':'1/-1';
  options($('branch'),branches.map(k=>{
    const model=g.repos[cls(k)]?.entity;
    return model?k+' → '+model+' → '+g.entities[model].table:k+'()';
  }));
  buildPath();
}
function goBranch(k){
  $('branch').selectedIndex=branches.indexOf(k);buildPath();
  selectStep(Math.max(0,steps.findIndex(s=>s.key===k)));
  get('cx-main').scrollIntoView({block:'start'});
}
$('lesson').onchange=()=>choose(filtered[$('lesson').selectedIndex]);
$('http').onchange=()=>selectCall($('http').selectedIndex);
$('branch').onchange=()=>buildPath();
for(const id of ['member','kind','find']) $(id).oninput=()=>filter();
window.quizSource=loc;
window.traceQuestion=(api,branch)=>{
  clearFilters();
  filter(apis[api],null,branch);
  const st=steps.findIndex(s=>s.key===branch);
  if(st>=0) selectStep(st);
  get('hoc-code').scrollIntoView();
};
window.learnCode=({row,member,files,flow})=>{
  clearFilters();
  let preferred,branch;
  if(member) $('member').value=member;
  if(row){
    preferred=row.owner?views.find(v=>v.row===row):row.api!=null?apis[row.api]:null;
    if(!preferred){
      const candidates=all.filter(x=>x.files.includes(row.file));
      preferred=candidates.find(x=>x.kind==='sql')||candidates.find(x=>x.kind==='api')||candidates[0];
      $('find').value=basename(row.file);
      if(preferred?.ep) branch=[...walk(preferred.ep.key).paths.keys()].find(k=>g.classes[cls(k)].file===row.file);
    }
  }
  if(files){
    const patterns=[
      [/tác vụ nền/i,()=>tasks.find(t=>t.key==='AuctionService.finalizeEnded')],
      [/tiền về/i,()=>apis.find(a=>a.name==='GET /api/payment/vnpay/ipn')],
      [/đơn hàng|mua hàng|kiến trúc/i,()=>views.find(v=>v.row.file.endsWith('/Checkout.vue'))],
      [/báo ares/i,()=>views.find(v=>v.row.file.endsWith('/AdminJournal.vue'))],
      [/tài khoản/i,()=>views.find(v=>v.row.file.endsWith('/Login.vue'))],
      [/đấu giá/i,()=>views.find(v=>v.row.file.endsWith('/AuctionDetail.vue'))],
      [/quầy|vận hành cửa/i,()=>views.find(v=>v.row.file.endsWith('/AdminPos.vue'))],
      [/phiếu hỗ trợ/i,()=>views.find(v=>v.row.file.endsWith('/Support.vue'))],
      [/danh mục/i,()=>views.find(v=>v.row.file.endsWith('/AdminProducts.vue'))],
      [/ưu đãi/i,()=>apis.find(a=>a.name==='POST /api/promotions/check')]
    ];
    preferred=patterns.find(([pattern])=>pattern.test(flow))?.[1]()||files.map(f=>views.find(v=>v.row.file===f)).find(Boolean)||apis.find(a=>files.includes(a.files[0]))||tasks[0];
  }
  filter(preferred,undefined,branch);
  get('hoc-code').scrollIntoView();
};

function operation(name){
  if(/^(save|insert|persist)/.test(name)) return 'Lưu';
  if(/^(remove|delete)/.test(name)) return 'Xóa';
  if(/^(update|mark|increment)/.test(name)) return 'Cập nhật';
  if(/^(find|exists|get|count|read|sum|search)/.test(name)) return 'Đọc';
  return 'Truy cập';
}
function action(key){
  const name=cls(key),file=g.classes[name].file;
  if(g.repos[name]) return 'Repository';
  if(g.jobs.includes(key)) return 'Lịch chạy';
  if(file.includes('/service/')) return 'Service';
  if(name.endsWith('Controller')) return 'Controller';
  return 'Hàm hỗ trợ';
}
function callText(edge){
  return (edge.obj?edge.obj+'.':'')+fn(edge.key)+'('+(edge.args||'')+')';
}
function buildPath(){
  stop();
  const {hit,ep,key,view,guide,graph}=current;
  const selected=branches[$('branch').selectedIndex]||key;
  const path=graph?.paths.get(selected)||[];
  const model=g.repos[cls(selected||'')]?.entity||tableEntities(item.table)[0];
  const table=item.table||g.entities[model]?.table;
  steps=[];
  const add=(kind,title,file,at,desc,more={})=>steps.push({kind,title,file,at,desc,...more});
  if(view){
    const file=view.file,src=g.front[file];
    const entry=hit.via||hit.event?.[1]||hit.start||src.events[0]?.[2]||1;
    const how=hit.via?(hit.file.endsWith('.vue')?'Nhúng component ':'Gọi hàm qua ')+basename(hit.file)+' ở dòng '+hit.via:
      hit.func?(hit.event?'@'+hit.event[0]+' → ':'')+hit.func+'() · dòng '+hit.start:view.description;
    add('Giao diện',basename(file),file,entry,how,{
      input:view.route+' · '+view.access,
      output:hit.file?(hit.via?'Chuyển sang '+basename(hit.file):'Gọi Axios tại dòng '+hit.at):'Chưa xác định lời gọi HTTP trực tiếp từ màn hình này.',
      refs:[['Khai báo route',front+'router.js',g.router[file.slice(front.length)]]]
    });
    if(!hit.file){
      for(const dep of src.imports.filter(x=>/\/stores\/|\/composables\//.test(x)).slice(0,3))
        add('Import',basename(dep),dep,1,'Màn hình nhập mô-đun này. Các khối import là các phụ thuộc song song, không biểu thị thứ tự gọi.');
    }
  }
  if(hit.file){
    const dyn=hit.dynamic?' URL được ghép lúc chạy, đây là một đích có thể chọn.':'';
    add('Axios',ep?label(ep):hit.verb+' '+hit.path,hit.file,hit.at,
      (hit.via?(hit.file.endsWith('.vue')?'Lời gọi thuộc component con. ':'Qua store hoặc hàm dùng chung. '):'')+'Axios thêm tiền tố /api và gắn Bearer khi có token.'+dyn,
      {input:[hit.func?hit.func+'() · dòng '+hit.start:'',hit.data?'Đối số Axios · '+hit.data:'',guide?.[3]?'Ví dụ · '+guide[3]:''].filter(Boolean).join('\n')||'Xem đối số ở vị trí gọi.',
       output:ep?ep.key+'()':'Chưa tìm được handler phù hợp.',refs:[['baseURL',axios,g.axios.baseURL],['Gắn token',axios,g.axios['headers.Authorization']]]});
  }else if(ep){
    add('HTTP',label(ep),g.classes[cls(key)].file,g.methods[key].at,'Bắt đầu tại máy chủ. Không gán một nút trên Vue khi chưa tìm thấy điểm gọi cụ thể.',{input:guide?.[3]||g.methods[key].args,output:key+'()'});
  }
  for(const [i,edge] of path.entries()){
    const k=edge.key,c=cls(k),m=g.methods[k],info=g.classes[c],repo=g.repos[c];
    const next=path[i+1];
    const origin=edge.caller?'Từ '+edge.caller+'() dòng '+edge.at+' → '+callText(edge):'';
    if(repo){
      const own=repo.methods[fn(k)];
      add('Repository',k+'()',info.file,own||info.line,
        operation(fn(k))+' dữ liệu của '+repo.entity+'. '+(own?'Hàm được khai báo trong interface này.':'Mở khai báo interface để kiểm tra phương thức kế thừa từ Spring Data.'),
        {key:k,input:origin,output:repo.entity+' ↔ dbo.'+g.entities[repo.entity].table});
    }else{
      const kind=action(k);
      let desc=i===0&&ep?'Spring chuyển '+label(ep)+' đến hàm này.':origin||'Điểm vào @Scheduled của Spring.';
      if(m.tx) desc+=(desc.endsWith('.')?' ':'. ')+'Có @Transactional.';
      const refs=[];
      for(const name of Object.keys(g.records)){
        if((cls(name)===c&&new RegExp('\\b'+fn(name)+'\\b').test(m.args))||m.args.includes(name)){
          refs.push([name+'('+g.records[name][0]+')',g.classes[cls(name)].file,g.records[name][1]]);
          for(const nested of Object.keys(g.records)){
            if(nested!==name&&cls(nested)===cls(name)&&g.records[name][0].includes(fn(nested)))
              refs.push([nested+'('+g.records[nested][0]+')',g.classes[cls(nested)].file,g.records[nested][1]]);
          }
        }
      }
      add(kind,k+'()',info.file,m.at,desc,{key:k,input:m.args||'Không có tham số',
        output:(next?'Dòng '+next.at+' → '+callText(next)+'\n':'')+'Kiểu trả về · '+m.ret,refs});
    }
  }
  if(model){
    const e=g.entities[model];
    add('Entity',model,g.classes[model].file,g.classes[model].line,
      'JPA ánh xạ '+model+' vào dbo.'+e.table+'.'+(e.children.length?' Quan hệ tập hợp với '+e.children.join(', ')+'.':''),
      {input:e.fields.filter(([field])=>e.columns[field]).slice(0,5).map(([field,type])=>type+' '+field+' → '+e.columns[field].split(' ')[0]).join('\n'),
       output:[e.table,...e.extra].join(' · '),refs:e.children.filter(c=>g.classes[c]).map(c=>[c,g.classes[c].file,g.classes[c].line])});
  }
  if(table){
    const t=g.tables[table];
    add('SQL Server','dbo.'+table,g.sql,t.line,'Khai báo cấu trúc bảng trong lược đồ MSSQL. SQL thực thi cụ thể phụ thuộc JPA và trạng thái giao dịch.',
      {input:'Khóa chính · '+(t.pk.join(' + ')||'không khai báo trong lược đồ'),
       output:t.cols.length+' cột · '+t.fk.length+' khóa ngoại trực tiếp\n'+t.fk.map(([a,b,c])=>a+' → '+b+'.'+c).join('\n')});
  }
  if(ep){
    const m=g.methods[key];
    add('Phản hồi',m.ret,hit.file||g.classes[cls(key)].file,hit.at||m.at,
      guide?.[4]||(hit.file?'Đọc kết quả trong khối xử lý tại vị trí gọi. Xem nhánh catch khi máy chủ trả lỗi.':'Kiểu trả về khai báo trên phương thức HTTP.'),
      {input:ep.key+'() → '+m.ret,output:hit.file?basename(hit.file)+' · dòng '+hit.at:'Bên gọi HTTP',
       refs:hit.file?[['Bộ xử lý phản hồi Axios',axios,g.axios['interceptors.response']]]:[]});
  }
  const notes=$('notes'); notes.replaceChildren();
  if(guide) notes.append(card('Luồng nghiệp vụ',guide[2]),card('Tự kiểm tra',guide[5]));
  else if(view) notes.append(card('Màn hình',view.description),card('Tự kiểm tra',hit.file?'Đặt điểm dừng ở lời gọi Axios và controller. Đối chiếu dữ liệu trong Network với tham số Java.':'Tìm sự kiện trên Vue và xem thay đổi trạng thái cục bộ trước khi chuyển trang.'));
  else if(item.table) notes.append(card('Đọc từ dữ liệu', 'Tìm '+item.table+' trong ô tìm kiếm và chọn nguồn API để tra các lời gọi liên quan.'),card('Tự kiểm tra','Xem khóa chính, khóa ngoại, bảng con và tên thuộc tính trong entity.'));
  const chain=$('chain'); chain.replaceChildren();
  steps.forEach((s,i)=>{
    const row=make('div','','cx-line'),d=make('div');
    d.append(make('b',s.title),make('small',s.desc));
    row.append(button((i+1)+' · '+s.kind,()=>{selectStep(i);$('main').scrollIntoView({block:'start'});}),d,loc(s.file,s.at));chain.append(row);
  });
  const examples=ep?g.points[label(ep)]||[]:[];
  $('points').hidden=!examples.length;
  $('points').open=false;
  text('points-label','Đọc code theo dòng · '+examples.length+' đoạn mã và giải thích');
  $('samples').replaceChildren(...examples.map(([file,at,why,snippet],i)=>{
    const row=make('div','','cx-line'),explain=make('div');
    explain.append(make('b',(i+1)+'. '+why),make('code',snippet));
    row.append(explain,loc(file,at));return row;
  }));
  $('infra').hidden=!ep;
  $('middleware').replaceChildren(...g.infra.map(([file,at,desc])=>{
    const row=make('div','','cx-line');row.append(make('span',desc),loc(file,at));return row;
  }));
  showTree(graph,view);
  showDb(graph,model,table);
  selectStep(0);
}
function showTree(graph,view){
  const panel=$('tree'); panel.replaceChildren();
  const units=[...graph?.paths.keys()||[]].filter(k=>g.methods[k]?.calls.length);
  text('tree-label',graph?'Cây lời gọi · '+units.length+' hàm có nhánh con':'Sự kiện và tệp nhập trực tiếp');
  panel.parentElement.hidden=!graph&&!view;
  panel.parentElement.ontoggle=()=>{
    if(panel.parentElement.open&&!panel.childElementCount)renderTree();
  };
  if(panel.parentElement.open)renderTree();
  function renderTree(){
    for(const [i,k] of units.entries()){
      const m=g.methods[k],detail=disclosure(k+'() · '+m.calls.length+' lời gọi');
      detail.open=i===0;
      for(const [dest,at,obj,args] of m.calls){
        const row=make('div','','cx-line'),desc=make('div');
        const link=button(dest+'() ↗',()=>goBranch(dest),'cx-leaf');
        if(!branches.includes(dest)) link.disabled=true;
        desc.append(link,make('small','Dòng '+at+' · '+callText({key:dest,obj,args})));
        row.append(desc,loc(g.classes[cls(k)].file,at));detail.append(row);
      }
      panel.append(detail);
    }
    if(graph&&!units.length) panel.append(make('p','Chưa phát hiện lời gọi nội bộ khác trong hàm này.'));
    if(view){
      const f=g.front[view.file],detail=disclosure('Sự kiện và import · '+basename(view.file));
      detail.open=!graph;
      for(const [event,name,at] of f.events){
        const line=make('div','','cx-line');line.append(make('span','@'+event+' → '+name),loc(view.file,at));detail.append(line);
      }
      for(const file of f.imports) detail.append(loc(file));
      panel.append(detail);
    }
  }
}
function showDb(graph,model,table){
  const panel=$('db');panel.replaceChildren();
  const entities=new Set([model,...(graph?.sql||[]).map(k=>g.repos[cls(k)].entity)].filter(Boolean));
  for(const c of [...entities]) for(const child of g.entities[c]?.children||[]) if(g.entities[child]) entities.add(child);
  const related=new Set([table,...[...entities].flatMap(c=>[g.entities[c].table,...g.entities[c].extra])].filter(Boolean));
  panel.parentElement.hidden=!related.size;
  text('db-label','Ánh xạ dữ liệu · '+entities.size+' entity · '+related.size+' bảng liên quan');
  panel.parentElement.ontoggle=()=>{
    if(panel.parentElement.open&&!panel.childElementCount)renderTables();
  };
  if(panel.parentElement.open)renderTables();
  function renderTables(){
    for(const name of related){
      const t=g.tables[name],c=tableEntities(name)[0],e=g.entities[c];
      const detail=disclosure('dbo.'+name+' · '+t.cols.length+' cột'+(c?' ↔ '+c:''));
      detail.open=table===name;
      if(e){
        detail.append(loc(g.classes[c].file,g.classes[c].line));
        const fields=disclosure('Thuộc tính Java · '+e.fields.length);
        for(const [field,type,at] of e.fields){
          const row=make('div','','cx-line');
          row.append(make('code',type+' '+field+(e.columns[field]?'\n→ '+e.columns[field]:'')),loc(g.classes[c].file,at));
          fields.append(row);
        }
        detail.append(fields);
        const repos=Object.keys(g.repos).filter(n=>g.repos[n].entity===c);
        repos.forEach(n=>detail.append(loc(g.classes[n].file,g.classes[n].line)));
      }
      detail.append(loc(g.sql,t.line),card('Cột SQL · PK '+(t.pk.join(' + ')||'chưa khai báo'),t.cols.join('\n'),true));
      const links=[];
      for(const [from,src] of Object.entries(g.tables)) for(const [col,to,target,at] of src.fk){
        if(name===from||name===to) links.push(from+'.'+col+' → '+to+'.'+target+' · dòng '+at);
      }
      if(links.length) detail.append(card('Khóa ngoại trong DDL',links.join('\n'),true));
      const apiLinks=disclosure('Tra ngược các API tham chiếu qua repository');
      for(const a of apis){
        const k=walk(a.ep.key).sql.find(k=>g.repos[cls(k)].entity===c);
        if(k) apiLinks.append(button(a.name,()=>{clearFilters();filter(a,null,k);$('main').scrollIntoView();},'code-jump'));
      }
      if(apiLinks.children.length>1)detail.append(apiLinks);
      panel.append(detail);
    }
  }
}
function selectStep(i,auto=false){
  if(!auto) stop();
  active=Math.min(steps.length-1,Math.max(i,0));
  const s=steps[active],pane=$('inspect'),next=steps[active+1];
  pane.replaceChildren(make('div','Bước '+(active+1)+' / '+steps.length+'   ·   '+s.kind,'cx-kicker'),make('h3',s.title),loc(s.file,s.at),make('p',s.desc));
  if(s.input) pane.append(card(s.kind==='Entity'?'Thuộc tính → cột tương ứng':s.kind==='SQL Server'?'Định danh':'Nhận vào',s.input,true));
  if(s.output) pane.append(card(s.kind==='Entity'?'Các bảng':s.kind==='SQL Server'?'Quan hệ':'Gọi tiếp hoặc trả về',s.output,true));
  if(s.refs?.length){
    const refs=disclosure('Mở thêm khai báo và tệp liên quan · '+s.refs.length);
    for(const [name,file,at] of s.refs) refs.append(make('p',name),loc(file,at));
    pane.append(refs);
  }
  if((s.kind==='Entity'||s.kind==='SQL Server')&&!$('db').parentElement.hidden){
    pane.append(button('Mở thuộc tính, cột và khóa ngoại ↗',()=>{
      $('db').parentElement.open=true;
      $('db').parentElement.ontoggle();
      const first=$('db').firstElementChild;
      if(first){first.open=true; const fields=first.querySelector('details');if(fields&&s.kind==='Entity')fields.open=true;}
      $('db').parentElement.scrollIntoView();
    },'cx-next'));
  }
  if(next)pane.append(button('Tiếp → '+next.title,()=>selectStep(active+1),'cx-next'));
  pane.scrollTop=0;
  $('prev').disabled=!active;$('next').disabled=!next;
  text('step',(active+1)+' / '+steps.length);
  [...$('chain').children].forEach((row,n)=>row.firstChild.setAttribute('aria-pressed',String(active===n)));
  draw();
}
function stop(){clearInterval(timer);timer=null;text('play','▶ Tự chạy');}
$('next').onclick=()=>selectStep(active+1);
$('prev').onclick=()=>selectStep(active-1);
$('play').onclick=()=>{
  if(timer){stop();return;}
  if(active===steps.length-1) selectStep(0);
  text('play','Ⅱ Tạm dừng');
  timer=setInterval(()=>{selectStep(active+1,true);if(active===steps.length-1)stop();},3800);
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});

// Orthographic camera over a 3D scene. Project each face of the modules, not a flat screenshot.
const svgNS='http://www.w3.org/2000/svg';
function svg(parent,tag,attrs={},content){
  const el=document.createElementNS(svgNS,tag);
  for(const [k,v] of Object.entries(attrs)) el.setAttribute(k,v);
  if(content!=null)el.textContent=content;
  parent.append(el);return el;
}
const tones={
  'Giao diện':'#4bdfba','Import':'#70d9b8','Axios':'#65ccef','HTTP':'#65ccef','Controller':'#8daafc',
  'Service':'#c198ff','Hàm hỗ trợ':'#b697ef','Repository':'#fba969','Entity':'#fdcc78',
  'SQL Server':'#ff828d','Phản hồi':'#80e899','Lịch chạy':'#85d6ee'
};
function shade(hex,f){
  return '#'+hex.slice(1).match(/../g).map(h=>Math.min(255,Math.round(parseInt(h,16)*f)).toString(16).padStart(2,'0')).join('');
}
const short=(t,n=19)=>t.length<=n?t:t.slice(0,n-1)+'…';
function caption(s){
  if(s.kind==='Axios'||s.kind==='HTTP')return short(s.title.replace(' /api/',' /'));
  if(s.kind==='Phản hồi')return 'Kết quả';
  if(s.kind==='SQL Server')return short(s.title.slice(4));
  return short(s.key?cls(s.key):s.title);
}
function draw(){
  if(!current||!steps.length) return;
  const surface=$('scene'),mobile=$('stage').clientWidth<520,n=steps.length;
  const cols=Math.min(n,mobile?2:n<4?n:n<7?3:n<=8?4:5);
  const rows=Math.ceil(n/cols),space=174,depth=316;
  const ca=Math.cos(angle),sa=Math.sin(angle),cp=Math.cos(pitch),sp=Math.sin(pitch);
  const project=([x,y,z=0])=>[x*ca-y*sa,(x*sa+y*ca)*sp-z*cp];
  const points=steps.map((_,i)=>{
    const r=Math.floor(i/cols),pos=i%cols;
    return [((r%2?cols-1-pos:pos)-(cols-1)/2)*space,(r-(rows-1)/2)*depth];
  });
  const coords=points.map(project),xs=coords.map(p=>p[0]),ys=coords.map(p=>p[1]);
  const width=Math.max(mobile?330:465,Math.max(...xs)-Math.min(...xs)+178);
  const height=Math.max(...ys)-Math.min(...ys)+180;
  surface.setAttribute('viewBox',[-width/2,Math.min(...ys)-98,width,height].join(' '));
  surface.style.aspectRatio=width+'/'+height;
  surface.replaceChildren();
  const defs=svg(surface,'defs');
  const halo=svg(defs,'radialGradient',{id:'cx-halo'});
  svg(halo,'stop',{offset:'0%','stop-color':'#a4ffda','stop-opacity':.45});
  svg(halo,'stop',{offset:'100%','stop-color':'#88ffbf','stop-opacity':0});
  const world=svg(surface,'g',{'pointer-events':'none'});
  for(let z=-1100;z<=1100;z+=42){
    for(const path of [[[z,-1200],[z,1200]],[[-1200,z],[1200,z]]]){
      svg(world,'polyline',{points:path.map(project).join(' '),fill:'none',stroke:'#84dace','stroke-opacity':.075,'stroke-width':.8});
    }
  }
  const line=(g,a,b,stroke,w=2)=>svg(g,'line',{x1:a[0],y1:a[1],x2:b[0],y2:b[1],stroke,'stroke-width':w,'stroke-linecap':'round'});
  for(let i=1;i<n;i++){
    const [ax,ay]=coords[i-1],[bx,by]=coords[i];
    const dx=bx-ax,dy=by-ay,vertical=Math.floor(i/cols)!==Math.floor((i-1)/cols);
    const a=[ax,ay-12],b=[bx,by-12];
    const shift=cols===1?78:ax>0?81:-81;
    const d=vertical?'M'+a+' l'+shift+' 0 l'+dx+' '+dy+' L'+b:'M'+a+' L'+b;
    const color=i<=active?'#b6ffae':'#73b6bc';
    svg(world,'path',{d,fill:'none',stroke:'#071f26','stroke-width':7,'stroke-linejoin':'round'});
    svg(world,'path',{d,fill:'none',stroke:color,'stroke-width':2,'stroke-dasharray':i<=active?'none':'5 4'});
    const x=(ax+bx)/2+(vertical?shift:0)+(vertical?dx*.125:0),y=(ay+by)/2-12+(vertical?dy*.125:0);
    svg(world,'path',{d:'M-5 -5 L2 0 L-5 5',transform:'translate('+x+' '+y+') rotate('+Math.atan2(dy,dx)*180/Math.PI+')',stroke:color,fill:'none','stroke-width':2.5});
    if(i===active+1&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      const bead=svg(world,'circle',{r:4,fill:'#d5ffb8'});
      svg(bead,'animateMotion',{path:d,dur:'2.4s',repeatCount:'indefinite'});
    }
  }
  points.forEach(([x,y],i)=>{
    const s=steps[i],on=i===active,c=tones[s.kind]||'#9cebd1',[u,v]=coords[i];
    const group=svg(surface,'g',{role:'button',tabindex:'0','aria-pressed':on,'data-step':i,'aria-label':(i+1)+' '+s.kind+' '+s.title});
    svg(group,'title',{},s.title+' · '+s.file+':'+s.at);
    svg(group,'rect',{x:u-76,y:v-89,width:152,height:156,fill:'transparent'});
    if(on)svg(group,'ellipse',{cx:u,cy:v-14,rx:92,ry:73,fill:'url(#cx-halo)'});
    const point=(a,b,h)=>project([x+a,y+b,h]);
    const lift=on?8:0;
    function prism(w,d,z,h,color,round=false,off=0){
      const floor=round?Array.from({length:28},(_,p)=>[w*Math.cos(p*Math.PI/14),d*Math.sin(p*Math.PI/14)]):
        [[-w,-d+5],[-w+5,-d],[w-5,-d],[w,-d+5],[w,d-5],[w-5,d],[-w+5,d],[-w,d-5]];
      const layer=up=>floor.map(([a,b])=>point(a+off,b,up));
      const bottom=layer(z),top=layer(z+h);
      for(let k=0;k<top.length;k++){
        const j=(k+1)%top.length;
        if(top[k][0]<=top[j][0])continue;
        const value=shade(color,round?.48+.35*(1-(floor[k][0]/w+1)/2):.52+k*.03);
        svg(group,'polygon',{points:[bottom[k],bottom[j],top[j],top[k]].join(' '),fill:value,stroke:value,'stroke-width':.8});
      }
      svg(group,'polygon',{points:top.join(' '),fill:color,stroke:shade(color,1.22),'stroke-width':.85});
    }
    svg(group,'ellipse',{cx:u,cy:v+9,rx:53,ry:21,fill:'#03191d',opacity:.56});
    prism(47,34,0,6,on?'#b8ffba':'#3b717a');
    prism(43,31,6,5,'#1d4e57');
    if(s.kind==='SQL Server'){
      for(let k=0;k<3;k++)prism(30,26,13+k*12+lift,10,c,true);
    }else if(s.kind==='Entity'||s.kind==='Repository'){
      for(let k=0;k<3;k++)prism(28,20,14+k*9+lift,6,k===2?c:shade(c,.85),false,k*3-4);
      for(const yy of [-8,0,8])line(group,point(-14,yy,39+lift),point(17,yy,39+lift),'#895324',1.7);
    }else if(s.kind==='Giao diện'||s.kind==='Phản hồi'||s.kind==='Import'){
      prism(33,10,12+lift,40,c);
      const face=[[-29,11,17],[29,11,17],[29,11,47],[-29,11,47]].map(([a,b,h])=>point(a,b,h+lift));
      svg(group,'polygon',{points:face.join(' '),fill:'#10333c'});
      const [tx,ty]=point(0,11,26+lift);
      svg(group,'text',{x:tx,y:ty,'text-anchor':'middle',fill:c,'font-weight':700,'font-size':17},s.kind==='Phản hồi'?'✓':'< / >');
    }else{
      prism(31,25,13+lift,27,c);
      prism(21,16,41+lift,4,shade(c,.45));
      for(let a=-15;a<=15;a+=10)line(group,point(a,26,23+lift),point(a,26,30+lift),'#10343d',3);
      for(const a of [-10,0,10])line(group,point(a,-8,46+lift),point(a,8,46+lift),c,3);
    }
    const badge=svg(group,'g',{transform:'translate('+u+' '+(v+47)+')'});
    svg(badge,'rect',{class:'cx-edge',x:-76,y:-23,width:152,height:47,rx:9,fill:on?'#e2ffe7':'#103039',stroke:on?'#baffb7':'#477079','stroke-width':on?2:1});
    svg(badge,'text',{x:0,y:-4,'text-anchor':'middle','font-weight':700,'font-size':13,fill:on?'#0c5242':c},String(i+1).padStart(2,'0')+' · '+s.kind);
    svg(badge,'text',{x:0,y:13,'text-anchor':'middle','font-weight':500,'font-size':12.7,fill:on?'#163533':'#edf7f9'},caption(s));
    group.onkeydown=e=>{
      if(e.key==='Enter'||e.key===' '){e.preventDefault();selectStep(i);surface.querySelector('[data-step="'+i+'"]').focus();}
    };
  });
}
function rotate(n){angle=Math.min(.34,Math.max(-.34,angle+n));draw();}
$('reset').onclick=()=>{angle=.105;pitch=.53;draw();};
$('left').onclick=()=>rotate(-.09);$('right').onclick=()=>rotate(.09);
let drag;
$('scene').onpointerdown=e=>{
  if(e.button!==0)return;
  drag={x:e.clientX,y:e.clientY,a:angle,p:pitch,step:e.target.closest('[data-step]')?.dataset.step,move:false};
  $('scene').setPointerCapture(e.pointerId);
};
$('scene').onpointermove=e=>{
  if(!drag)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(Math.abs(dx)+Math.abs(dy)<6&&!drag.move)return;
  drag.move=true;angle=Math.min(.34,Math.max(-.34,drag.a+dx*.003));
  pitch=Math.min(.69,Math.max(.47,drag.p+dy*.003));draw();
};
$('scene').onpointercancel=()=>drag=null;
$('scene').onpointerup=()=>{
  if(drag&&!drag.move&&drag.step!=null)selectStep(Number(drag.step));
  drag=null;
};
new ResizeObserver(()=>draw()).observe($('stage'));
filter(views.find(v=>v.row.file.endsWith('/Checkout.vue')),'POST /api/orders');
render();
})();
