'use strict';
/**
 * 错误模式规则配置（可配置扩展点）
 *
 * 新增模式只需在 RULES 数组追加条目，不修改分析主流程。
 *
 * 字段说明：
 *   id              稳定标识，聚类与统计以此为准，勿随意改名
 *   name            人读名称（进入报告）
 *   regex           匹配对象 = 事件 message（含续行拼接后的全文）
 *   category        大类：数据库 / 配置 / 工单查询 / 会话 / 其它
 *   suspicion_level 可疑程度（值得优先核查的程度）：高 / 中 / 待判定
 *                   ⚠ 是"优先核查价值"，不是根因概率，不等同于 P0/P1
 *   sub_dimension   可选：从 message 提取子维度（如 URL 编号），
 *                   用于把"同一持续异常区间的多个配置项"拆成可数的子项
 *   verify          需要人工/连库核实什么才能得到根因结论
 */

const RULES = [
  {
    id: 'PRIMARY_KEY_CONFLICT',
    name: '数据库主键冲突',
    regex: /PRIMARY KEY 约束|违反.*PRIMARY KEY|OleDbException \(0x80040E2F\)/,
    category: '数据库',
    suspicion_level: '高',
    verify: '查该表主键定义与现有记录，确认是重复提交、缺少 UPSERT 判断，还是业务本就允许重复'
  },
  {
    id: 'ESB_RESTFUL_EMPTY',
    name: 'ESB/ERP 接口配置疑似缺失',
    regex: /RESTful URL/,
    category: '配置',
    suspicion_level: '中',
    sub_dimension: /RESTful URL (\d+)/,
    verify: '查 tblsyserpsetting（EAI_TYPE=1）确认 URL 实际值；再确认哪些功能依赖该配置、调用失败后是否有降级'
  },
  {
    id: 'LOAD_LOT_INFO_FAIL',
    name: '工单批次信息查询失败(prod)',
    regex: /load_lot_info\]prod:/,
    category: '工单查询',
    suspicion_level: '待判定',
    verify: '日志仅有 prod:N 计数、无异常详情，证据不足。需补查调用上下文与对应工单是否存在'
  },
  {
    id: 'SUBOP_INFO_MISSING',
    name: '子作业/作业站基础资料缺失',
    regex: /sub_op_info_get/,
    category: '工单查询',
    suspicion_level: '中',
    verify: '可能是子作业定义缺失、绑定关系异常或查询路径问题三种不同根因，需逐工单核实后才能归因'
  },
  {
    id: 'SESSION_INVALID',
    name: '会话(Session)校验失败',
    regex: /\(Session\)|Session.*(无效|过期|不存在)|无法识别.*Session/,
    category: '会话',
    suspicion_level: '待判定',
    verify: '偶发多为客户端超时重登，属正常防护；高频才需查会话超时配置'
  },
  {
    id: 'DB_TIMEOUT',
    name: '数据库执行超时',
    regex: /timeout.*expired|超时|Lock request time out/,
    category: '数据库',
    suspicion_level: '高',
    verify: '查阻塞链与慢 SQL，确认是否伴随大范围业务失败'
  },
  {
    id: 'ALREADY_CLOCKED_IN',
    name: '重复上工拦截',
    regex: /已经上工/,
    category: '业务校验',
    suspicion_level: '待判定',
    verify: '可能是正常的防重提交拦截，需确认是否伴随用户投诉或流程阻塞'
  }
];

module.exports = { RULES };
