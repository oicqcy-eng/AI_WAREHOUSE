# -*- coding: utf-8 -*-
"""
extract-pyinstaller.py —— 解包 PyInstaller onefile 归档（不依赖 pyinstxtractor）
================================================================================
Use when: 客户投喂 .exe（自研小程序/工具）需拆解解析逻辑（见 memory: customer-tool-source-disassembly）。
本机实测：PyInstaller 6.x / Python 3.11（控制计划转换工具 v4.5 / v4.18）。

解包产物默认落在目标目录，只取 app 自己的模块与数据资源，跳过 stdlib/二进制，省体积。

用法:
  py extract-pyinstaller.py <exe> [输出目录]
  py extract-pyinstaller.py <exe> <out> --only cp_parser,cp_supplement.json,SIPImportTemplate.xlsx,ProcessFlowTemplate.xlsx
  py extract-pyinstaller.py <exe> <out> --all           # 全量（含 stdlib，调试用）
  py extract-pyinstaller.py <exe> <out> --list          # 只列条目不解包

TOC entry 布局（PyInstaller 6.x，18 字节头 + \0 结尾名）：
  entrySize(4) | position(4, 相对归档起点) | compressedSize(4) | uncompressedSize(4)
  | isCompressed(1) | typeCode(1) | name(\\0)
归档起点 = 文件大小 - pkg_len（cookie 内 pkg_len）。

注意：解包出的 .pyc 头部是占位零，不能把产物目录加进 sys.path（会污染 stdlib 导入）。
      直接 marshal.loads(raw[16:]) 取 code object 再 exec 即可。
"""
import sys, os, struct, zlib, marshal, io

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
MAGIC = b'MEI\014\013\012\013\016'

# 常见 app 侧依赖关键字（命中即视为业务资源，其余 stdlib/二进制跳过）
APP_HINTS = ('cp_', 'config', 'supplement', 'template', 'parser', 'gui', 'main', 'app')


def toc_entries(data, ar, toc_pos, toc_len):
    p, end = ar + toc_pos, ar + toc_pos + toc_len
    out = []
    while p < end:
        esize, pos, clen, ulen = struct.unpack('!4i', data[p:p + 16])
        flag, tcode = data[p + 16], data[p + 17:p + 18].decode('latin1')
        name = data[p + 18:data.index(b'\0', p + 18)].decode('utf-8', 'replace')
        out.append((pos, clen, ulen, flag, tcode, name))
        p += esize
    return out


def pyz_modules(pyz_bytes, wanted):
    toff = struct.unpack('!i', pyz_bytes[8:12])[0]
    toc = marshal.loads(pyz_bytes[toff:])
    items = toc if isinstance(toc, list) else list(toc.items())
    mods = {}
    for item in items:
        mod, info = item[0], item[1]
        if wanted and 'all' not in wanted and not any(h in mod.lower() for h in wanted) and mod not in wanted:
            continue
        try:
            mods[mod] = zlib.decompress(pyz_bytes[info[1]:info[1] + info[2]])
        except Exception:
            mods[mod] = pyz_bytes[info[1]:info[1] + info[2]]
    return mods


def main():
    if len(sys.argv) < 2:
        print(__doc__); sys.exit(1)
    exe = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 and not sys.argv[2].startswith('--') else None
    listing = '--list' in sys.argv
    wanted = []
    if '--all' in sys.argv:
        wanted = ['all']
    if '--only' in sys.argv:
        wanted = [w.strip().lower() for w in sys.argv[sys.argv.index('--only') + 1].split(',')]
    if not listing and not out:
        print(__doc__); sys.exit(1)

    data = open(exe, 'rb').read()
    c = data.rfind(MAGIC)
    if c < 0:
        print('不是 PyInstaller 归档（无 MEI cookie）:', exe); sys.exit(2)
    pkg_len, toc_pos, toc_len, pyver = struct.unpack('!4I', data[c + 8:c + 24])
    ar = len(data) - pkg_len
    print(f'{os.path.basename(exe)}  size={len(data)}  pyver={pyver}  archive_start={ar}')
    ents = toc_entries(data, ar, toc_pos, toc_len)
    if listing:
        for pos, clen, ulen, flag, tcode, name in ents:
            print(f'  [{tcode}] {name}  clen={clen} ulen={ulen}')
        print('entries:', len(ents)); sys.exit(0)

    picked, pyz_bytes = {}, None
    for pos, clen, ulen, flag, tcode, name in ents:
        base = os.path.basename(name).lower()
        is_data = tcode in ('x', 'o', 's') or base.endswith('.json') or base.endswith('.xlsx')
        keep = 'all' in wanted or any(h in base for h in wanted) or (not wanted and is_data)
        raw = data[ar + pos:ar + pos + clen]
        if flag:
            raw = zlib.decompress(raw)
        if tcode == 'z':
            pyz_bytes = raw
        if keep:
            picked[name] = raw

    os.makedirs(out, exist_ok=True)
    for name, raw in picked.items():
        fp = os.path.join(out, name.replace('/', '__').replace('\\', '__'))
        os.makedirs(os.path.dirname(fp) or out, exist_ok=True)
        open(fp, 'wb').write(raw)
        print(f'  → {fp}  ({len(raw)} bytes)')
    if pyz_bytes is not None:
        mods = pyz_modules(pyz_bytes, wanted or [h for h in APP_HINTS])
        pdir = os.path.join(out, 'PYZ')
        os.makedirs(pdir, exist_ok=True)
        for mod, raw in mods.items():
            open(os.path.join(pdir, mod + '.pyc'), 'wb').write(b'\0' * 16 + raw)
        print(f'  PYZ modules kept: {len(mods)} → {pdir}')
        if not wanted or 'all' not in wanted:
            print(f'  （过滤关键字: {wanted or APP_HINTS}；加 --all 取全量）')


if __name__ == '__main__':
    main()
