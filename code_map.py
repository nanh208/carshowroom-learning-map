"""Offline source index. Reads declaration sites, never application settings or database rows."""
import ast
import json
import re
import subprocess
from collections import Counter, defaultdict
from pathlib import Path

from code_checkpoints import checkpoints

JAVA = "backend/src/main/java/com/ares/shop/"
FRONT = "frontend/src/"
SQL = "database/05_schema_mssql.sql"


def read(path):
    return path.read_text(encoding="utf-8-sig")


def line(text, i):
    return text.count("\n", 0, i) + 1


def compact(raw):
    return re.sub(r"\s+", " ", raw).strip()


def mask(text):
    return re.sub(r'//[^\n]*|/\*.*?\*/|""".*?"""|"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'',
                  lambda m: re.sub(r"[^\n]", " ", m[0]), text, flags=re.S)


def close(text, start, opening="(", closing=")"):
    depth = 0
    for i in range(start, len(text)):
        if text[i] == opening:
            depth += 1
        elif text[i] == closing:
            depth -= 1
            if not depth:
                return i
    return len(text)


def clean_params(source):
    return compact(re.sub(r"@\w+(?:\([^()]*\))?\s*", "", source))


def scan_schema(root):
    sql = read(root / SQL)
    tables = {}
    for m in re.finditer(r'CREATE TABLE dbo\.\[(\w+)\] \((.*?)\n\);', sql, re.S):
        tables[m[1]] = dict(line=line(sql, m.start()), cols=[
            compact(s).rstrip(",") for s in m[2].splitlines() if s.strip()], fk=[], pk=[])
    for m in re.finditer(r'ALTER TABLE dbo\.\[(\w+)\].*?FOREIGN KEY \(\[(\w+)\]\) REFERENCES dbo\.\[(\w+)\] \(\[(\w+)\]\)', sql):
        tables[m[1]]['fk'].append([m[2], m[3], m[4], line(sql, m.start())])
    for m in re.finditer(r'ALTER TABLE dbo\.\[(\w+)\].*?PRIMARY KEY[^(]*\(([^)]+)\)', sql):
        tables[m[1]]['pk'] = re.findall(r'\[(\w+)\]', m[2])
    return tables


# A reference consists of both the caller's line and the declaration's line.
METHOD = re.compile(r'(?m)(?:(?:\b(?:public|protected|private|static|final|synchronized|default)\s+)+|^[ \t]+)'
                    r'((?:\w+\.)*\w+(?:\s*<[\w<>,. ?\[\]]+>)?(?:\[\])?)\s+(\w+)\s*\(')
MAPPING = re.compile(r'@(Get|Post|Put|Patch|Delete|Request)Mapping\b(?:\s*\(([^)]*)\))?')
CALL = re.compile(r'(?<![\w.])(?:(\w+)\s*(?:\.\s*|::))?(\w+)\s*(\(|(?<=\w)(?=[,)]))')
TYPES = r'(?:(?:private|final|public|protected|static|volatile|transient)\s+)+(?:\w+\.)*(\w+)\s+(\w+)\s*(?=[;=,])'


def scan_java(root, tables):
    files = {p.stem: p for p in (root / JAVA).rglob("*.java")}
    sources = {name: read(p) for name, p in files.items()}
    classes, repos, entities, records, methods, bodies, endpoints, scheduled = {}, {}, {}, {}, {}, {}, [], []
    for name, text in sources.items():
        file = files[name].relative_to(root).as_posix()
        plain = mask(text)
        cls = re.search(r'\b(?:class|interface|enum|record)\s+' + name + r'\b', plain)
        if not cls:
            continue
        classes[name] = dict(file=file, line=line(text, cls.start()))
        repo = re.search(r'extends\s+JpaRepository<\s*(\w+)', plain)
        if repo:
            repos[name] = dict(entity=repo[1], methods={m[1]: line(text, m.start()) for m in
                                re.finditer(r'(?<![@\w])(\w+)\s*\([^;{}]*\)\s*;', plain) if not m[1].startswith("Query")})
            continue
        if re.search(r'@Entity\b', plain):
            explicit = re.search(r'@Table\s*\(\s*name\s*=\s*"(\w+)"', text)
            table = explicit[1] if explicit else re.sub(r"(?<!^)(?=[A-Z])", "_", name).lower()
            fields = [[m[2], compact(m[1]), line(text, m.start())] for m in re.finditer(
                r'\b(?:public|private|protected)\s+([\w.]+(?:<[\w., <>?]+>)?)\s+(\w+)\s*(?=[;=])', plain)]
            children = re.findall(r'@(?:OneToMany|ManyToMany)\b[^;]*?(?:List|Set|Collection)<(\w+)>', plain)
            extra = re.findall(r'@CollectionTable\s*\(\s*name\s*=\s*"(\w+)"', text)
            for field in re.findall(r'@ElementCollection\b[^;]*?\b(?:List|Map|Set)<[^>]+>\s+(\w+)',plain):
                collection = re.sub(r'(?<!^)(?=[A-Z])','_',name).lower()+'_'+re.sub(r'(?<!^)(?=[A-Z])','_',field).lower()
                if collection in tables and collection not in extra:
                    extra.append(collection)
            entities[name] = dict(table=table if table in tables else "", fields=fields, children=children, extra=extra)
        if '/web/' not in file and '/service/' not in file and '/security/' not in file and '/config/' not in file:
            continue
        for match in re.finditer(r'\brecord\s+(\w+)\s*\(', plain):
            end = close(plain, match.end()-1)
            records[name+'.'+match[1]] = [clean_params(text[match.end():end]), line(text, match.start())]
        prefix = re.search(r'@RequestMapping\s*\(\s*"([^"]*)"', text[:cls.start()])
        base = prefix[1] if prefix else ""
        fields = {var: kind for kind, var in re.findall(TYPES, plain) if kind in files}
        start = plain.index('{', cls.start()) + 1
        last = start
        for mt in METHOD.finditer(plain, start):
            if mt.start() < last or mt[1].strip() in ('return', 'new', 'throw', 'record', 'case', 'else'):
                continue
            end = close(plain, mt.end()-1)
            opening = re.match(r'\s*(?:throws\s+[\w., \n]+)?\{', plain[end+1:])
            if not opening:
                continue
            left = end + opening.end()
            right = close(plain, left, "{", "}")
            # Mapping strings can contain braces, so find annotation boundaries on the masked source.
            head = text[max(last, plain.rfind(';',last,mt.start())+1, plain.rfind('}',last,mt.start())+1):mt.start()]
            last = right+1
            key = name+'.'+mt[2]
            if key in methods:
                key += '@'+str(line(text,mt.start(2)))
            params = compact(text[mt.end():end])
            methods[key] = dict(at=line(text,mt.start(2)), args=params, ret=compact(mt[1]), calls=[],
                                tx='@Transactional' in head or '@Transactional' in text[:cls.start()])
            bodies[key] = (fields, plain[left+1:right], line(text, left+1), text[left+1:right])
            if '@Scheduled' in head:
                scheduled.append(key)
            mapping = MAPPING.search(head)
            if not mapping:
                continue
            args = mapping[2] or ''
            verbs = re.findall(r'RequestMethod\.(\w+)', args) or [mapping[1].upper() if mapping[1]!='Request' else 'ANY']
            for suffix in re.findall(r'"(/[^"]*)"', args) or ['']:
                route = (base+suffix).rstrip('/')
                if route.startswith('/api'):
                    for verb in verbs:
                        endpoints.append(dict(key=key, verb=verb, route=route))
    for name, entity in entities.items():
        table = tables.get(entity['table'], {})
        columns = {c.split(']')[0][1:]:c for c in table.get('cols',[])}
        entity['columns'] = {}
        for field, kind, _ in entity['fields']:
            column = re.sub(r'(?<!^)(?=[A-Z])', '_', field).lower()
            if kind in entities:
                column += '_id'
            if column in columns:
                entity['columns'][field] = columns[column]
    for key, (fields, body, first, original) in bodies.items():
        owner = key.split('.')[0]
        seen = set()
        for m in CALL.finditer(body):
            obj, fn = m[1], m[2]
            if not m[3] and '::' not in m[0]:
                continue
            kind = owner if not obj or obj == 'this' else fields.get(obj,obj)
            dest = kind+'.'+fn
            if dest not in methods and kind not in repos:
                continue
            if dest == key or dest in seen:
                continue
            seen.add(dest)
            args = ''
            if m[3] == '(':
                end = close(body,m.end()-1)
                args = compact(re.sub(r'"(?:\\.|[^"\\])*"|/\*.*?\*/|//[^\n]*', '…', original[m.end():end],flags=re.S))[:145]
            methods[key]['calls'].append([dest,first+body.count('\n',0,m.start()),obj or '',args])
    return dict(classes=classes, repos=repos, entities=entities, records=records,
                methods=methods, endpoints=endpoints, jobs=scheduled, tables=tables, sql=SQL)


FUNC = re.compile(r'(?m)^\s*(?:export\s+)?(?:async\s+function\s+|function\s+|async\s+|(?:const|let)\s+)(\w+)\s*(?:=\s*(?:async\s*)?(?:\([^()\n]*\)|\w+)\s*=>|\([^()\n]*\)\s*\{)')
HTTP = re.compile(r'\bapi\.(get|post|put|patch|delete)\s*\(\s*')
PARAM = re.compile(r'\$\{[^}]+\}')
STRING = re.compile(r"""(['"\x60])([^\n]*?)\1""")


def lookup(endpoints, verb, path):
    parts = path.strip('/').split('/')
    hits = []
    for i, ep in enumerate(endpoints):
        if ep["verb"] not in (verb, "ANY"):
            continue
        dest = ep['route'].strip('/').split('/')
        if len(dest) != len(parts):
            continue
        if all(a == b or b.startswith('{') or a == '*' for a, b in zip(parts,dest)):
            hits.append((sum(b.startswith('{') for b in dest), i))
    if not hits:
        return []
    best = min(hits)[0]
    return [i for score,i in hits if score == best]


def parse_http(source, endpoints):
    rows = []
    hooks = re.compile(r'(?m)^\s*(onMounted|onBeforeMount|watchEffect|watch|onActivated)\s*\(')
    functions = sorted([*FUNC.finditer(source), *hooks.finditer(source)],key=lambda f:f.start())
    # Blank literals without changing offsets, so commas inside templates and strings stay out of the payload.
    literal_mask = lambda buf: re.sub(r"""(['"\x60])(?:\\.|(?!\1)[^\\])*?\1""",lambda m:' '*len(m[0]),buf)
    for m in HTTP.finditer(source):
        ln = line(source,m.start())
        raw = source[m.end():m.end()+500]
        if '//' in source[source.rfind('\n',0,m.start())+1:m.start()]:
            continue
        literal = STRING.match(raw)
        paths = []
        if literal:
            path = PARAM.sub('{}',literal[2]).split('?')[0]
            tail = raw[literal.end():]
            if re.match(r'\s*\+',tail) and '?' not in literal[2]:
                path += '{}'
                for part in re.finditer(r"""\+\s*['"](/[\w/-]+)['"]""", tail.split('\n')[0].split(',')[0].split(')')[0]):
                    path += part[1] + ('{}' if part[1].endswith('/') else '')
            if path == '/payment/{}/verify/{}':
                path = '/payment/*/verify/{}'
            if literal[2].startswith('/admin/${kind}'):
                paths = [path.replace('{}',v,1) for v in ('categories','brands')]
            elif literal[2].endswith('/${what}') and path.startswith('/admin/auctions/'):
                paths = ['/admin/auctions/{}/cancel','/admin/auctions/{}/close']
            else:
                paths = [path]
        elif raw.startswith('journalLink(current)'):
            paths = ['/public/journal/{}/like' if '/like' in raw.split('\n')[0] else '/journal/{}/comments']
        elif re.match(r'(ep|endpoint)\b',raw):
            paths = sorted(set(re.findall(r"""['"](/payment/\w+/create-url)['"]""",source)))
        func = next((f for f in reversed(functions) if f.start()<m.start()),None)
        # Prefer the nearest lifecycle handler for requests during page initialization.
        masked = literal_mask('('+source[m.end():m.end()+1800])
        end = close(masked,0)
        payload = ''
        if 0 < end < len(masked):
            clean = masked[1:end]
            depth = 0
            for i,ch in enumerate(clean):
                if ch in '([{':
                    depth += 1
                elif ch in ')]}':
                    depth -= 1
                elif not depth and ch == ',':
                    payload = compact(clean[i+1:])[:200]
                    break
        name = func[1] if func else ''
        event = re.search(r'@([\w.:-]+)="(?:[^"\n]*\b)?'+re.escape(name)+r'\b',source) if name else None
        verb = m[1].upper()
        for path in paths or ['']:
            targets = lookup(endpoints,verb,'/api'+path) if path.startswith('/') else []
            for idx in targets or [None]:
                rows.append(dict(api=idx, path=path, verb=verb, at=ln,
                                 data=payload, column=m.start()-source.rfind('\n',0,m.start()), func=name, start=line(source,func.start(1)) if func else ln,
                                 event=[event[1],line(source,event.start())] if event else None,
                                 dynamic=not literal or len(targets)>1 or len(paths)>1))
    return rows


def scan_front(root, graph):
    sources = {p.relative_to(root).as_posix():read(p) for p in (root/FRONT).rglob('*') if p.suffix in ('.vue','.js')}
    frontend = {}
    for file, source in sources.items():
        imports = []
        for raw in re.findall(r"""from\s+['"]([.][^'"]+)['"]""",source):
            rel = ((root/file).parent/raw).resolve().relative_to(root).as_posix()
            hit = next((s for s in [rel,rel+'.js',rel+'.vue'] if s in sources),None)
            if hit and hit not in imports:
                imports.append(hit)
        events = [[x[1],x[2],line(source,x.start())] for x in re.finditer(
            r"""@([\w.:-]+)="([\w.]+)(?=[("])""", source) if x[2] not in ['true','false']]
        frontend[file] = dict(imports=imports, http=parse_http(source,graph['endpoints']), events=events)
    for file, info in frontend.items():
        calls = []
        for dep in info['imports']:
            if dep.endswith('/api.js'):
                continue
            if dep.endswith('.vue'):
                mounted = re.search(r'<'+re.escape(Path(dep).stem)+r'\b', sources[file])
                if mounted:
                    calls.extend([dep,n,line(sources[file],mounted.start())] for n in range(len(frontend[dep]['http'])))
                continue
            for n, api in enumerate(frontend[dep]['http']):
                name = api['func']
                if not name:
                    continue
                expr = r'\b'+re.escape(name)+r'\s*\('
                if '/stores/' in dep:
                    store = Path(dep).stem
                    expr = r'\b'+re.escape(store)+r'\.'+expr
                else:
                    if not re.search(r'import\s*\{[^}]*\b'+re.escape(name)+r'\b[^}]*\}',sources[file]):
                        continue
                match = re.search(expr,sources[file])
                if match:
                    calls.append([dep,n,line(sources[file],match.start())])
        info['via'] = calls
    graph['front'] = frontend
    graph['sites'] = len({(file,a['at'],a['column']) for file,v in frontend.items() for a in v['http']})
    graph['router'] = {m[1]:line(sources[FRONT+'router.js'],m.start()) for m in
        re.finditer(r"import\('\./([^']+.vue)'\)",sources[FRONT+'router.js'])}
    graph['axios'] = {k: line(sources[FRONT+'api.js'],sources[FRONT+'api.js'].index(k))
                      for k in ('baseURL','interceptors.request','headers.Authorization','interceptors.response')}


def dependencies(graph, key):
    seen, files = set(), set()
    def collect(name):
        if name in seen:
            return
        seen.add(name)
        cls = name.split('.')[0]
        files.add(graph['classes'][cls]['file'])
        if cls in graph['repos']:
            entity = graph['repos'][cls]['entity']
            files.add(graph['classes'][entity]['file'])
        else:
            for dest,*_ in graph['methods'][name]['calls']:
                collect(dest)
    collect(key)
    return sorted(files)


def snapshot(root):
    # Only read literal labels and templates from the source generator. Never run it or write to its docs.
    tree = ast.parse(read(root/'scripts/build_project_map.py'))
    variables = {n.targets[0].id:n.value for n in tree.body if isinstance(n,ast.Assign) and isinstance(n.targets[0],ast.Name)}
    labels = {name:(title,desc) for name,title,desc in
              (s.split('|') for s in ast.literal_eval(variables['NOTES']).strip().splitlines())}
    labels.update(AdminBots=('Kênh bot và hàng đợi', 'Theo dõi bot, phiên QR Zalo, nhật ký gửi, hàng đợi và thử gửi lại.'),
                  AdminAttendance=('Chấm công và bảng lương', 'Ghi nhận vào ca, ra ca và theo dõi công, điều chỉnh, bảng lương theo quyền.'))
    flows = variables['flows']
    for node in ast.walk(flows):
        if isinstance(node,ast.List):
            node.elts = [ast.Constant(JAVA+ast.literal_eval(e.args[0].right)) if isinstance(e,ast.Call) else e for e in node.elts]
    graph = scan_java(root,scan_schema(root))
    graph['rev'] = subprocess.check_output(['git','-C',str(root),'rev-parse','--short','HEAD'],text=True).strip()
    scan_front(root,graph)
    graph['points'] = checkpoints(root, graph)
    graph['infra'] = []
    for file, phrase, desc in [
        ('frontend/vite.config.js', 'proxy:', 'Vite chuyển /api tới backend khi phát triển cục bộ.'),
        (JAVA+'security/SecurityConfig.java', '.authorizeHttpRequests(', 'Quy tắc công khai, đăng nhập và quyền truy cập theo URL.'),
        (JAVA+'security/JwtFilter.java', 'void doFilterInternal(', 'Kiểm tra Bearer và thiết lập ngữ cảnh xác thực nếu hợp lệ.'),
        (JAVA+'config/StaffPermissionInterceptor.java', 'boolean preHandle(', 'Kiểm tra phạm vi thao tác đối với nhân viên.'),
        (JAVA+'web/ErrorHandler.java', '@ExceptionHandler(ApiException.class)', 'Chuyển ngoại lệ nghiệp vụ thành phản hồi HTTP.'),
        (FRONT+'api.js', 'interceptors.response.use', 'Xử lý phản hồi, bao gồm lỗi do backend trả về.'),
    ]:
        text=read(root/file)
        graph['infra'].append([file, line(text,text.index(phrase)), desc])
    rows, ep_rows = [], []
    for i,ep in enumerate(graph['endpoints']):
        key = ep['key']
        file = graph['classes'][key.split('.')[0]]['file']
        ep_rows.append(dict(group="API", title=ep['verb']+' '+ep['route'], route=ep['route'], file=file,
                            line=graph['methods'][key]['at'], api=i, description='Hàm '+key+'().',
                            links=[f for f in dependencies(graph,key) if f!=file], apis=[]))
    router = read(root/FRONT/'router.js')
    for match in re.finditer(r"path:\s*'([^']*)',\s*component:\s*\(\) => import\('\./([^']+)'\)(.*)",router):
        route, entry, meta = match.groups()
        file = FRONT + entry
        title,description = labels[Path(file).stem]
        admin = '/admin/' in entry
        if admin and not route.startswith('/'):
            route = '/admin'+('/'+route if route else '')
        access = 'ADMIN' if 'adminOnly' in meta else ('ADMIN / STAFF có quyền' if admin else ('Đăng nhập' if 'auth: true' in meta else 'Route công khai'))
        front = graph['front'][file]
        apis = [*front['http'],*(graph['front'][dep]['http'][k] for dep,k,_ in front['via'])]
        links = set(front['imports'])
        for a in apis:
            if a['api'] is not None:
                ep = ep_rows[a['api']]
                links.update([ep['file'],*ep['links']])
        rows.append(dict(group='Quản trị' if admin else 'Khách hàng',title=title,route=route,access=access,
                         description=description,file=file,apis=sorted({a['path'] for a in apis}),
                         ids=sorted({a['api'] for a in apis if a['api'] is not None}),links=sorted(links)))
    screen_count = len(rows)
    rows.extend(ep_rows)
    for match in re.finditer(r"path:\s*'([^']+)',\s*redirect:\s*'([^']+)'",router):
        rows.append(dict(group="Chuyển hướng",title="Đường dẫn chuyển hướng",route=match[1],file=FRONT+'router.js',
                         line=line(router,match.start()),description=f'Vue Router chuyển sang {match[2]}.',links=[],apis=[]))
    folders = next(loop.iter for loop in tree.body if isinstance(loop,ast.For) and isinstance(loop.target,ast.Tuple)
                   and ast.unparse(loop.target)=='(folder, label)')
    def directory(e):
        if isinstance(e,ast.Name):
            return {'ROOT':root,'JAVA':root/JAVA,'FRONT':root/FRONT}[e.id]
        return directory(e.left)/ast.literal_eval(e.right)
    for item in folders.elts:
        folder, group = directory(item.elts[0]), ast.literal_eval(item.elts[1])
        for p in sorted(folder.glob('*') if folder==root/FRONT else folder.rglob('*')):
            if not p.is_file() or p.suffix not in {'.js','.vue','.css','.java','.sql','.xml','.md','.ps1','.properties','.py'}:
                continue
            file = p.relative_to(root).as_posix()
            info = graph['front'].get(file,{})
            symbols = [key.split('.')[1] for key in graph['methods'] if key.startswith(p.stem+'.')]
            symbols += sorted({e[1] for e in info.get('events',[])})
            rows.append(dict(group=group,title=p.stem,route='',file=file,
                             description='Các hàm và thao tác trong tệp gồm '+', '.join(symbols)+'.' if symbols else group,
                             links=[],apis=sorted({a['path'] for a in info.get('http',[])})))
    for file in ['README.md','RUN_ALL.bat','RUN_BACKEND.bat','RUN_FRONTEND.bat','frontend/package.json',
                 'frontend/vite.config.js','backend/pom.xml','docs/PAYMENT-SANDBOX.md','docs/PAYMENT-SANDBOX-SETUP.md',
                 'docs/SOCIAL-LOGIN-AND-EMAIL.md']:
        if (root/file).is_file():
            rows.append(dict(group='Vận hành',title=Path(file).name,route='',file=file,description='Khởi động, cấu hình hoặc hướng dẫn.',links=[],apis=[]))
    data = dict(rows=rows,flows=ast.literal_eval(flows),groups=list(Counter(row['group'] for row in rows).items()),
                stats=[['Màn hình định tuyến',screen_count],['Khai báo API',len(ep_rows)],['Tệp được lập chỉ mục',len({r['file'] for r in rows})]])
    return ast.literal_eval(variables['template']).replace('__DATA__',json.dumps(data,ensure_ascii=False).replace('<','\\u003c')),graph
