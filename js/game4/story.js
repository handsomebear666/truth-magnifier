// game4 剧本数据（《真相小摊主》第一关 · 邻里节谣言摊）
// 依赖 js/game4/assets.js（先于本文件加载）
// 台词、破绽提示、分支与知识卡片均来自《邻里节风波.docx》

const GAME_STORY = {
  title: "梧桐里邻里节筹备群 (42)",

  // ============================================================
  // 第 0 幕：开场群聊
  // ============================================================
  opening: [
    {
      sender: "马姐",
      avatar: "majie",
      type: "image",
      imageKey: "shiwu",
      action: "inspect",
      caption: "食物相克表",
      delay: 0,
    },
    {
      sender: "马姐",
      avatar: "majie",
      text: "大家快看看！西瓜加牛奶会中毒，隔夜菜一口致癌，凉拌菜一律不能卖！为了邻居们健康，赶紧转！",
      delay: 2000,
    },
    {
      sender: "老周",
      avatar: "laozhou",
      text: "不是吧？我明天准备卖 20 箱西瓜，这下西瓜摊还没开张就先凉了？",
      delay: 4000,
    },
    {
      sender: "刘阿姨",
      avatar: "liuayi",
      text: "我转我转！我广场舞队群里还有30个人，健康最重要！",
      delay: 6000,
    },
    {
      sender: "王叔叔",
      avatar: "wang",
      text: "这个“食品局”是哪个食品局？怎么没写全称？",
      delay: 8000,
    },
  ],
  openingHint: "点击马姐发的图片，放大看看吧~",

  // ============================================================
  // 三关通用：关卡截图 / 破绽 / 作答 / 分支
  // ============================================================
  levels: {
    1: {
      chapter: "第一关 · 识别健康谣言",
      imageKey: "shiwu",
      caption: "食品局紧急提醒",
      hint: "点击马姐发的图片，放大看看吧~",
      warning: "⚠️ 这张“健康提醒”看起来很吓人，但信息不一定靠谱！请找出 3 个不合理的地方。",
      // 截图占位内容：真实图片到位后由 ASSETS.IMAGES.shiwu 自动接管
      mock: {
        title: "食品局紧急提醒：这些食物千万别一起吃！",
        meta: "来源：健康养生精选 · 发布时间：未标注",
        blocks: [
          {
            id: "scare",
            text: "隔夜菜一口致癌\n凉拌菜一律不能吃\n转发给家人，关键时刻能保命",
          },
          {
            id: "source",
            text: "食品局紧急提醒\n来源：健康养生精选\n发布时间：未标注",
          },
          {
            id: "combo",
            text: "西瓜 + 牛奶 = 中毒\n鸡蛋和豆浆同食会伤胃",
          },
        ],
        footer: "为了家人健康，请火速转发！",
      },
      flaws: [
        {
          id: "scare",
          label: "恐吓词和绝对化表达",
          tip: "✅ 找到破绽：健康谣言常使用“致癌、中毒、保命”等恐吓词，并把话说得过于绝对，却不说剂量、条件和科学依据。",
        },
        {
          id: "source",
          label: "发布主体不明",
          tip: "✅ 找到破绽：“食品局”不是明确发布主体，没有写全称、文号、日期和原文链接，不能当成权威通知。",
        },
        {
          id: "combo",
          label: "“食物相克”说法可疑",
          tip: "✅ 找到破绽：把普通食物搭配直接说成“中毒”，缺乏科学证据。健康饮食要看总体搭配、摄入量和个体情况，不能只靠一张表格判断。",
        },
      ],
      foundHint: "证据搜集完毕！请选择你在群里回复马姐的方式。",
      choice: {
        title: "你需要在群里回复马姐，你选择：",
        options: [
          { label: "A. 嘲讽马姐和群友，说大家太容易信养生号", value: "A" },
          { label: "B. 温和说明健康谣言的常见特征，建议查权威科普后再决定", value: "B" },
        ],
      },
      fail: {
        title: "提醒失败",
        text: "健康类谣言往往利用人们的关心和担心传播。辟谣时只嘲讽“别人不懂”，容易让对方觉得被冒犯，反而更不愿意听科普。",
        chat: [
          {
            sender: "我",
            avatar: "me",
            isMe: true,
            extraClass: "fail-msg",
            text: "哈哈哈哈这也太离谱了吧？西瓜加牛奶都信，养生号创始人看了都得感动哭。",
          },
          {
            sender: "马姐",
            avatar: "majie",
            extraClass: "fail-msg",
            text: "你说话怎么这么冲？我只是怕大家吃坏肚子。",
          },
          {
            sender: "刘阿姨",
            avatar: "liuayi",
            extraClass: "fail-msg",
            text: "是啊，提醒归提醒，别这么挖苦人。",
          },
          {
            sender: "阿宁",
            avatar: "aning",
            extraClass: "fail-msg",
            text: "你这样一说，大家反而更不愿意听科普了。",
          },
          {
            sender: "老周",
            avatar: "laozhou",
            extraClass: "fail-msg",
            text: "行吧，我的西瓜摊先不摆了，免得又被人笑。",
          },
        ],
      },
      success: {
        chat: [
          {
            sender: "我",
            avatar: "me",
            isMe: true,
            text: "马姐先别急着让大家下架。这张图有几个疑点：一是用了“中毒、一口致癌、保命”这类恐吓词；二是没写清楚哪个部门发布、没有日期和原文；三是把食物搭配直接说成中毒，缺少科学依据。",
          },
          { sender: "我", avatar: "me", isMe: true, text: "我们先查权威科普，别只凭一张图决定。" },
          {
            sender: "阿宁",
            avatar: "aning",
            text: "对。健康传言要看有没有说剂量和条件。比如隔夜菜风险和保存时间、温度有关，不能简单说“一口致癌”。",
          },
          { sender: "马姐", avatar: "majie", text: "哎呀，我看着挺吓人，就顺手转了。我撤回，等查清楚再说！" },
          { sender: "系统", type: "sys", text: "马姐撤回了一条消息（食物相克图）" },
          { sender: "老周", avatar: "laozhou", text: "我的西瓜摊活过来了！今天的剧情比烧烤还刺激。" },
          { sender: "王叔叔", avatar: "wang", text: "学到了：越吓人的健康提醒，越要慢慢看。" },
          { sender: "提示", type: "sys", text: "✅ 成功拦下健康谣言！" },
        ],
        badge: "健康谣言粉碎机",
        transition: "刚保住西瓜摊，群里又来了一张“街道紧急通知”……",
      },
    },

    2: {
      chapter: "第二关 · 识别假政策通知",
      imageKey: "tongzhi",
      caption: "街道紧急通知",
      hint: "去看看老周发的通知截图吧~",
      warning: "⚠️ 这张通知截图有不少政策类谣言常见特征！请找出 3 个问题。",
      mock: {
        title: "紧急通知",
        meta: "梧邻发〔2024〕第 08 号 · 发布日期：未标注",
        blocks: [
          {
            id: "scope",
            text: "根据上级精神，所有经营主体必须立即缴纳燃气安全押金 300 元，逾期一律停止经营。\n通知里写的是“各固定餐饮门店”，我们这是临时摊位。\n本通知最终解释权归承办方所有。",
          },
          {
            id: "subject",
            text: "本次收费由“梧桐里邻里节临时工作群管理办公室”统一负责。",
          },
          {
            id: "document",
            text: "文件编号：梧邻发〔2024〕第 08 号\n发布日期：未标注\n公章：只露出半个模糊圆章\n官方链接：未标注\n请各摊主回复“已交”并私下联系群主办理。",
          },
        ],
        footer: "（红头截图 · 公章仅露出半个）",
      },
      flaws: [
        {
          id: "subject",
          label: "发布主体不规范",
          tip: "✅ 找到破绽：政策通知的发布主体应当是明确的政府部门或法定机构，不能是“微信群管理办公室”这种模糊名称。",
        },
        {
          id: "document",
          label: "公文要素残缺",
          tip: "✅ 找到破绽：正规公文一般有规范文号、发布日期、完整署名和公章。这里日期缺失、公章模糊，还没有官方原文链接。",
        },
        {
          id: "scope",
          label: "适用范围被偷换",
          tip: "✅ 找到破绽：通知正文说的是“固定餐饮门店”，群里却要求“所有临时摊位”缴费，适用范围被扩大。“最终解释权归承办方”也更像商家话术，不像公文表述。",
        },
      ],
      foundHint: "⚠️ 这可能是假通知！请在群里提醒大家先别交钱。",
      choice: {
        title: "你需要提醒大家暂缓操作，你选择：",
        options: [
          { label: "A. 直接说老周没文化，连假通知都看不出来", value: "A" },
          { label: "B. 指出通知里的公文问题，建议向街道办或社区官方群核实", value: "B" },
        ],
      },
      fail: {
        title: "拦截失败",
        text: "假通知常利用“红头截图”“紧急语气”和“逾期处罚”制造压力。提醒别人时不要只嘲讽，要指出具体疑点。",
        chat: [
          {
            sender: "我",
            avatar: "me",
            isMe: true,
            extraClass: "fail-msg",
            text: "老周你也太容易信了吧？这都能看成真通知？“最终解释权归承办方”都来了，笑死。",
          },
          { sender: "老周", avatar: "laozhou", extraClass: "fail-msg", text: "你说假的就假的？我火都快开了，别耽误我干活。" },
          { sender: "马姐", avatar: "majie", extraClass: "fail-msg", text: "要不还是先交吧，万一真被罚呢？" },
          { sender: "系统", type: "sys", extraClass: "fail-msg", text: "10 分钟后……" },
          {
            sender: "老周",
            avatar: "laozhou",
            extraClass: "fail-msg",
            text: "我刚私聊“群主”转了 300，结果对方让我再交 500 元“加急审核费”，这下真上火了。",
          },
          { sender: "提示", type: "sys", extraClass: "fail-msg", text: "❌ 通知核查失败！" },
        ],
      },
      success: {
        chat: [
          {
            sender: "我",
            avatar: "me",
            isMe: true,
            text: "大家先别交钱！这张通知有明显问题：发布主体不是政府部门，文号、日期、公章都不完整，也没有官方原文链接。而且通知里说的是固定餐饮门店，不是我们临时摊位。我们先去街道办官网或社区官方群核实。",
          },
          { sender: "小陈", avatar: "xiaochen", text: "对，我也没在正式工作群看到。我马上问李科长。" },
          {
            sender: "李科长",
            avatar: "leke",
            text: "我看了，这不是街道发的正式通知。我们只做燃气安全检查，不指定收费，更不会让摊主私下转钱。",
          },
          { sender: "系统", type: "sys", text: "老周撤回了一条消息（假通知截图）" },
          { sender: "马姐", avatar: "majie", text: "吓我一跳，我还以为糖水摊要交“燃气押金”，我的锅都没开火呢。" },
          { sender: "提示", type: "sys", text: "✅ 成功拦下假政策通知！" },
        ],
        badge: "公文要素核查员",
        transition: "刚保住摊位费，刘阿姨又发来一张“内部气象预警”……",
      },
    },

    3: {
      chapter: "第三关 · 识别气象谣言",
      imageKey: "jietu",
      caption: "内部气象预警",
      hint: "点击刘阿姨发的截图，找出 3 处信息陷阱吧~",
      warning: "⚠️ 这条消息里藏着气象类谣言常见套路！请找出 3 个问题。",
      mock: {
        title: "市气象台值班室内部通知",
        meta: "值班室小窗 · 发布时间：明天 08:00 · 预警编号：无",
        blocks: [
          {
            id: "level",
            text: "预警等级：蓝色最高级红色预警。",
          },
          {
            id: "inside",
            text: "这是内部消息，看完请立刻删除，不要外传。",
          },
          {
            id: "time",
            text: "发布人：市气象台值班室小窗\n发布时间：明天 08:00\n预警编号：无",
          },
        ],
        static: "今晚 10 点本市将出现 12 级龙卷风和特大冰雹。\n请各街道立即关闭地铁、超市、菜市场。",
        footer: "内部消息 · 请勿外传",
      },
      // 右侧官方预警查询提示（文档中的核查面板说明）
      reference: {
        title: "官方预警查询提示",
        rows: [
          { label: "查询渠道", text: "市气象局官网、官方政务新媒体、应急广播、正规新闻媒体。" },
          { label: "预警颜色", text: "蓝色、黄色、橙色、红色，通常代表由低到高的预警等级。" },
          { label: "注意事项", text: "正式预警会写清发布单位、发布时间、预警类别、等级和防御指南。" },
        ],
      },
      flaws: [
        {
          id: "inside",
          label: "“内部消息、看完删除”",
          tip: "✅ 找到破绽：公共气象预警需要公开发布，不会只靠私人微信“内部通知”，更不会要求大家看完就删。",
        },
        {
          id: "level",
          label: "预警等级表述混乱",
          tip: "✅ 找到破绽：气象预警通常按蓝色、黄色、橙色、红色表示由低到高的等级。截图把颜色和等级写乱了，可信度很低。",
        },
        {
          id: "time",
          label: "时间、编号、发布主体异常",
          tip: "✅ 找到破绽：正式预警会写明发布时间、预警类别、等级、发布机关和防御指南。这里时间矛盾、没有编号，发布人也不是官方账号。",
        },
      ],
      foundHint: "⚠️ 请立刻提醒大家别慌，先查官方预警！",
      choice: {
        title: "群里已经开始慌了，你必须立刻回复：",
        options: [
          { label: "A. 直接说刘阿姨老了，连气象预警都分不清", value: "A" },
          { label: "B. 说明截图疑点，提醒大家查气象局官网和官方政务号", value: "B" },
        ],
      },
      fail: {
        title: "拦截失败",
        text: "气象类谣言传播快，是因为它和出行、安全、孩子上学等现实安排有关。辟谣时不能只说“假的”，还要说清楚哪里假的、应该去哪里查、以谁发布的为准。",
        chat: [
          {
            sender: "我",
            avatar: "me",
            isMe: true,
            extraClass: "fail-msg",
            text: "刘阿姨你别闹了，这种内部消息你也信？一看就是假预警，真是越急越乱。",
          },
          { sender: "刘阿姨", avatar: "liuayi", extraClass: "fail-msg", text: "我好心提醒大家，你这样说太难听了。" },
          { sender: "马姐", avatar: "majie", extraClass: "fail-msg", text: "那到底取消不取消啊？我已经把桌子都搬回去了。" },
          { sender: "系统", type: "sys", extraClass: "fail-msg", text: "15 分钟后……" },
          {
            sender: "小陈",
            avatar: "xiaochen",
            extraClass: "fail-msg",
            text: "群里已经有人把“邻里节取消”转到业主群了，现在大家都在问。",
          },
          { sender: "提示", type: "sys", extraClass: "fail-msg", text: "❌ 气象辟谣失败！" },
        ],
      },
      success: {
        chat: [
          {
            sender: "我",
            avatar: "me",
            isMe: true,
            text: "大家先别慌！这张截图有几处明显问题：它说“内部消息、看完删除”，但公共气象预警本来就要公开发布；预警颜色和等级写乱了；发布时间是明天，却说今晚的预警，也没有编号和官方发布渠道。我们先查气象局官网、官方公众号和天气预报。",
          },
          {
            sender: "我",
            avatar: "me",
            isMe: true,
            text: "目前没有看到正式预警前，不要转发“邻里节取消”。如果真有强对流天气，以气象局、应急管理部门和官方媒体发布的最新信息为准。",
          },
          {
            sender: "小陈",
            avatar: "xiaochen",
            text: "我查到了，市气象局只发布了雷阵雨和大风蓝色预警，没有 12 级龙卷风，也没有地铁停运通知。",
          },
          { sender: "刘阿姨", avatar: "liuayi", text: "哎呀，我看到“紧急”两个字就手快了。我撤回，还去业主群解释一下！" },
          { sender: "系统", type: "sys", text: "刘阿姨撤回了一条消息（假气象预警截图）" },
          { sender: "老周", avatar: "laozhou", text: "所以我的烧烤炉不用封印，只要加固一下就行？" },
          { sender: "小陈", avatar: "xiaochen", text: "对。邻里节正常举行，但户外摊位注意加固棚架，雨后注意用电安全。" },
          { sender: "马姐", avatar: "majie", text: "今天真是涨知识了：健康谣言吓胃口，假通知吓钱包，假预警吓全群。" },
          { sender: "提示", type: "sys", text: "✅ 成功拦下气象谣言，邻里节保住了！" },
        ],
        badge: "邻里节真相守护者",
      },
    },
  },

  // 每一关的群聊开场（图片消息由 playScript 按 imageKey 渲染）
  levelOpenings: {
    2: [
      {
        sender: "老周",
        avatar: "laozhou",
        text: "大家看这个！街道发紧急通知了，说邻里节所有摊位必须交 300 元“统一燃气安全押金”，不交不能开火。",
        delay: 0,
      },
      {
        sender: "老周",
        avatar: "laozhou",
        type: "image",
        imageKey: "tongzhi",
        action: "inspect",
        caption: "街道紧急通知",
        delay: 2000,
      },
      {
        sender: "刘阿姨",
        avatar: "liuayi",
        text: "那糖水摊要不要交？我们广场舞队不碰燃气，应该没事吧？",
        delay: 4000,
      },
      {
        sender: "小陈",
        avatar: "xiaochen",
        text: "我怎么没在社区工作群看到？而且通知里写的是“各固定餐饮门店”，我们这是临时摊位啊。",
        delay: 6000,
      },
      {
        sender: "马姐",
        avatar: "majie",
        text: "可是它看起来好正式，还有红头和章呢！",
        delay: 8000,
      },
    ],
    3: [
      {
        sender: "刘阿姨",
        avatar: "liuayi",
        text: "紧急！市气象台内部消息，今晚 10 点咱们区有 12 级龙卷风加冰雹，地铁停运，超市关门，邻里节取消！",
        delay: 0,
      },
      {
        sender: "刘阿姨",
        avatar: "liuayi",
        type: "image",
        imageKey: "jietu",
        action: "inspect",
        caption: "内部气象预警",
        delay: 2000,
      },
      {
        sender: "老周",
        avatar: "laozhou",
        text: "啊？那我的烧烤炉还加固不加固？不加固怕吹跑，加固了又像白忙。",
        delay: 4000,
      },
      {
        sender: "马姐",
        avatar: "majie",
        text: "我刚让女儿把桌子都搬回去了，结果她说是真的吗？",
        delay: 6000,
      },
      {
        sender: "小陈",
        avatar: "xiaochen",
        text: "我这也没收到正式预警。截图上写“看完删”，这也太像谣言了。",
        delay: 8000,
      },
      {
        sender: "王叔叔",
        avatar: "wang",
        text: "气象预警还能是内部的？天气预报不是应该公开发吗？",
        delay: 10000,
      },
    ],
  },

  // ============================================================
  // 通关结算
  // ============================================================
  finalCertificate: {
    title: "🎉 成功通关！🎉",
    subtitle: "破除了邻里节的谣言，你们过了一个很开心的邻里节~",
  },
};
