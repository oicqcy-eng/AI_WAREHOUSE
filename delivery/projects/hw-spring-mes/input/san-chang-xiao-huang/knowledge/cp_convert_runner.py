# -*- coding: utf-8 -*-
"""
控制计划转换工具 —— 命令行批量调用器（脱离 tkinter GUI）+ 解析规则自检
====================================================================
引擎来自客户 exe 的解包产物（客户工具二进制，原件与解包区均不入 git）。

版本与口径真源
--------------
  v4.18（**默认**）：F-071 控制计划转换工具_v4.18.exe → 解包区 raw/cp_tool_v4.18_extracted/
  v4.5 （历史）    ：F-025 控制计划转换工具_v4.5.exe → 解包区需自行重建（--engine v4.5 --extract）
  解析规则口径：knowledge/控制计划解析-计量与计数转换规则.md（F-070 / K-033，基础 19 条；F-072 / K-033 增量，外径/刚度增强 6 条）

用途：把一份（或一批）AIAG 控制计划 xlsx 跑成 MES 导入物：
  - SIP 导入 Excel + SQL（计量 TBLQCITEMFORVARIABLES / 计数 TBLQCITEMFORATTRIBUTES）
  - 产品流程 Excel（Sheet「范本」= MES 工艺流程导入模板，含作业站 OPNO）
  - 摘要报告 txt（计量/计数分布、未解析规格警告）

用法（需 Python 3.11，匹配 exe 的 PyInstaller 运行时；本机 `py -3.11`）：
  py -3.11 cp_convert_runner.py <控制计划.xlsx> [输出目录]
  py -3.11 cp_convert_runner.py 382-M0991E116控制计划.xlsx out_e116
  py -3.11 cp_convert_runner.py --selftest              # 25 条规则逐条自检（不读 CP，含 F-072 外径增强 6 条）
  py -3.11 cp_convert_runner.py --engine v4.5 <CP.xlsx> # 回退旧引擎做口径对照
  py -3.11 cp_convert_runner.py --extract               # 解包区缺失时从 exe 重建

关键坑（实测，见 K-033「与既有已知坑的关系」/ K-014）
  1. 资源布局：模板 xlsx 与 cp_supplement.json 必须和 cp_parser.pyc 同级
     （真实 frozen 运行时它们同在 sys._MEIPASS），否则 SIP 走空白模板、流程被跳过。
  2. **v4.18 起 SIPGenerator 吃整个 supplement 对象**（内部 `config.get('defaults')`）。
     旧 runner 传「扁平 defaults」的写法在 v4.18 会让 defaults 变空 →
     force_count_item_keywords / sampling_plan_map 等静默失效（保温时间不再强制计数）。
     v4.5 才需要扁平 defaults。本脚本按引擎自动选择，勿手改。
"""
import sys, os, json, shutil, io, struct, zlib, marshal, types

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # .../input/san-chang-xiao-huang
INBOX = r"d:\AI_WAREHOUSE\delivery\inbox\其它"

ENGINES = {
    "v4.18": {
        "exe": os.path.join(INBOX, "控制计划转换工具_v4.18.exe"),
        "root": os.path.join(BASE, "raw", "cp_tool_v4.18_extracted"),
        "pyz": "PYZ",                      # 本仓库自解包的布局
        "flat_defaults": False,            # v4.18：SIPGenerator 吃整个 supplement
        "magic": "cp_parser",
    },
    "v4.5": {
        "exe": os.path.join(INBOX, "控制计划转换工具_v4.5.exe"),
        "root": r"d:\AI_WAREHOUSE\tmp\cp_tool_extract\控制计划转换工具_v4.5.exe_extracted",
        "pyz": "PYZ.pyz_extracted",        # pyinstxtractor 历史布局
        "flat_defaults": True,             # v4.5：SIPGenerator 吃扁平 defaults
        "magic": "cp_parser",
    },
}

RESOURCES = ["SIPImportTemplate.xlsx", "ProcessFlowTemplate.xlsx", "cp_supplement.json"]
MEI = b"MEI\014\013\012\013\016"


# ───────────────────────── 解包（自足，不依赖 pyinstxtractor）─────────────────────────
# PyInstaller 6.x (py3.11) TOC entry：entrySize|position|compressedSize|uncompressedSize|isCompressed|typeCode|name\0
def extract_exe(exe, root, pyz_dir, wanted):
    data = open(exe, "rb").read()
    c = data.rfind(MEI)
    if c < 0:
        raise SystemExit(f"不是 PyInstaller 归档: {exe}")
    pkg_len, toc_pos, toc_len, pyver = struct.unpack("!4I", data[c + 8:c + 24])
    ar = len(data) - pkg_len
    p, end = ar + toc_pos, ar + toc_pos + toc_len
    picked = {}
    while p < end:
        esize, pos, clen, ulen = struct.unpack("!4i", data[p:p + 16])
        flag, tcode = data[p + 16], data[p + 17:p + 18].decode("latin1")
        name = data[p + 18:data.index(b"\0", p + 18)].decode("utf-8", "replace")
        raw = data[ar + pos:ar + pos + clen]
        if flag:
            raw = zlib.decompress(raw)
        if name in wanted:
            picked[name] = raw
        elif tcode == "z":                     # PYZ：只取需要的模块
            toff = struct.unpack("!i", raw[8:12])[0]
            toc = marshal.loads(raw[toff:])
            items = toc if isinstance(toc, list) else list(toc.items())
            for item in items:
                mod, info = item[0], item[1]
                if mod in wanted:
                    picked[mod + ".pyc"] = zlib.decompress(raw[info[1]:info[1] + info[2]])
        p += esize
    os.makedirs(os.path.join(root, pyz_dir), exist_ok=True)
    for name, raw in picked.items():
        dst = os.path.join(root, pyz_dir, os.path.basename(name)) if name.endswith(".pyc") else os.path.join(root, name)
        open(dst, "wb").write(raw)
    missing = [w for w in wanted if not any(k.startswith(w) for k in picked)]
    if missing:
        raise SystemExit("解包后仍缺: " + ", ".join(missing))
    print(f"[解包] {os.path.basename(exe)} → {root}（{len(picked)} 项）")


def ensure_layout(e):
    root, pyz = e["root"], e["pyz"]
    if not os.path.isdir(os.path.join(root, pyz)):
        extract_exe(e["exe"], root, pyz, [e["magic"]] + RESOURCES)
    # 资源与 pyc 同级（还原 _MEIPASS 布局，幂等）
    for fn in RESOURCES:
        src, dst = os.path.join(root, fn), os.path.join(root, pyz, fn)
        if os.path.exists(src) and not os.path.exists(dst):
            shutil.copy(src, dst)


def load_engine(name):
    e = ENGINES[name]
    ensure_layout(e)
    pyc = os.path.join(e["root"], e["pyz"], e["magic"] + ".pyc")
    if not os.path.exists(pyc):
        raise SystemExit(f"缺 {pyc}（跑 --engine {name} --extract）")
    raw = open(pyc, "rb").read()
    # 解包 pyc 头是占位零：直接 marshal 模块 code object，import 走本机真实 stdlib
    code = marshal.loads(raw[16:]) if raw[:4] == b"\x00\x00\x00\x00" else marshal.loads(raw)
    mod = types.ModuleType(e["magic"])
    mod.__file__ = pyc
    sys.modules[e["magic"]] = mod
    exec(code, mod.__dict__)
    return mod, e


# ───────────────────────── 转换 ─────────────────────────
def convert(cp_path, out_dir, engine="v4.18"):
    cp, e = load_engine(engine)
    sup = json.load(open(os.path.join(e["root"], e["pyz"], "cp_supplement.json"), encoding="utf-8"))
    cfg = dict(sup.get("defaults", {})) if e["flat_defaults"] else sup   # 坑②

    reader = cp.ControlPlanReader(cp_path)
    header, rows = reader.read_header(), reader.read_rows()
    gen = cp.SIPGenerator(cfg, header, rows)
    out = gen.generate_sip_rows()
    ow = cp.OutputWriter(out, header, out_dir)
    flow = cp.ProcessFlowWriter(sup, header, rows, out_dir).generate()
    return {
        "part_no": header.get("part_no"), "cp_code": header.get("cp_code"),
        "rows": len(rows), "sip_items": len(out),
        "sip_xlsx": ow.write_excel(), "sip_sql": ow.write_sql(),
        "summary": ow.write_summary(), "flow_xlsx": flow,
    }


# ───────────────────────── 25 条解析规则自检 ─────────────────────────
# 口径来源：F-070 控制计划解析-计量与计数转换规则.xlsx（鼎捷 2026-12-07，基础 19 条）
#          F-072 华纬三厂小簧-计量与计数转换规则-v4.18-含外径示例.xlsx（用户 2026-12-09 投喂，外径/刚度增强 6 条）
RULES = [
    ("对称公差", "Φ4.5±0.035", 4.535, 4.5, 4.465, 1),
    ("非对称公差", "4.2[+0.03,0]", 4.23, 4.215, 4.2, 1),
    ("非对称公差", "Φ20.3[0,-0.3]", 20.3, 20.15, 20, 1),
    ("数值范围", "1870~1970MPa", 1970, 1920, 1870, 1),
    ("数值范围", "0.1-0.2MPa", 0.2, 0.15, 0.1, 1),
    ("仅上限", "≤9.4", 9.4, None, None, 1),
    ("仅上限", "Φ29.8max", 29.8, None, None, 1),
    ("仅下限", "≥30mg/C", 99999, None, 30, 1),
    ("单边百分比", "≤5%", 0.05, None, None, 1),
    ("百分比区间", "10-18%", 18, 14, 10, 1),
    ("文字判定或牌号", "表面无锈蚀 / SWP-B", None, None, None, 0),
    ("单一目标值", "30", None, None, None, 0),
    ("单一目标值", "30mg/C", None, None, None, 0),
    ("括号参考值", "(Φ29.4)", None, None, None, 0),
    ("参考值加文字", "（Φ29.4）表面无锈蚀", None, None, None, 0),
    ("参考值加限值", "（Φ29.4）毛刺≤0.2mm", 0.2, None, None, 1),
    ("括号内含公差", "（Φ29.4±0.1）仅供参考", 29.5, 29.4, 29.3, 1),
    ("中文限值描述", "不得超过5", None, None, None, 0),
    ("规格空白", "", None, None, None, 0),
    # 外径/刚度增强 6 条（F-072，v4.18 含外径示例，2026-12-09 连引擎复测 6/6）
    ("双组公差", "10±1（10±1.5）", 11, 10, 9, 1),
    ("多行±优先", "压至81.75～65.15之间测刚度\n30±1.5 N/mm", 31.5, 30, 28.5, 1),
    ("多行区间误判", "压至81.75～65.15之间测刚度", 65.15, 73.45, 81.75, 1),
    ("Φ前缀不等式", "Φ28.3≤Φ30", None, None, None, 0),
    ("Φ单一值", "Φ28.3", None, None, None, 0),
    ("外径数值范围", "28.3~30mm", 30, 29.15, 28.3, 1),
]


def _num(x):
    if x is None:
        return None
    f = float(x)
    return int(f) if f == int(f) else f


def selftest(engine="v4.18"):
    cp, e = load_engine(engine)
    sup = json.load(open(os.path.join(e["root"], e["pyz"], "cp_supplement.json"), encoding="utf-8"))
    cfg = dict(sup.get("defaults", {})) if e["flat_defaults"] else sup
    header = {"part_no": "SELFTEST", "part_name": "解析规则自检", "cp_code": "CP-SELFTEST"}

    def one(spec, product_char="特性", process_char=""):
        ch = {"process_no": "2", "process_desc": "卷簧 coil", "char_no": "1",
              "product_char": product_char, "process_char": process_char, "special_cc": "",
              "spec_raw": spec, "measure": "目视", "sample_size": "1", "frequency": "each batch",
              "person": "检验员", "control_method": "巡检", "record_form": "", "reaction_plan": ""}
        return cp.SIPGenerator(cfg, header, [ch]).generate_sip_rows()[0]

    ok = 0
    print(f"=== 解析规则自检（引擎 {engine}）===")
    print(f"{'规则':<12}{'H列':<24}{'类型':<5}{'USL':>8}{'CS':>8}{'LSL':>8}")
    for name, spec, eU, eC, eL, eT in RULES:
        r = one(spec)
        got = (_num(r.get("qcitemtype")), _num(r.get("usl")), _num(r.get("cs")), _num(r.get("lsl")))
        exp = (eT, eU, eC, eL)
        hit = got == exp
        ok += hit
        print(f"{name:<12}{spec:<24}{'计量' if got[0]==1 else '计数':<5}"
              f"{str(got[1]):>8}{str(got[2]):>8}{str(got[3]):>8}  {'✓' if hit else '✗ 期望 ' + str(exp)}")
    # 特例：项目名称含「保温时间」→ 强制计数（可解析区间也不转计量）
    kw = (cfg if e["flat_defaults"] else sup["defaults"]).get("force_count_item_keywords")
    r = one("10-15分钟", product_char="保温时间")
    hit = _num(r.get("qcitemtype")) == 0 and _num(r.get("usl")) is None and _num(r.get("lsl")) is None
    ok += hit
    print(f"{'保温时间特例':<12}{'10-15分钟':<24}{'计量' if _num(r.get('qcitemtype'))==1 else '计数':<5}"
          f"{str(_num(r.get('usl'))):>8}{str(_num(r.get('cs'))):>8}{str(_num(r.get('lsl'))):>8}  "
          f"{'✓' if hit else '✗ 期望 计数/全空'}")
    total = len(RULES) + 1
    print(f"配置 force_count_item_keywords = {kw}")
    print(f"结论：{ok}/{total} 与标准一致" + ("" if ok == total else "  ← 引擎与标准口径不符，勿直接导入 MES"))
    return ok == total


if __name__ == "__main__":
    args = list(sys.argv[1:])
    engine = "v4.18"
    if "--engine" in args:
        i = args.index("--engine"); engine = args[i + 1]; del args[i:i + 2]
    if "--extract" in args:
        args.remove("--extract")
        extract_exe(ENGINES[engine]["exe"], ENGINES[engine]["root"], ENGINES[engine]["pyz"],
                    [ENGINES[engine]["magic"]] + RESOURCES)
    if not args:
        print(__doc__); print("用法: cp_convert_runner.py [--engine v4.18|v4.5] [--extract] <CP.xlsx> [输出目录] | --selftest"); sys.exit(1)
    if args[0] == "--selftest":
        sys.exit(0 if selftest(engine) else 2)

    cp_file = args[0]
    out = args[1] if len(args) > 1 else os.path.join(os.path.dirname(os.path.abspath(cp_file)),
                                                     "cp_out_" + os.path.splitext(os.path.basename(cp_file))[0])
    r = convert(cp_file, out, engine)
    print(f"[OK · {engine}] {r['part_no']} ({r['cp_code']}) 特性行={r['rows']} SIP项={r['sip_items']}")
    for k in ("sip_xlsx", "sip_sql", "summary", "flow_xlsx"):
        print(f"  {k:9} -> {r[k]}")
    if r["summary"] and os.path.exists(r["summary"]):
        print("\n" + open(r["summary"], encoding="utf-8").read())
