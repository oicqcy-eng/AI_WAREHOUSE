/*
select  * from TBLOPBASIS	--作业站基本资料

select * from TBLWIPLOTBASIS where mono = 'MO412182'

select * from tblcuslotlbqty

create table tblcuslotlbqty
(
baselotno nvarchar(20), --生产批号
lableno nvarchar(20),  --标签号
stdqty int,    --自定义标签数量
lableqty int   --标签数
)

select * from TBLPRDPRODUCTBASIS where PRODUCTNO = '0610102500006'  --user_defined20

select * from TBLWIPLOTBASIS where baselotno = 'MO412181-006'

delete from tblcuslotlbqty

alter table TBLPRDPRODUCTBASIS
add stdqty int;
TBLPRDPRODUCTBASIS	产品基本资料

*/




create trigger [dbo].[tgr_TBLWIPLOTBASIS_insert]
on [dbo].[TBLWIPLOTBASIS]
 for insert
as
 declare @lotno varchar(50);             --生产批号
 declare @maxqty int ;                   --最大数量
 declare @productnoinserted varchar(50); --插入数据的产品编号
 declare @createtimeinserted datetime;   --数据插入时间
 declare @bagqty int;                    --当前框数
 declare @countqty int;                  --获取生产批量，当做被除数，用于判断是否尾框
 declare @cusstdqty numeric(12, 4);      --自定义单框数量
 declare @isqtystd int;                  --用于判断生产批数大于自定义单框数量时，尾数框的情况
 declare @maxuintqty int;                --用于存储单次开批的最大框数


 declare c_cursor cursor
 for 
  select BASELOTNO,PRODUCTNO,CREATEDATE from inserted;

  open c_cursor;
  fetch next from c_cursor into @lotno,@productnoinserted,@createtimeinserted;

  while @@FETCH_STATUS = 0

  begin 

	 --0610102500006

	 set @isqtystd = 0 

	 set @bagqty = 0

	 set @maxuintqty = 0

	 --获取产品资料对应的自定义标准批量
	 set @cusstdqty = (select user_defined20 from TBLPRDPRODUCTBASIS where PRODUCTNO = @productnoinserted)

	 --获取生产批数量
	 set @countqty = (
	 select INPUTQTY from TBLWIPLOTBASIS where BASELOTNO = @lotno
	 )

	 if (@countqty <= @cusstdqty)--如果生产批数量小于等于自定义单框数量
	 begin
	 set @bagqty = @bagqty+1     --当前框数+1
	 insert into tblcuslotlbqty values(@lotno,@lotno+'-'+@bagqty,@cusstdqty,@countqty)

	 end


	 while @countqty > @cusstdqty  --当生产批数量大于自定义单框数量，while循环，直到生产批数量小于等于自定义单框数量的尾数框情况
	 begin
	 
	 set @bagqty = @bagqty+1  --当前框数+1
	 set @isqtystd = 1        
	 insert into tblcuslotlbqty values(@lotno,@lotno+'-'+@bagqty,@cusstdqty,@countqty)
	 set @countqty = @countqty-@cusstdqty   --设置生产批数量减去框数

	 end

	 if (@isqtystd = 1)    --处理尾数框的情况
	 begin
	 --设置当前框数
	 set @bagqty = @bagqty+1
	 insert into tblcuslotlbqty values(@lotno,@lotno+'-'+@bagqty,@cusstdqty,@countqty)
	 end 




 fetch next from c_cursor into @lotno,@productnoinserted,@createtimeinserted;    ---多生产批开立时，游标执行下一循环

  end;

  close c_cursor;
  deallocate c_cursor;




