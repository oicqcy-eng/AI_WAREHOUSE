# 日志分析摘要 V1

- 生成时间: 2026-10-10T04:10:56.108Z
- 日志目录: ..\..\delivery\inbox\Logs
- 日志文件数: 6232
- 事件总条数: 625361
  - 已归类: 613907
  - 未归类: 11454

## 时间覆盖范围

- 起始日期: 2026-06-01
- 结束日期: 2026-10-10
- 有记录天数: 74

## 统计口径

| 指标 | 值 |
|------|------|
| 原始日志条数 | 625361 |
| 已识别错误模式数 | 8 |
| 事件簇数（聚类） | 2747 |
| 独立业务对象（MO 号） | 443 |
| 独立业务对象（SID） | 420 |
| 已确认受影响业务对象数 | 0 (需连库/业务验证) |
| 待验证的事件簇数 | 2747 |

## 按日趋势（最近 7 天）

| 日期 | 错误条数 |
|------|----------|
| 2026-10-04 | 6847 |
| 2026-10-05 | 8645 |
| 2026-10-06 | 6506 |
| 2026-10-07 | 8218 |
| 2026-10-08 | 6676 |
| 2026-10-09 | 6817 |
| 2026-10-10 | 2469 |

## 按错误模式统计（Top 10）

| 模式ID | 名称 | 类别 | 可疑程度 | 出现次数 | 活跃天数 | 天覆盖率 | 首次出现 | 末次出现 |
|--------|------|------|----------|----------|----------|----------|----------|----------|
| ESB_RESTFUL_EMPTY | ESB/ERP 接口配置疑似缺失 | 配置 | 中 | 435237 | 74 | 74/74 | 2026-06-01 04:02:01.8310 | 2026-10-10 07:46:31.8479 |
| LOAD_LOT_INFO_FAIL | 工单批次信息查询失败(prod) | 工单查询 | 待判定 | 167693 | 74 | 74/74 | 2026-06-01 04:01:47.0106 | 2026-10-10 07:50:16.9833 |
| UNCLASSIFIED | 未归类 | 其它 | 待判定 | 11454 | 73 | 73/74 | - | - |
| SESSION_INVALID | 会话(Session)校验失败 | 会话 | 待判定 | 8096 | 74 | 74/74 | 2026-06-01 04:23:53.1381 | 2026-10-10 07:47:46.8734 |
| SUBOP_INFO_MISSING | 子作业/作业站基础资料缺失 | 工单查询 | 中 | 1361 | 60 | 60/74 | 2026-07-15 21:15:25.5513 | 2026-10-10 07:11:40.3593 |
| PRIMARY_KEY_CONFLICT | 数据库主键冲突 | 数据库 | 高 | 1304 | 68 | 68/74 | 2026-07-02 18:48:04.7183 | 2026-10-10 07:07:37.3543 |
| DB_TIMEOUT | 数据库执行超时 | 数据库 | 高 | 132 | 3 | 3/74 | 2026-07-09 18:14:21.7885 | 2026-09-17 16:59:36.2548 |
| ALREADY_CLOCKED_IN | 重复上工拦截 | 业务校验 | 待判定 | 84 | 12 | 12/74 | 2026-07-24 10:37:22.0746 | 2026-10-10 02:48:51.3660 |

## 按模块/方法统计（Top 10）

| 模块.方法 | 出现次数 |
|-----------|----------|
| ServicesCUS.Module_CUS.plot_check_out_process_C | 270713 |
| ServicesCUS.Module_CUS.plot_info_get_c | 170156 |
| ServicesSTD.Module_WIP.warehouse_plot_info_get | 164677 |
| ServicesSTD.Module_MSG.notification_info_get | 3512 |
| ServicesSTD.Module_WIP.usr_report_group_process | 2193 |
| ServicesSTD.Module_SYS.user_information_get | 2152 |
| ServicesSTD.Module_WIP.sub_op_info_get | 1158 |
| ServicesSTD.Module_WIP.runcard_pdf_get | 1052 |
| ServicesSTD.Module_WIP.subop_report_process | 901 |
| ServicesCUS.Module_CUS.plot_check_in_process_m | 817 |

## 事件聚类（可疑程度标注）

| 聚类ID | 规则 | 聚类大小 | 可信度 | 聚类类型 | 独立事件数 | 观测次数 | 观测时长(h) | 首次出现 | 末次出现 | 依据 | 根因状态 |
|--------|------|----------|--------|----------|------------|----------|-------------|----------|----------|------|----------|
| LOAD_LOT_INFO_FAIL#[plot_info_get.plot_info_get_utility.load_lot_info]prod:1| | LOAD_LOT_INFO_FAIL | 167693 | LOW | interval | ? | 167693 | 3147.81 | 2026-06-01 04:01:47.0106 | 2026-10-10 07:50:16.9833 | 特征一致但时间跨度 11332110s，超出邻近窗口 (300000ms) | UNVERIFIED |
| ESB_RESTFUL_EMPTY#url1 | ESB_RESTFUL_EMPTY | 145079 | LOW | interval | ? | 145079 | 3147.74 | 2026-06-01 04:02:01.8310 | 2026-10-10 07:46:31.8479 | 特征一致但时间跨度 11331870s，超出邻近窗口 (300000ms) | UNVERIFIED |
| ESB_RESTFUL_EMPTY#url2 | ESB_RESTFUL_EMPTY | 145079 | LOW | interval | ? | 145079 | 3147.74 | 2026-06-01 04:02:01.8310 | 2026-10-10 07:46:31.8479 | 特征一致但时间跨度 11331870s，超出邻近窗口 (300000ms) | UNVERIFIED |
| ESB_RESTFUL_EMPTY#url3 | ESB_RESTFUL_EMPTY | 145079 | LOW | interval | ? | 145079 | 3147.74 | 2026-06-01 04:02:01.8310 | 2026-10-10 07:46:31.8479 | 特征一致但时间跨度 11331870s，超出邻近窗口 (300000ms) | UNVERIFIED |
| SESSION_INVALID#登入识别(Session)错误，请重新登入 在 sMES_Base.service.BaseService.ValidateSession() | SESSION_INVALID | 8096 | LOW | interval | ? | 8096 | 3147.40 | 2026-06-01 04:23:53.1381 | 2026-10-10 07:47:46.8734 | 特征一致但时间跨度 11330634s，超出邻近窗口 (300000ms) | UNVERIFIED |
| UNCLASSIFIED#[common_print.common_print_utility.GetSelfRunCardData]runcrad_detail_check：True| | UNCLASSIFIED | 1045 | LOW | unknown | ? | 1045 | 2378.21 | 2026-07-02 15:49:38.2810 | 2026-10-09 18:02:16.6085 | 特征一致但时间跨度 8561558s，超出邻近窗口 (300000ms) | UNVERIFIED |
| UNCLASSIFIED#Module_ACC.tblwiplotstate查无资料 在 acc_life_check_process.acc_life_check_process_utility.acc_life_check(RequestContent content, Boolean checkFlag, Boolean checkFlag1) | UNCLASSIFIED | 721 | LOW | unknown | ? | 721 | 2385.63 | 2026-07-02 16:49:24.7590 | 2026-10-10 02:27:04.0338 | 特征一致但时间跨度 8588259s，超出邻近窗口 (300000ms) | UNVERIFIED |
| UNCLASSIFIED#生产批号为必要输入栏位，不可空白 | UNCLASSIFIED | 460 | LOW | unknown | ? | 460 | 1775.52 | 2026-07-15 14:15:53.2107 | 2026-09-27 13:47:11.5011 | 特征一致但时间跨度 6391878s，超出邻近窗口 (300000ms) | UNVERIFIED |
| UNCLASSIFIED#当前条码不存在ESB！ 在 CUS_Mobile_Material.CUS_Mobile_Material_utility.get_material_detail(REQ_CUS_Mobile_Material content) | UNCLASSIFIED | 334 | LOW | unknown | ? | 334 | 2362.17 | 2026-07-03 09:15:34.5646 | 2026-10-09 19:26:00.6105 | 特征一致但时间跨度 8503826s，超出邻近窗口 (300000ms) | UNVERIFIED |
| UNCLASSIFIED#Module_SYS.IcNo为必要输入栏位，不可空白 | UNCLASSIFIED | 286 | LOW | unknown | ? | 286 | 2361.16 | 2026-07-03 07:52:30.8423 | 2026-10-09 17:02:09.6025 | 特征一致但时间跨度 8500179s，超出邻近窗口 (300000ms) | UNVERIFIED |
| UNCLASSIFIED#Module_CUS.plot_no为必要输入栏位，不可空白 | UNCLASSIFIED | 258 | LOW | unknown | ? | 258 | 2376.38 | 2026-07-02 15:52:19.2255 | 2026-10-09 16:14:54.0035 | 特征一致但时间跨度 8554955s，超出邻近窗口 (300000ms) | UNVERIFIED |
| UNCLASSIFIED#客户端框架版本[6.2.2.2026041401] 在 sMES_Base.service.BaseService.ValidateVersion() | UNCLASSIFIED | 236 | LOW | unknown | ? | 236 | 1628.22 | 2026-07-02 18:53:02.1110 | 2026-09-08 15:06:27.3995 | 特征一致但时间跨度 5861605s，超出邻近窗口 (300000ms) | UNVERIFIED |
| UNCLASSIFIED#客户端模组版本[system][6.2.2.2025032103]客户端模组版本[moduleMSG][6.2.2.2025032103]客户端模组版本[moduleMobile][6.2.2.2026081801]客户端模组版本[moduleMobileOPM][6.2.2.2025032103] 在 sMES_Base.service.BaseService.ValidateVersion() | UNCLASSIFIED | 202 | LOW | unknown | ? | 202 | 958.26 | 2026-08-30 15:22:11.0786 | 2026-10-09 13:37:46.7061 | 特征一致但时间跨度 3449736s，超出邻近窗口 (300000ms) | UNVERIFIED |
| UNCLASSIFIED#Module_WIP.CONCURRENCY_ERROR 在 Module_EQP.Module_EQP_utility.EditEquipmentState(String machine_no) | UNCLASSIFIED | 179 | LOW | unknown | ? | 179 | 2387.32 | 2026-07-02 15:33:40.4686 | 2026-10-10 02:53:07.8434 | 特征一致但时间跨度 8594367s，超出邻近窗口 (300000ms) | UNVERIFIED |
| UNCLASSIFIED#客户端框架版本[6.2.2.2026041402] 在 sMES_Base.service.BaseService.ValidateVersion() | UNCLASSIFIED | 149 | LOW | unknown | ? | 149 | 215.53 | 2026-09-07 16:15:19.6500 | 2026-09-16 15:47:22.5947 | 特征一致但时间跨度 775923s，超出邻近窗口 (300000ms) | UNVERIFIED |
| UNCLASSIFIED#客户端模组版本[moduleMobileCustomer][6.2.2.2026071401(1)] 在 sMES_Base.service.BaseService.ValidateVersion() | UNCLASSIFIED | 147 | LOW | unknown | ? | 147 | 18.63 | 2026-07-14 15:21:33.3843 | 2026-07-15 09:59:36.0297 | 特征一致但时间跨度 67083s，超出邻近窗口 (300000ms) | UNVERIFIED |
| UNCLASSIFIED#尚未设定点检资讯 在 machine_checklist_get.machine_checklist_get_utility.GetMachineChecklist(REQ_machine_checklist_get content) | UNCLASSIFIED | 144 | LOW | unknown | ? | 144 | 2317.03 | 2026-07-03 09:33:10.3863 | 2026-10-07 22:34:44.9177 | 特征一致但时间跨度 8341295s，超出邻近窗口 (300000ms) | UNVERIFIED |
| UNCLASSIFIED#客户端模组版本[system][6.2.2.2025032103]客户端模组版本[moduleMSG][6.2.2.2025032103]客户端模组版本[moduleMobile][6.2.2.2025070201]客户端模组版本[moduleMobileOPM][6.2.2.2025032103] 在 sMES_Base.service.BaseService.ValidateVersion() | UNCLASSIFIED | 137 | LOW | unknown | ? | 137 | 688.21 | 2026-07-02 17:41:57.2183 | 2026-07-31 09:54:44.6674 | 特征一致但时间跨度 2477567s，超出邻近窗口 (300000ms) | UNVERIFIED |
| SUBOP_INFO_MISSING#当前选择非同一工单 在 sub_op_info_get_C.sub_op_info_get_utility.GetSubOPInfo(REQ_sub_op_info_get content) | SUBOP_INFO_MISSING | 135 | LOW | unknown | ? | 135 | 278.48 | 2026-09-28 16:42:36.6042 | 2026-10-10 07:11:40.3593 | 特征一致但时间跨度 1002544s，超出邻近窗口 (300000ms) | UNVERIFIED |
| UNCLASSIFIED#客户端模组版本[moduleMobileCustomer][6.2.2.2026072201] 在 sMES_Base.service.BaseService.ValidateVersion() | UNCLASSIFIED | 115 | LOW | unknown | ? | 115 | 27.53 | 2026-07-22 15:20:59.1360 | 2026-07-23 18:52:45.3814 | 特征一致但时间跨度 99106s，超出邻近窗口 (300000ms) | UNVERIFIED |

  > 说明：可信度 HIGH 表示有共享业务标识（如 SID、MO 号）；MEDIUM 表示特征一致且时间接近但无业务标识；LOW 表示仅部分特征相似或时间跨过大。
  > 聚类类型：point=离散事件（可数）、interval=持续观测区间（同一异常状态被反复观测）、unknown=无法确定。

## 警告信息

### 解析不完整记录（3）
- ..\..\delivery\inbox\Logs\ERROR_2026-09-08-14.log:L148 partial 预览: 2026-09-08 14:17:31.6165|ERROR[185]无法载入服务 []|无法载入服务 []    在 sMES_Base.Methods.Providers.ServiceProvider.GetServiceClass(ServiceInfo _ServiceInfo)
   在 sMES_Base.Methods.Providers.ServiceProvider.LoadS
- ..\..\delivery\inbox\Logs\ERROR_2026-09-08-14.log:L152 partial 预览: 2026-09-08 14:17:34.5931|ERROR[200]无法载入服务 []|无法载入服务 []    在 sMES_Base.Methods.Providers.ServiceProvider.GetServiceClass(ServiceInfo _ServiceInfo)
   在 sMES_Base.Methods.Providers.ServiceProvider.LoadS
- ..\..\delivery\inbox\Logs\ERROR_2026-09-08-14.log:L156 partial 预览: 2026-09-08 14:17:34.7863|ERROR[17]无法载入服务 []|无法载入服务 []    在 sMES_Base.Methods.Providers.ServiceProvider.GetServiceClass(ServiceInfo _ServiceInfo)
   在 sMES_Base.Methods.Providers.ServiceProvider.LoadSe

