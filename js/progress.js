// 全局游戏进度：localStorage 持久化 + 关卡卡片数据
// 对应原 src/composables/useGameProgress.js

const STORAGE_KEY = "truth-magnifier-standalone-progress";

// 经典脚本：资源路径相对于站点根目录（所有 HTML 页面均位于根目录）
const game1TitleImg = "assets/common/game1_title.png";
const game2TitleImg = "assets/common/game2_title.png";
const game3TitleImg = "assets/common/game3_title.png";
const game4TitleImg = "assets/common/game4_title.png";

function defaultGames() {
  return [
    {
      id: "game1",
      title: "家庭保卫战",
      icon: "",
      time: "3 分钟",
      level: 2,
      titleImg: game1TitleImg,
      iconImg: "",
      desc: "今天是周末，你正准备睡个懒觉，突然手机狂震，家族群里消息像连珠炮一样弹出来......",
      status: "active",
      tags: ["AI图片识别", "钓鱼网站辨认", "共享屏幕诈骗"],
      cards: [
        {
          title: "视频通话中让对方做连贯转头或遮脸动作，AI换脸容易“露馅”",
          content:
            "当视频中对方提出转账、借钱等敏感要求时，可请对方做一个连贯的转头动作，或用手掌完全遮住脸再快速移开。当前AI技术在模拟面部遮挡和光影变化时，容易出现卡顿、模糊或扭曲。",
          source: "公安部网安局微信公众号",
          link: "https://app.xinhuanet.com/news/article.html?articleId=5ea31ee9b6d45a0464529452d1d1d378",
        },
        {
          title: "国家反诈中心App已上线“AI内容鉴定”功能，可直接检测伪造痕迹",
          content:
            "用户可上传图片、视频、音频或文本，检测是否含AI生成痕迹。记者实测中，多张疑似AI伪造的售后图均被系统判定为“含AI生成痕迹”，而真实拍摄的照片则未检出合成痕迹。",
          source: "央视新闻微信公众号",
          link: "https://piyao.org.cn/20260518/260e0a7abe0b47b782863e5b72ba872b/c.html",
        },
        {
          title: "政府官方网站后缀通常为“gov.cn”，异常后缀需警惕",
          content:
            "仿冒政府部门的钓鱼网站常使用“com”“net”等后缀混淆视听。凡是涉及补贴申领、缴费等事项，先看域名后缀是否为gov.cn，非官方后缀的链接一律不点。",
          source: "人民日报",
          link: "https://py.zjol.com.cn/pyxw/202509/t20250917_31235953.shtml",
        },
        {
          title: "钓鱼网站的域名与官网“高度相似”，细微差异是关键破绽",
          content:
            "钓鱼网站的域名往往与官方网站极为相似，仅在个别字母上做手脚。例如仿冒“youdao.com”的钓鱼网站，域名后面多了一个字母“u”。专家提醒，输入个人信息前务必逐字核对域名。",
          source: "央视新闻",
          link: "https://news.cctv.com/2026/01/08/ARTICrF4lQzYfzNO3BNOPPmP260107.shtml",
        },
        {
          title: "共享屏幕的本质是“实时直播”你的手机操作，验证码会被同步看到",
          content:
            "屏幕共享功能会将你手机上的所有操作实时传输给对方，包括你输入的银行卡号、密码和短信验证码。骗子诱导开启共享屏幕，目的就是“实时监控”这些信息并盗刷资金。",
          source: "人民日报",
          link: "https://www.news.cn/politics/20250408/7b4f75c625c5452db7b7b4672fed14be/c.html",
        },
        {
          title: "凡是提到会议号、屏幕共享、远程控制的，都是诈骗",
          content:
            "公安部网安局将“屏幕共享”列为20个防诈关键词之一。骗子常以“取消自动扣费”“航班退改签理赔”“提升信用卡额度”等话术，诱导下载会议类App并开启屏幕共享，随后窃取支付信息。",
          source: "中华人民共和国公安部",
          link: "https://www.mps.gov.cn/n2254098/n4904352/c10114438/content.html",
        },
        {
          title: "一旦已经开始共享屏幕，立即关机、拔掉电话卡，到就近派出所报警",
          content:
            "共享屏幕正在进行时，骗子可能已经看到了部分信息甚至正在远程操控。警方提示的紧急处置方式是：立刻关机、拔掉电话卡，中断连接，并到就近派出所报警，不要继续与对方周旋。",
          source: "新华社",
          link: "https://m.gmw.cn/2025-12/14/content_1304263569.htm",
        },
        {
          title: "正规平台客服不会要求下载不明软件或开启屏幕共享",
          content:
            "任何自称客服、以“取消会员”“处理扣费”为由要求下载陌生App并开启屏幕共享的，都是诈骗前奏。应用市场搜索不到的“会议”类App，尤其需要警惕。",
          source: "中国互联网联合辟谣平台",
          link: "https://weda.wuhu.gov.cn/xwzx/mtjj/18471422.html",
        },
      ],
    },
    {
      id: "game2",
      title: "真假张阿姨",
      icon: "",
      time: "5 分钟",
      level: 4,
      titleImg: game2TitleImg,
      iconImg: "",
      desc: "本是家长里短的小区业主群，藏着冒充张阿姨的骗子，虚假推文藏着钓鱼陷阱，快来帮妈妈识破骗局！",
      status: "active",
      tags: ["隐私防护", "钓鱼公众号"],
      cards: [
        {
          title: "公众号要查看认证标识与主体",
          content:
            "官方公众号有明确的“认证”标识，标注认证机构名称；高仿号多无认证，或认证主体与名称不符，为个人或非关联主体。",
          source: "中国互联网联合辟谣平台",
          link: "http://www.piyao.org.cn/2019-08/12/c_1210238995.htm",
        },
        {
          title: "公众号要核对主体全称是否一致",
          content:
            "官方公众号的主体名称与机构全称完全一致，如“XX市公安局”的主体就是“XX市公安局”。高仿号的主体多为个人、个体工商户或无关企业，名称与主体严重脱节。",
          source: "杭州网警微信公众号",
          link: "http://mp.weixin.qq.com/s?__biz=MzA3NDQ1NDMyMg==&mid=2652854992&idx=2&sn=f281590bbb1fdb9e8d569cdd31d9e7ba",
        },
        {
          title: "公众号要查看运营历史是否异常",
          content:
            "官方公众号内容更新规律、有官方公告或声明；高仿号多为短期运营，内容杂乱、无正规公告，或近期突然新增“业务办理”类菜单，这是典型的钓鱼信号。",
          source: "杭州网警微信公众号",
          link: "http://mp.weixin.qq.com/s?__biz=MzA3NDQ1NDMyMg==&mid=2652854992&idx=2&sn=f281590bbb1fdb9e8d569cdd31d9e7ba",
        },
        {
          title: "不透露敏感信息、不点陌生链接、不向私人账户转账",
          content:
            "任何公众号都不会索要银行卡密码、短信验证码或支付密码；官方服务不会通过外链跳转办理业务；官方业务没有“先交钱再办”的规则，私人账户收款全是诈骗。",
          source: "杭州网警微信公众号",
          link: "http://mp.weixin.qq.com/s?__biz=MzA3NDQ1NDMyMg==&mid=2652854992&idx=2&sn=f281590bbb1fdb9e8d569cdd31d9e7ba",
        },
        {
          title: "办理重要业务，绕开公众号推送，走官网或官方App",
          content:
            "政务、金融、售后等业务，务必通过机构官方网站、官方App或官方客服电话核实，不依赖公众号推送的链接或二维码。关注官方账号时，应从官网或官方媒体公布的入口进入，避免直接搜索关注陌生账号。",
          source: "杭州网警微信公众号",
          link: "http://mp.weixin.qq.com/s?__biz=MzA3NDQ1NDMyMg==&mid=2652854992&idx=2&sn=f281590bbb1fdb9e8d569cdd31d9e7ba",
        },
        {
          title: "骗子会“潜入”你已有的群聊，观察关系后再下手",
          content:
            "诈骗分子不仅会拉你进假群，还会直接潜入你所在的工作群、家长群，先观察人员关系和聊天习惯，再挑选时机冒充领导或老师发出转账指令。",
          source: "张家界公安",
          link: "https://m.gmw.cn/2025-07/24/content_1304092109.htm",
        },
        {
          title: "群里的“熟人”不一定是熟人",
          content:
            "深度伪造视频和音频可以制造“眼见为实”的假象。即便视频通话中看到了“本人”，只要对方提出转账或索要敏感信息，仍须通过另一条可靠渠道（如拨打手机、当面）二次确认。",
          source: "人民日报",
          link: "https://m.gmw.cn/2025-08/25/content_1304122819.htm#1",
        },
        {
          title: "发现可疑账号，立即截图、踢出、报警",
          content:
            "一旦在群内发现冒充老师或领导的可疑账号，应立即截图留存证据，将账号踢出群聊，并拨打110报警。不要因为“可能是误会”而拖延处置。",
          source: "光明网",
          link: "https://m.gmw.cn/toutiao/2026-08/20/content_1304551267.htm#1",
        },
      ],
    },
    {
      id: "game3",
      title: "神奇理疗仪",
      icon: "",
      time: "5 分钟",
      level: 3,
      titleImg: game3TitleImg,
      iconImg: "",
      desc: "你是幸福银发大学的志愿者，某天，微信群里的刘姨转发了“量子暗物质太赫兹理疗仪”的爆款文章，大家被“照一照，高血压糖尿病全跑掉”的神奇理疗仪所吸引，兴致勃勃准备团购......",
      status: "active",
      tags: ["公众号识别", "养生骗局", "专利、器械号"],
      cards: [
        {
          title: "量子不是可以“注入”水杯或身体的实物粒子，而是物理量离散变化的最小单元",
          content:
            "“量子”源自拉丁语 quantus（多少），指能量等物理量只能以最小单位整数倍变化，光子、电子等微观粒子表现出量子特征。它并非某种可“注入”日用品的神秘能量。",
          source: "中国互联网联合辟谣平台",
          link: "https://www.piyao.org.cn/20260324/15d7feba7aa849c5b9fc07a917c203a0/c.html",
        },
        {
          title: "量子效应只在极端苛刻的实验室条件下才能观测，普通环境瞬间“退相干”",
          content:
            "维持量子态需要接近绝对零度、超高真空或精密激光操控，一旦离开这些条件，量子态会瞬间“退相干”。宏观日常环境中根本无法稳定存在可作用于人体的量子效应。",
          source: "中国互联网联合辟谣平台",
          link: "https://www.piyao.org.cn/20260324/15d7feba7aa849c5b9fc07a917c203a0/c.html",
        },
        {
          title: "潘建伟、郭光灿等科学家明确表示：量子力学目前没有任何民用养生或医疗应用",
          content:
            "市场上所有打着“量子”旗号的水杯、手环、床垫、鞋垫等日常用品，“全是彻头彻尾的伪科学”。真正的量子技术（通信、计算）仍处于实验室阶段，单套设备价值数十万至上千万元，不可能做成几十元的消费品。",
          source: "中国互联网联合辟谣平台",
          link: "https://www.piyao.org.cn/20260409/3646e1e089fb4b63a0fb067fb87229fb/c.html",
        },
        {
          title: "量子骗局的常见“科学包装”手法——术语嫁接、权威造假、案例虚构",
          content:
            "把“量子”与“能量”“共振”“磁场”强行拼接；伪造“国际量子协会认证”“高校合作证明”，甚至请演员扮“量子专家”；编造“某患者用量子产品康复”的故事，却拿不出病历或第三方医学验证。",
          source: "科技日报",
          link: "https://www.news.cn/tech/20251125/8afa0ff437bf4151ba8bc1a0c49dd8ed/c.html",
        },
        {
          title: "识别量子骗局的关键一问：有没有可验证的量化疗效指标？",
          content:
            "科学结论需要可测量数据支撑。若商家只用“调理”“改善”“能量调节”等模糊表述，说不出效果如何量化、如何体现在体检指标上，就是虚假宣传。",
          source: "中国互联网联合辟谣平台",
          link: "https://www.piyao.org.cn/20260324/15d7feba7aa849c5b9fc07a917c203a0/c.html",
        },
        {
          title: "防骗“三不”原则——不轻信、不侥幸、不转钱",
          content:
            "不轻信空谈“量子”“能量”即可治病的宣传；不存“不药而愈”的侥幸；凡要求高额付费、转账入会、拉人头返利的，坚决拒绝，涉及转账立即报警。",
          source: "中国互联网联合辟谣平台",
          link: "https://www.piyao.org.cn/20260409/3646e1e089fb4b63a0fb067fb87229fb/c.html",
        },
        {
          title: "凡宣称“100%有效”“包治百病”“永不复发”的，基本是骗局",
          content:
            "科学结论有边界、有概率，不会给出绝对化承诺。中央网信办“清朗”专项行动明确将“冒用专业身份传播伪科学”列为整治重点，提示公众对绝对化话术保持警觉。",
          source: "新华网",
          link: "https://www.news.cn/government/20261113/83043d82807a406d8946fefec1733dce/c.html",
        },
        {
          title: "骗子虚构“专家”“理事”身份为治疗仪站台，目的不是看病，而是推销",
          content:
            "北京平谷区市场监管局查处的案件中，商家谎称治疗仪为“军民融合”产品，虚构“专家”“理事”身份，利用与“军官”的合影误导消费者，宣传“能治百病”，却无法提供任何证明材料。",
          source: "北京市平谷区市场监管局",
          link: "https://m.cqn.com.cn/zj/content/2025-07/07/content_9113513.htm",
        },
        {
          title: "法律红线：医疗器械广告禁止利用专家、患者名义作推荐、证明",
          content:
            "《广告法》明确规定，医疗、药品、医疗器械广告不得含有表示功效、安全性的断言或保证，禁止利用专家、患者名义作推荐。《医疗器械监督管理条例》也要求广告真实、合法，不得虚假、夸大、误导。",
          source: "中国消费网",
          link: "https://finance.sina.cn/2025-02-28/detail-inemyxcp7171279.d.html?from=wap#1",
        },
        {
          title: "遇到“专家研制”治疗仪，第一步不是信头衔，而是查它有没有“械注”或“械备”号",
          content:
            "如果产品包装上只有“某某专利”“专家研制”“进口认证”等模糊标识，却找不到医疗器械注册证编号或备案编号，大概率不是合法合规的医疗器械，一律不要购买。",
          source: "福建省药品科普与监管数据中心",
          link: "https://yjj.scjgj.fujian.gov.cn/ztzl/kpzl/qgaqyyy/202610/t20261028_7241615.htm",
        },
        {
          title: "医疗器械注册证（“械注”）或备案凭证（“械备”）是产品的合法上市“门票”",
          content:
            "“械注”对应第二、三类医疗器械，“械备”对应第一类。它证明产品经药监部门审查，符合安全有效要求，允许在市场上合法销售。没有“械注/械备”号的产品，不是合法医疗器械。",
          source: "福建省药品科普与监管数据中心",
          link: "https://yjj.scjgj.fujian.gov.cn/ztzl/kpzl/qgaqyyy/202610/t20261028_7241615.htm",
        },
        {
          title: "警惕用“外观专利”“P图专利”冒充“技术专利”和“疗效证明”",
          content:
            "科普中国文章提醒：宣传材料中的专利可能只是外观专利，不涉及核心功能；检测报告可能只检测了电气安全指标，而非实际疗效。专利文件还可以被P图造假，查一查编号就能核实。",
          source: "科普中国",
          link: "https://cloud.kepuchina.cn/h5/detail?id=7367598391091871744#1",
        },
        {
          title: "只有“专利号”或“黑科技”名头，却查不到“器械号”，是虚假宣传的高危信号",
          content:
            "光明网报道中，专家指出部分“入睡神器”自称“德国黑科技”“日本黑科技”，但“在主流市场上无法查询到专利号，也无法查询到器械号或者药械号的审批号码”，正规治疗则具备医疗器械证书和注册证。",
          source: "光明网",
          link: "https://health.gmw.cn/2026-10/12/content_39073682.htm#1",
        },
        {
          title: "查询器械号真伪的唯一官方入口是国家药监局官网，不要点弹窗或短视频里的跳转链接",
          content:
            "登录 www.nmpa.gov.cn，进入“医疗器械查询”，输入注册证编号或产品名称即可核对。官方特别提醒：不要直接点短视频或购物弹窗里的跳转页面，那些可能是仿冒网站，务必手动输入官方网址。",
          source: "南昌市市场监管局",
          link: "https://sgj.nc.gov.cn/ncsgj/rdxw/202411/4484f02fbce442b0a080e46555532eb8.shtml",
        },
        {
          title: "中国专利分为三种类型——发明、实用新型、外观设计",
          content:
            "《专利法》第二条明确，发明创造指发明、实用新型和外观设计。三者保护的客体不同：发明保护技术方案，实用新型保护产品形状构造，外观设计保护产品的外观设计。",
          source: "国家知识产权局",
          link: "https://www.cnipa.gov.cn/",
        },
      ],
    },
    {
      id: "game4",
      title: "邻里节风波",
      icon: "",
      time: "4 分钟",
      level: 3,
      titleImg: game4TitleImg,
      iconImg: "",
      desc: "梧桐里社区要办一场邻里节。糖水摊、烧烤摊、水果摊、广场舞表演队都摩拳擦掌，准备大显身手。你本来只是被拉进群帮忙统计桌椅，结果群消息越来越离谱......",
      status: "active",
      tags: ["健康谣言识别", "假政策识别", "气象预警核查"],
      cards: [
        {
          title: "信源模糊或伪造，是伪科普的第一破绽",
          content: "谣言常不注明文献数据来源，用“国外研究”“专家发现”含糊带过，甚至虚构机构或专家名字。看到这类信息，先查信息来源是否可追溯、可核实。",
          source: "中国互联网联合辟谣平台",
          link: "https://www.piyao.org.cn/20250509/84c7993ed0c747dba2717ed77bc63530/c.html#1",
        },
        {
          title: "“恐惧营销”标题是健康谣言最常用的钩子",
          content: "用“致癌”“有毒”“千万别吃”等标题抓眼球，利用恐惧心理驱动转发。真正严谨的科普会呈现证据和不确定性，而不是用惊悚结论替代论证。",
          source: "人民日报",
          link: "https://finance.people.com.cn/n1/2025/1220/c1004-40628422.html",
        },
        {
          title: "假红头文件常有“格式硬伤”，肉眼可辨",
          content: "国家安全部披露的伪造文件中，存在行文不符合公文格式、段落未对齐、字体不统一等“一眼假”漏洞。骗子参照模板粗制滥造，细节经不起细看。",
          source: "中国互联网联合辟谣平台",
          link: "https://www.piyao.org.cn/20250516/dac5afdefbd543d9850643dab47ceeaf/c.html#1",
        },
        {
          title: "气象预报实行统一发布制度，个人和自媒体无权发布",
          content: "《气象法》规定，公众气象预报和灾害性天气警报只能由各级气象主管机构所属气象台站向社会发布。微信群、朋友圈里流传的“气象台内部消息”“紧急通报”，发布主体本身就不合法。",
          source: "央视新闻",
          link: "https://content-static.cctvnews.cctv.com/snow-book/index.html?item_id=6514707145010980625",
        },
        {
          title: "手机天气APP的数据异常，不等于真实天气预报",
          content: "iPhone自带天气App曾出现多地-32℃的异常数据，经中国气象局官网和中国天气网核实，相关地区实际气温正常。APP的数据源可能出错，以气象部门官方平台为准。",
          source: "中国互联网联合辟谣平台",
          link: "https://www.piyao.org.cn/20261104/13f1d950a96942bc903ba327486b4f5c/c.html",
        },
        {
          title: "AI正在被用于批量制造气象谣言，画面越“震撼”越要警惕",
          content: "台风“巴威”的谣言视频东拼西凑往年影像和模糊卫星云图，声称风力“18级”，但我国台风风力级别上限为17级以上，且所谓对比台风“威尔逊”根本不存在。AI生成内容降低了造谣成本，视频画面不能作为“有图有真相”的依据。",
          source: "中国互联网联合辟谣平台",
          link: "https://piyao.org.cn/20260707/0e2c13d948f14b51b7b73a724ef2a565/c.html",
        },
        {
          title: "辨别气象谣言“三招”：看时间地点数据是否模糊矛盾，查官方平台比对",
          content: "虚假气象信息往往在时间、地点、数据上存在模糊、夸大或矛盾。存疑时可通过中国气象局官网、中国天气网，或中国互联网联合辟谣平台的一键查证功能提交比对。",
          source: "央视新闻",
          link: "https://content-static.cctvnews.cctv.com/snow-book/index.html?item_id=6514707145010980625",
        },
      ],
    },
    {
      id: "game5",
      title: "敬请期待...",
      icon: "🔒",
      time: "",
      titleImg: "",
      iconImg: "",
      comingSoon: true,
      desc: "更多精彩的信息素养挑战正在加紧开发中，\n感谢您的关注！",
      status: "locked",
      tags: [],
      cards: [],
    },
  ];
}

function getGames() {
  const defaults = defaultGames();
  const savedStr = localStorage.getItem(STORAGE_KEY);
  let games = defaults;

  if (savedStr) {
    try {
      const savedGames = JSON.parse(savedStr);
      games = defaults.map((newGame) => {
        const old = savedGames.find((g) => g.id === newGame.id);
        if (!old) return newGame;
        // 已正式上线的关卡不再沿用旧存档里的 locked（原“敬请期待”占位状态）
        if (!newGame.comingSoon && old.status === "locked") return newGame;
        return { ...newGame, status: old.status };
      });
    } catch (error) {
      games = defaults;
    }
  }

  // 所有“敬请期待”的游戏都强制为 locked 状态
  games.forEach((game) => {
    if (game.comingSoon) game.status = "locked";
  });

  return games;
}

function saveGames(games) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(games));
}

function completeLevel(index) {
  const games = getGames();
  games[index].status = "completed";
  const nextIndex = index + 1;
  if (nextIndex < games.length) {
    const nextGame = games[nextIndex];
    // 如果下一个游戏是“敬请期待”，则不自动解锁
    if (!nextGame.comingSoon) nextGame.status = "active";
  }
  saveGames(games);
}
