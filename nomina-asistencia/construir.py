"""Arma nomina-asistencia/index.html: la app Nómina semanal unificada con Asistencia (prototipo).

Uso:  python3 nomina-asistencia/construir.py [ruta/al/index.html/original] [--real]

El index.html original es un paquete: el código de la app va como una cadena JSON dentro de
<script type="__bundler/template">. Este script la desempaca, aplica cambios pequeños (cada uno
verifica que el texto original exista exactamente una vez, para no aplicar nada a ciegas si la app
cambió), agrega asistencia-modulo.js antes de </body> y la vuelve a empacar.

Por defecto arma el PROTOTIPO: Firebase simulado en el navegador (firebase-simulado.js), sin PIN y
con accesos de ejemplo. Con --real se omiten esas tres cosas (para cuando se conecte a Firebase).
"""
import json
import os
import re
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
ORIGEN = ARGS[0] if ARGS else os.path.join(AQUI, 'nomina-original.html')
DESTINO = os.path.join(AQUI, 'index.html')
REAL = '--real' in sys.argv

PARCHES = [
    # Catálogos que necesita Asistencia (igual que ya se expone el de obras para Reposiciones)
    ("window.__NOMINA_OBRAS = () => {",
     "const _cat = () => this.state.cat || emptyCat(); "
     "window.__NOMINA_EMPS = () => EMP.concat(_cat().extraEmp||[]).filter(e=>!(_cat().bajas||{})[e.id]).map(e=>({id:e.id,name:e.name})); "
     "window.__NOMINA_MAQS = () => MAQ_BASE.concat(_cat().extraMaq||[]).map(m=>({code:m.v, name:String(m.t||m.v).replace(/^.*? — /,'')})); "
     "window.__NOMINA_FEST = () => FEST_BASE.concat(_cat().festExtra||[]); "
     "window.__NOMINA_ADMIN_EMAIL = ADMIN_EMAIL; window.__NOMINA_DOMINIO = DOMINIO; "
     "window.__NOMINA_OBRAS = () => {"),
    # Reposiciones ya no abre su menú de tarjetas al entrar: la navegación es la barra lateral
    ("if(logged&&!lastLogged){startData();if(!S.menuShown){S.menuShown=true;S.open=true;S.view='menu';}}",
     "if(logged&&!lastLogged){startData();S.menuShown=true;}"),
    ("window.__repoAbrir=openRepo;",
     "window.__repoAbrir=openRepo;window.__repoCerrar=()=>{S.open=false;M=null;modal();paint();};"),
    # Límite semanal: lo que pase de 46 h es tiempo extra
    ("const EXTRA_DESDE = 45;", "const EXTRA_DESDE = 46;"),
    # Cada día recuerda de dónde vino (checador, vacaciones, festivo) para pintarlo de color
    ("W.assign[d.emp][d.day] = d.by ? {res:d.res, obra:d.obra, h:d.h, by:d.by} : {res:d.res, obra:d.obra, h:d.h};",
     "{ const s0 = d.by ? {res:d.res, obra:d.obra, h:d.h, by:d.by} : {res:d.res, obra:d.obra, h:d.h}; if(d.fuente) s0.f = d.fuente; W.assign[d.emp][d.day] = s0; }"),
    ("else if(v==='V'){ bg='#E8F0FB'; fg='#1F5FA8'; bd='#B9D0F0'; }",
     "else if(v==='V'){ bg='#E8F0FB'; fg='#1F5FA8'; bd='#B9D0F0'; }"
     "\n          else if(mine && s.f==='vacaciones'){ bg='#E3F4E8'; fg='#1E7B3A'; bd='#9FD6B0'; }"
     "\n          else if(mine && s.f==='festivo'){ bg='#FFF4CC'; fg='#8A6D00'; bd='#F0D36B'; }"),
    ("return {t:s.h, sub: who, sub2, fg:'inherit', cls:fc, edit, tip};",
     "return {t:s.h, sub: who, sub2, fg: s.f==='vacaciones' ? '#1E7B3A' : s.f==='festivo' ? '#B08900' : 'inherit', cls:fc, edit, tip};"),
]

PROTOTIPO = [
    # Sin PIN: en el sistema unificado se entra con código o rostro
    ("    if(pinRec && pinRec.h) this.goStep('pin', {pin:'', pinMsg:''});",
     "    if(window.__gtSinPin){ this.afterUnlock(); return; }\n    if(pinRec && pinRec.h) this.goStep('pin', {pin:'', pinMsg:''});"),
    ("  lock(msg){\n    const st=this.state.step;",
     "  lock(msg){\n    if(window.__gtSinPin) return;\n    const st=this.state.step;"),
]


def codificar(texto):
    # Mismo formato que el paquete original: JSON con < > & ' escapados
    s = json.dumps(texto, ensure_ascii=False)
    for a, b in (('<', '\\u003c'), ('>', '\\u003e'), ('&', '\\u0026'), ("'", '\\u0027')):
        s = s.replace(a, b)
    return s


def leer(nombre):
    t = open(os.path.join(AQUI, nombre), encoding='utf-8').read()
    if '</script' in t:
        sys.exit(nombre + ' no puede contener "</script"')
    return t


def main():
    html = open(ORIGEN, encoding='utf-8').read()
    m = re.search(r'(<script type="__bundler/template">\s*)(".*?")(\s*</script>)', html, re.S)
    if not m:
        sys.exit('No encontré el bloque __bundler/template en ' + ORIGEN)
    plantilla = json.loads(m.group(2))
    if codificar(plantilla) != m.group(2):
        sys.exit('El formato del paquete cambió: el reempaquetado no sería idéntico. Revisa construir.py.')

    for viejo, nuevo in PARCHES + ([] if REAL else PROTOTIPO):
        n = plantilla.count(viejo)
        if n != 1:
            sys.exit('Se esperaba 1 vez y se encontró %d: %s' % (n, viejo[:70]))
        plantilla = plantilla.replace(viejo, nuevo)

    if not REAL:
        # El Firebase simulado tiene que existir antes de que arranque la app
        inicio = '<meta charset="utf-8">'
        if plantilla.count(inicio) != 1:
            sys.exit('No encontré el inicio de la plantilla')
        plantilla = plantilla.replace(inicio, inicio + '\n<script>\nwindow.__gtSinPin=true;\n' + leer('firebase-simulado.js') + '\n</script>', 1)

    # Pantalla de "Cargando…" desde el primer instante: tapa la app hasta que Asistencia decide qué
    # pantalla mostrar, para que no se vean saltos entre ventanas
    cubierta = ('<script>(function(){var st=document.createElement("style");st.textContent="@keyframes gtgira{to{transform:rotate(360deg)}}'
                '#gt-cargando{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;gap:16px;align-items:center;justify-content:center;'
                'background:radial-gradient(120% 80% at 50% 30%,#2A251C 0%,#0F0D0A 70%);color:#F2EEE4;font:600 16px Inter,system-ui,sans-serif}'
                '#gt-cargando i{width:44px;height:44px;border-radius:50%;border:4px solid rgba(194,171,116,.25);border-top-color:#C2AB74;animation:gtgira .8s linear infinite}'
                '#gt-cargando b{background:#C2AB74;color:#111;font-size:11px;letter-spacing:.08em;padding:4px 8px;border-radius:6px}";'
                'document.documentElement.appendChild(st);var c=document.createElement("div");c.id="gt-cargando";'
                'c.innerHTML="<b>TREGO</b><i></i><span data-txt>Cargando…</span>";document.documentElement.appendChild(c);})();</script>')
    plantilla = plantilla.replace(inicio, inicio + '\n' + cubierta, 1)

    cierre = '</body></html>'
    if plantilla.count(cierre) != 1:
        sys.exit('No encontré el cierre </body></html> de la plantilla')
    plantilla = plantilla.replace(cierre, '<script>\n' + leer('asistencia-modulo.js') + '\n</script>\n' + cierre)

    salida = html[:m.start(2)] + codificar(plantilla) + html[m.end(2):]
    titulo = 'Grupo Trego · Asistencia y nómina' + ('' if REAL else ' (prototipo)')
    salida = salida.replace('<title>Nómina semanal — Grupo Trego', '<title>' + titulo, 1)
    open(DESTINO, 'w', encoding='utf-8').write(salida)
    print('Listo:', DESTINO, '(%d KB)' % (len(salida.encode('utf-8')) // 1024), '· real' if REAL else '· prototipo')


if __name__ == '__main__':
    main()
