"""Embed the offline code explorer and wire it to the existing team and reference views."""
import json


def embed(output, graph, target):
    def asset(name):
        return (target/name).read_text(encoding='utf-8')
    def replace_once(before, after):
        nonlocal output
        if before not in output:
            raise ValueError('Template missing '+before)
        output = output.replace(before,after,1)

    replace_once('<a href="#hoc-theo-ten">','<a href="#hoc-code">Học bằng code 3D</a><a href="#hoc-theo-ten">')
    replace_once('<section id="hoc-theo-ten">',asset('code_view.html')+'<section id="hoc-theo-ten">')
    replace_once('<a href="#hoc-theo-ten">','<a href="#on-tap">500 câu ôn tập</a><a href="#hoc-theo-ten">')
    replace_once('<section id="hoc-theo-ten">',asset('quiz.html')+'<section id="hoc-theo-ten">')
    replace_once('</head>', '<style>'+asset('code_view.css')+asset('quiz.css')+'</style></head>')
    replace_once('actions.append(view);',"""const study = node('button', 'Học code 3D của ' + member);
  study.onclick = () => window.learnCode({member});
  const exam = node('button', 'Ôn 100 câu của ' + member);
  exam.onclick = () => window.studyQuestions(member);
  actions.append(study,exam,view);""")
    replace_once('tr.append(identity,how,files);',"""if (row.owner || row.api != null || window.hasCode?.(row.file)) {
      const jump = node('button','Xem luồng 3D','code-jump');
      jump.onclick = () => window.learnCode({row});
      identity.append(jump);
    }
    tr.append(identity,how,files);""")
    replace_once('const content = [chain,',"""const jump = node('button','Tra mã nguồn 3D','code-jump');
  jump.onclick = () => window.learnCode({files,flow:title});
  const content = [jump, chain,""")
    replace_once("link.href = '../' + file.split", "link.href = (window.codeRoot?.() || '../../CarShowroom-copy/') + file.split")
    blob = json.dumps(graph, ensure_ascii=False, separators=(',',':')).replace('<',r'\u003c')
    replace_once('</body>', '<script type="application/json" id="code-data">'+blob+'</script>\n<script>\n'
                 +asset('code_guides.js')+'\n'+asset('code_view.js')+'\n'+asset('quiz.js')+'\n</script></body>')
    return output
