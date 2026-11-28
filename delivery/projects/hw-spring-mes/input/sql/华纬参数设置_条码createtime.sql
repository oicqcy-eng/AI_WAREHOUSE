declare @Application bigint
declare @CreatedBy nvarchar(20)
declare @ID bigint
 
--设置应用的ID
set @Application=3017
--设置创建名称
set @CreatedBy ='admin'
--预置参数的初始ID(年月日时分秒+01纯数字)
set @ID= CAST( CONVERT(varchar(100), GETDATE(), 112)+ replace (CONVERT(varchar(100), GETDATE(), 108),':','')+ '02' 

as bigint)

--条码拆分不修改createtime
if (not exists (select 1 from Base_Profile where Code = 'U9CBarCode_createtime_fixed'))
begin

insert into Base_Profile(ID, CreatedOn, CreatedBy, ModifiedOn,ModifiedBy,
ProfileValueType,SubTypeName,DefaultValue,Code,[Application],ControlScope,SensitiveType ,ReferenceID,Hidden)
values(1002504031550022,getdate(),'bar',null,null,3,null,'True','U9CBarCode_createtime_fixed',@Application,1,4,null,1);

insert into Base_Profile_Trl(ID,SysMLFlag,ProfileGroup,Name,Description)
values(1002504031550022,'zh-CN','条码管理','拆码不修改createtime','拆码不修改createtime');

end