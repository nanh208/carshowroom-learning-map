"""Compile code-reading questions against the same Java and SQL snapshot as the explorer."""
from collections import deque
from pathlib import Path
import zlib

from learning_teams import MEMBERS


def marker(line):
    return f'{zlib.crc32(line.strip().encode("utf-8")):08x}'


def locate(lines, n, signature, file):
    """If earlier edits shifted a line, only auto-relocate an unambiguous match."""
    if 0 < n <= len(lines) and marker(lines[n-1]) == signature:
        return n
    hits = [at for at, raw in enumerate(lines, 1) if marker(raw) == signature]
    if len(hits) != 1:
        raise ValueError(f'Review questions.txt: {file}:{n} changed or ambiguous')
    return hits[0]


def route_to(graph, start, dest):
    queue = deque([[start]])
    seen = set()
    while queue:
        path = queue.popleft()
        key = path[-1]
        if key == dest:
            return path
        if key in seen:
            continue
        seen.add(key)
        queue.extend([*path, called] for called, *_ in graph['methods'].get(key, {}).get('calls', []))
    raise ValueError(f'Cannot trace {start} → {dest}')


def compile_bank(root, graph):
    classes, methods = graph['classes'], graph['methods']
    apis = {ep['key']:i for i,ep in enumerate(graph['endpoints'])}
    cache, bank, seen = {}, {}, set()
    current = None

    def source(c):
        if c not in cache:
            cache[c] = (root/classes[c]['file']).read_text(encoding='utf-8-sig').splitlines()
        return cache[c]

    def add(kind, prompt, answer, refs, snippet='', api=None, branch=None):
        if not prompt or not answer or prompt in seen:
            raise ValueError(f'Empty or repeated question: {prompt}')
        seen.add(prompt)
        current['items'].append(dict(kind=kind,q=prompt,a=answer,refs=refs,sample=snippet,
                                     api=apis[entry] if api is None else api,branch=branch or target))

    def ref(c, at=None):
        return [classes[c]['file'],at or classes[c]['line']]

    def finish():
        if not current:
            return
        if len(current['items']) != 8:
            raise ValueError(current['title']+' needs 8 case questions')
        ep = graph['endpoints'][apis[entry]]
        http = ep['verb']+' '+ep['route']
        m = methods[entry]
        signature = entry+'('+m['args']+')'
        controller = entry.split('.')[0]
        repo = target.split('.')[0]
        entity = graph['repos'][repo]['entity']
        table = graph['entities'][entity]['table']
        ddl = graph['tables'][table]
        path = route_to(graph,entry,target)
        owner = path[-2]
        site = next(at for k,at,*_ in methods[owner]['calls'] if k == target)
        serial = len(bank[person])-1
        api_questions = [
            f'Đặt điểm dừng ở hàm Java nào để bắt {http}? Nêu tham số và kiểu phản hồi.',
            f'Từ {entry}(), hãy xác định phương thức HTTP, đường dẫn và dữ liệu đầu vào.',
            f'Khi gọi {http}, Spring giao yêu cầu cho ai? Đối chiếu chữ ký hàm với dữ liệu gửi lên.',
            f'Muốn viết kiểm thử tích hợp cho {entry}(), cần dùng URL nào, truyền gì và nhận kiểu nào?',
            f'Tìm nơi tiếp nhận {http}. Tham số Java nào tương ứng dữ liệu do bên gọi cung cấp?',
            f'Tại {http}, hãy phân biệt các giá trị đầu vào với kiểu mà handler trả về.',
            f'Khi đọc log có {http}, hãy tìm đúng lớp, phương thức và kiểu kết quả cần kiểm tra.',
            f'Để gọi {entry}() từ một ứng dụng khác, cần biết hợp đồng HTTP và kiểu kết quả nào?',
            f'Với {http}, hãy viết chữ ký Java của handler, gồm cả kiểu trả về.',
            f'Đọc chiều ngược từ {entry}() ra bên gọi. Hãy nêu HTTP verb, route và tham số cần truyền.',
        ]
        desc = 'Không có tham số hình thức. ' if not m['args'] else ''
        add('API',api_questions[serial], f'{http} → {entry}(). {desc}Kiểu trả về là {m["ret"]}.',
            [ref(controller,m['at'])],m['ret']+' '+signature)
        db_questions = [
            f'Lần từ {entry}() đến {target}(). Lớp entity nào ánh xạ sang bảng nào?',
            f'Từ {http}, theo nhánh {repo} đến SQL. Hàm nào gọi repository và bảng đích là gì?',
            f'Tại {entry}(), hãy chỉ ra đường gọi tới bảng {table} qua {repo}.',
            f'Muốn đối chiếu dữ liệu của {target}() trong {entry}(), cần mở những tệp Java và bảng nào?',
            f'Vẽ nhánh từ {entry}() tới {entity} qua {repo}. Nêu khóa chính của bảng liên quan.',
            f'Trong {http}, lớp nào gọi trực tiếp {target}()? Dữ liệu gắn với bảng nào?',
            f'Bắt đầu từ bảng {table}, lần ngược qua {repo} để tìm đường xử lý của {http}.',
            f'Nếu cần kiểm tra nhánh {repo} của {entry}(), nên đặt điểm dừng ở đâu trước khi vào Spring Data?',
            f'Ở {entry}(), hãy nối {target}() với entity, tên bảng và khóa chính thực tế.',
            f'Khi phân tích {http}, hãy chỉ ra các hàm trung gian, nếu có, trước khi gọi {target}().',
        ]
        pk = ' + '.join(ddl['pk']) or 'chưa khai báo'
        answer = (' → '.join(path)+f'. Lời gọi {target} nằm ở {owner}(), dòng {site}. '
                  f'{entity} ánh xạ tới dbo.{table} với khóa chính {pk}.')
        refs=[ref(k.split('.')[0],methods[k]['at']) for k in path[:-1]]
        refs += [ref(owner.split('.')[0],site),ref(repo,graph['repos'][repo]['methods'].get(target.split('.')[1])),
                 ref(entity),[graph['sql'],ddl['line']]]
        add('SQL',db_questions[serial],answer,[list(r) for r in dict.fromkeys(map(tuple,refs))])

    for raw in Path(__file__).with_name('questions.txt').read_text(encoding='utf-8-sig').splitlines():
        if not raw.strip():
            continue
        if raw.startswith(('@','#')):
            finish()
            current = None
            if raw.startswith('@'):
                person = raw[1:]
                if person in bank:
                    raise ValueError('Repeated member '+person)
                bank[person] = []
            else:
                title, handler, target = raw[1:].split('|')
                entry = handler.replace('.', 'Controller.', 1)
                current = dict(title=title,items=[])
                bank[person].append(current)
            continue
        spec, content = raw.split(' ',1)
        prompt, answer = content.split('|',1)
        point, stamp = spec.split('~')
        c, number = point.split(':') if ':' in point else (entry.split('.')[0],point)
        lines = source(c)
        at = locate(lines,int(number),stamp,classes[c]['file'])
        # Prefer the exact surrounding handler for questions on related endpoints.
        nearby = max((k for k,v in methods.items() if k.startswith(c+'.') and v['at'] <= at),
                     key=lambda k: methods[k]['at'],default=None)
        active = nearby if nearby in apis else entry
        branch = target
        if active != entry:
            calls = methods[active]['calls']
            branch = next((dest for dest,*_ in calls if dest.split('.')[0] in graph['repos']), active)
        elif nearby and nearby != entry:
            try:
                route_to(graph,entry,nearby)
                branch = nearby
            except ValueError:
                pass
        add('Java',prompt,answer,[ref(c,at)],lines[at-1].strip(),apis[active],branch)
    finish()
    if set(bank)!=set(MEMBERS) or any(len(topics)!=10 for topics in bank.values()):
        raise ValueError('Every member must have 10 topics')
    return bank
