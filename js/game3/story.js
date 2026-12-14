// game3 剧本数据（《真相放大镜》第三关 · 神奇理疗仪）
// 依赖 js/game3/assets.js（先于本文件加载）

const GAME_STORY = {
  title: "幸福银发大学(31)",

  // ============================================================
  // 第 0 幕：开场群聊（每条消息间隔 2 秒）
  // ============================================================
  opening: [
    {
      sender: "刘姨",
      avatar: "aunt",
      type: "share",
      action: "open-article",
      title:
        "最新突破！诺贝尔奖团队研发“量子暗物质太赫兹理疗仪”，每天照一照，高血压糖尿病全跑掉！",
      desc: "量子能量直达细胞深处，暗物质波激活自愈力，太赫兹技术打通经络",
      cover: ASSETS.COVERS.article_cover,
      source: "康寿养生堂",
      delay: 0,
    },
    {
      sender: "刘姨",
      avatar: "aunt",
      text: "家人们，这个太神奇了！我准备买一个，我和老伴一起用，大家看看！",
      delay: 2000,
    },
    {
      sender: "梅姨",
      avatar: "aunt_zhang",
      text: "我看还有患者前后对比图，效果真不错！",
      delay: 4000,
    },
    {
      sender: "老周",
      avatar: "uncle",
      text: "多少钱？有的话我也来一个！",
      delay: 6000,
    },
    {
      sender: "刘姨",
      avatar: "aunt",
      text: "客服说今天团购价 1980，明天就恢复 3980 了！",
      delay: 8000,
    },
  ],

  // ============================================================
  // 开场分支：末条消息 2 秒后弹出
  // ============================================================
  openingChoice: {
    title: "大家都有点心动，此时你：",
    options: [
      { label: "买！这种高科技错过就没了！", value: "buy" },
      { label: "先别急，咱们先仔细看一看", value: "wait" },
    ],
  },
  // 分支 A（冲动线）
  openingBuy: {
    failTitle: "上当受骗了！",
    failText:
      "大家团购了“量子理疗仪”，结果用了一个月，除了钱包变瘦，血压和血糖一点没变。客服还从“健康顾问”变成了“已读不回”。",
    chat: [
      {
        sender: "我",
        avatar: "me",
        text: "买！这种高科技错过就没了！",
        isMe: true,
        extraClass: "fail-msg",
      },
      {
        sender: "老周",
        avatar: "uncle",
        text: "好嘞，我先把专利号发群里，大家准备下单！",
        extraClass: "fail-msg",
      },
    ],
  },
  // 分支 B（核查线）
  openingWait: [
    { sender: "我", avatar: "me", text: "别急，咱们先看看", isMe: true },
    { sender: "我", avatar: "me", text: "真有这么神奇的理疗仪吗？", isMe: true },
  ],

  // ============================================================
  // 环节一：文章分词 + 公众号主体
  // 正文用 [[id|文字]] 标记可点词，由 main.js 解析渲染
  // ============================================================
  article: {
    title:
      "最新突破！诺贝尔奖团队研发“量子暗物质太赫兹理疗仪”，每天照一照，高血压糖尿病全跑掉！",
    source: "康寿养生堂",
    time: "2026年9月28日 11:56",
    body:
      "本产品由[[nobel|诺贝尔奖团队]]倾力研发，采用颠覆性的[[quantum|量子]]技术与[[dark|暗物质]]波，能够[[cell|直达细胞深处]]，" +
      "又通过[[thz|太赫兹]]共振[[meridian|打通经络]]，激活人体[[heal|自愈力]]。每天照一照，高血压、糖尿病、失眠、颈椎病全跑掉！<br>" +
      `<img class="article-inline-img article-cover-img" src="${ASSETS.IMAGES.liliaoyi}" alt="量子暗物质太赫兹理疗仪" />` +
      `<div class="article-inline-text"><br>罗伯特·科赫·琼斯博士 （Dr. Robert Koch Jones）为本产品研发第一负责人，曾获“联合国世界卫生组织（WHO）人类健康突出贡献金奖”；“国际皇家医学科学院（IRMS）终身成就勋章”；“21世纪量子生物医学与靶向理疗杰出贡献奖”；“美国哈佛国际传统医学院荣誉博士及终身成就奖”；“全球慢性病与疑难杂症康复工程突出贡献人物”；“国际风湿骨病与疼痛防治联合会首席专家金奖”；“亚太地区世界卫生交流协会特聘专家金杯奖”。</div>` +
      `<img class="article-inline-img" src="${ASSETS.IMAGES.zhuanjia}" alt="专家介绍图" />` +
      `<div class="article-inline-text">患者罗阿姨曾是高血压患者，在使用了两个月量子暗物质太赫兹理疗仪后，血压逐渐趋于平稳。</div>` +
      `<img class="article-inline-img" src="${ASSETS.IMAGES.duibi}" alt="患者使用前后对比图" />` +
      "<br>限时特惠，前 100 名再送价值 998 元能量手环！<br>" ,
    words: {
      nobel: { tip: "✅ “诺贝尔奖团队”：诺奖得主姓名呢？团队单位呢？什么都没说。" },
      quantum: { tip: "✅ “量子”是物理学概念，不能因为听起来高级，就被拿来包装保健产品。" },
      dark: { tip: "✅ “暗物质”是宇宙学概念，目前人类还没搞明白它是什么，更不能随便拿来治病。" },
      cell: { tip: "✅ “直达细胞深处”听起来很厉害，但没有检测数据、作用机制和证据，属于营销话术。" },
      thz: { tip: "✅ “太赫兹”是一种电磁波，常见于安检、科研等场景，不等于家用治病神器。" },
      meridian: { tip: "✅ “打通经络”被滥用成万能广告词，不能证明产品有治疗效果。" },
      heal: { tip: "✅ “自愈力”含糊其辞，无法验证，是伪科学广告常见的模糊词。" },
    },
    allDoneHint:
      "当一篇养生文章把多个前沿科学词汇堆在一起，却没有清晰证据和官方来源时，就很可能是“伪科学缝合怪”！点击公众号名称，去看看发布主体吧~",
  },

  oa: {
    name: "康寿养生堂",
    intro: "每日分享养生妙招，健康生活从你我做起",
    region: "广东",
    about: [
      { label: "公众号 ID", value: "gh_kangshou888" },
      { label: "主体类型", value: "个人", key: true, action: "to-quiz", quiz: "L1_subject" },
      { label: "认证信息", value: "无" },
    ],
    nameRecords: [
      "2026年03月01日  “小朱好物日记” 更名为 “康寿养生堂”",
      "2024年11月12日  注册 “小朱好物日记”",
    ],
  },

  // 第一关答对过渡剧情
  level1BadgeChat: [
    {
      sender: "我",
      isMe: true,
      text: "这个“康寿养生堂”的主体类型是个人，原来叫“小朱好物日记”，没有任何医疗或专业认证。",
    },
    { sender: "刘姨", avatar: "aunt", text: "啊？我还以为是正规机构的公众号呢……" },
  ],

  // ============================================================
  // 环节二：识别健康广告“权威背书”套路
  // 流程：群聊开场 → 点 duibi 图框选 → 剧情 → 点 zhuanjia 图 → 多选题 → 剧情 → 收尾
  // ============================================================
  level2Opening: [
    {
      sender: "梅姨",
      avatar: "aunt_zhang",
      type: "image",
      action: "open-hotspot",
      hotspot: "duibi",
      image: ASSETS.IMAGES.duibi,
      caption: "患者使用前后对比图",
      delay: 0,
    },
    {
      sender: "梅姨",
      avatar: "aunt_zhang",
      text: "你们看，这个阿姨用了两个月，血压都稳了！",
      delay: 2000,
    },
  ],
  level2Hints: {
    duibi: "梅姨发来了理疗仪的疗效对比图，点击仔细看看吧~",
    zhuanjia: "老周发来了研制理疗仪的专家介绍图，点击仔细看看吧~",
  },
  // 框选对比图“血压文字”后的剧情：先揭穿对比图，再轮到老周发专家图
  level2AfterDuibi: [
    {
      sender: "我",
      isMe: true,
      text: "这个效果对比只是一张图，连血压都是直接文字打上去的，根本没有正规医疗机构提供的检查单！",
    },
    {
      sender: "老周",
      avatar: "uncle",
      text: "还有专家推荐呢！看这专家还有他获的奖，看着可专业了。",
    },
    {
      sender: "老周",
      avatar: "uncle",
      type: "image",
      action: "open-hotspot",
      hotspot: "zhuanjia",
      image: ASSETS.IMAGES.zhuanjia,
      caption: "专家介绍图",
    },
    {
      sender: "刘姨",
      avatar: "aunt",
      text: "客服说这是“权威专家团联合推荐”，名额有限。",
    },
  ],
  // 专家图多选核查题（逐项点击即时反馈）
  level2Multi: {
    title: "可以对这张专家介绍图进行怎样的操作检索（多选）？",
    image: ASSETS.IMAGES.zhuanjia,
    options: [
      { label: "使用专家的照片以图搜图", value: "reverse", correct: true },
      { label: "看照片里的背景是否专业，越像专家就越可信", value: "background", correct: false },
      { label: "看图中是否有明显的AI生成的破绽", value: "ai", correct: true },
      { label: "检索专家的姓名，看专家是否存在", value: "name", correct: true },
      { label: "数奖章数量，奖章越多说明专家越权威", value: "medal", correct: false },
      { label: "检索奖项，看奖项是否存在", value: "award", correct: true },
      { label: "看图片清不清楚，越高清说明专家越权威", value: "clear", correct: false },
    ],
  },
  // 多选全部正确后的剧情
  level2MultiCorrect: [
    {
      sender: "我",
      isMe: true,
      text: "这张专家照片看不出什么破绽......但也说明不了是不是真实的照片，现在AI做的图片太真了！",
    },
    {
      sender: "我",
      isMe: true,
      text: "我拿专家的图片去以图搜图，再检索他的名字，都查无此人！",
    },
    {
      sender: "我",
      isMe: true,
      text: "还有这一堆奖项，全是胡编乱造的，根本就没有这些奖！",
    },
    { sender: "梅姨", avatar: "aunt_zhang", text: "😱居然全是假的！" },
  ],
  level2End: [
    { sender: "刘姨", avatar: "aunt", text: "经过小澄这么一说，感觉这些图片确实都没啥可信度" },
    { sender: "梅姨", avatar: "aunt_zhang", text: "乍一看挺唬人的" },
    { sender: "老周", avatar: "uncle", text: "现在是不是觉得祛魅了？" },
    { sender: "刘姨", avatar: "aunt", text: "老周你还挺赶潮流，祛魅都知道" },
    { sender: "老周", avatar: "uncle", text: "😀我也要做时代的弄潮儿~" },
  ],

  // ============================================================
  // 环节三：拆穿“国家专利”与“械字号”魔术
  // ============================================================
  level3Opening: [
    {
      sender: "老周",
      avatar: "uncle",
      text: "但是人家包装盒上印着专利号和器械号呢！",
      delay: 0,
    },
    {
      sender: "老周",
      avatar: "uncle",
      type: "image",
      action: "open-photo",
      image: ASSETS.IMAGES.liliaoyi,
      caption: "理疗仪包装盒",
      delay: 2000,
    },
    {
      sender: "刘姨",
      avatar: "aunt",
      text: "对啊，有国家专利号，肯定是国家认可的！",
      delay: 4000,
    },
    {
      sender: "梅姨",
      avatar: "aunt_zhang",
      text: "哎哟，械字号也有呢，这应该靠谱吧？",
      delay: 6000,
    },
    {
      sender: "我",
      avatar: "me",
      isMe: true,
      text: "专利和械字号不能只看盒子上印了什么",
      delay: 8000,
    },
    {
      sender: "我",
      avatar: "me",
      isMe: true,
      text: "得去官方平台核实才行！",
      delay: 10000,
    },
  ],
  // 题目一答对后剧情（含专利截图）
  level3Correct: [
    { sender: "我", isMe: true, text: "查专利要去国家知识产权局官方专利检索系统" },
    { sender: "我", isMe: true, text: "是由国家知识产权局主办并维护的官方专利信息服务平台" },
    { sender: "我", isMe: true, text: "而且是免费的！" },
    { sender: "老周", avatar: "uncle", text: "学到了，我去这个平台找找这个专利看看" },
    {
      sender: "老周",
      avatar: "uncle",
      type: "image",
      action: "open-patent",
      hotspot: "zhuanli",
      image: ASSETS.IMAGES.patent,
      caption: "专利检索截图",
    },
    { sender: "老周", avatar: "uncle", text: "查到了，真的有！" },
    { sender: "老周", avatar: "uncle", text: "这理疗仪靠谱！" },
  ],
  level3HotspotHint: "去看看老周发来的图片吧~",
  // 题目二/三答对后群聊说明
  level3AfterWhat: [
    {
      sender: "我",
      isMe: true,
      text: "我看了一下截图，这个专利的类型是外观设计。它只说明盒子外观被保护，跟能不能治病没关系。",
    },
    {
      sender: "我",
      isMe: true,
      text: "它只说明盒子外观设计被保护，跟能不能治病没关系。",
    },
    { sender: "我", isMe: true, text: "它只保护包装盒的外观设计，跟理疗效果没有一点关系" },
    { sender: "老周", avatar: "uncle", text: "啊？我以为是产品技术获得国家认证呢……" },
    { sender: "梅姨", avatar: "aunt_zhang", text: "白高兴了......" },
    { sender: "梅姨", avatar: "aunt_zhang", text: "那“器械号”呢，这个要怎么查？" },
  ],
  // 题目三（药监局平台）答对后剧情
  level3DeviceCorrect: [
    { sender: "我", isMe: true, text: "器械注册编号要去国家药监局官网查。" },
    {
      sender: "我",
      isMe: true,
      type: "image",
      action: "open-photo",
      image: ASSETS.IMAGES.device,
      caption: "国家药监局查询结果",
    },
    { sender: "我", isMe: true, text: "这个器械号是假的！" },
    { sender: "我", isMe: true, text: "根本没有注册信息！" },
  ],
  // 第三关收尾
  level3End: [
    { sender: "刘姨", avatar: "aunt", text: "唉，居然是骗人的" },
    { sender: "刘姨", avatar: "aunt", text: "我们差点就上当受骗了！" },
    { sender: "老周", avatar: "uncle", text: "是啊，多亏了小澄" },
    { sender: "老周", avatar: "uncle", text: "要不然我看到盒子上的专利号和器械号就直接买了" },
    { sender: "梅姨", avatar: "aunt_zhang", text: "可不是嘛，我看还有这么厉害的专家" },
    { sender: "梅姨", avatar: "aunt_zhang", text: "要不是小澄帮我们看清了骗局" },
    { sender: "梅姨", avatar: "aunt_zhang", text: "我们怕是要给骗子交学费咯！🤭" },
  ],

  // ============================================================
  // 选择题配置
  // fail：答错时弹失败窗（用于 L3_platform / L3_device）
  // ============================================================
  quizzes: {
    L1_subject: {
      title: "这家公众号的主体是个人，个人公众号代表什么？",
      options: [
        { label: "正规医院或医疗机构官方账号", value: "A" },
        { label: "高校、科研院所等科研机构官方账号", value: "B" },
        {
          label: "以个人身份注册或运营的账号，不能直接等同于认证的机构官方账号",
          value: "C",
        },
        { label: "医药企业官方认证账号", value: "D" },
      ],
      correct: "C",
      wrongHint: "再想想~“个人公众号”的意思该怎么理解呢？",
      explain:
        "以个人身份注册或运营的账号，不等于经过认证的机构官方账号。这篇讲医疗健康的文章，发布者只是“个人”主体，没有医疗机构、医生或医药企业认证，却天天发疗效内容，这就是一个巨大的危险信号。健康类信息，不能只看账号名字像不像“养生堂”，更要看主体和认证。",
    },
    L3_platform: {
      title: "你准备去哪个官方平台查询专利信息？",
      options: [
        { label: "XX专利快速查询网", value: "A" },
        { label: "国家知识产权局专利检索及分析系统", value: "B" },
        { label: "国际专利认证中心", value: "C" },
      ],
      correct: "B",
      hint: "💡 提示：负责专利的国家机构应该是知识产权局吧？",
      wrongHint: "选错啦，请重新选择官方平台。",
      fail: {
        A: {
          title: "上当受骗了！",
          text: "你打开“XX专利快速查询网”，首页全是“代办专利，包通过，快速拿证”的广告。这不像官方查询平台，更像代办引流网站。你没能有效劝阻住大家，大家还是兴冲冲买了所谓神奇的理疗仪，结果用了一个月，除了钱包变瘦，血压和血糖一点没变。客服还从“健康顾问”变成了“已读不回”。",
        },
        C: {
          title: "上当受骗了！",
          text: "你刚点进去，就弹出“输入编号领取专利补贴”的窗口。这看起来不是查专利，是想办法让你留信息。你没能有效劝阻住大家，大家还是兴冲冲买了所谓神奇的理疗仪，结果用了一个月，除了钱包变瘦，血压和血糖一点没变。客服还从“健康顾问”变成了“已读不回”。",
        },
      },
    },
    L3_type: {
      title: "专利截图中显示的是“外观设计产品”，这说明该专利是什么类型的专利？",
      options: [
        { label: "发明专利", value: "A" },
        { label: "实用新型专利", value: "B" },
        { label: "外观设计专利", value: "C" },
      ],
      correct: "C",
      wrongHint: "再想想~“外观设计产品”的意思该怎么理解呢？",
      explain:
        "截图中写的是“外观设计产品”“设计要点在于形状”，这些都是外观设计专利的表述。外观设计专利只保护产品“长什么样”，跟能不能治病没有关系。",
    },
    L3_what: {
      title: "“外观设计专利”是什么意思呢？",
      options: [
        { label: "专利的技术效果通过国家认证", value: "A" },
        { label: "专利技术非常先进", value: "B" },
        { label: "保护专利产品的形状、图案和色彩设计", value: "C" },
      ],
      correct: "C",
      wrongHint: "再想想~ 外观设计，重点在“外观”两个字上。",
      explain:
        "外观设计专利只保护产品的形状、图案、色彩等外观美感设计，不证明产品能治病，也不证明技术先进。商家把“外观设计专利”印在包装上，暗示“国家认证了疗效”，是典型的偷换概念。",
    },
    L3_device: {
      title: "“器械号”要去哪个官方平台查呢？",
      options: [
        { label: "全国医疗器械查询网", value: "A" },
        { label: "国家药品监督管理局官网医疗器械查询", value: "B" },
        { label: "健康养生认证中心", value: "C" },
      ],
      correct: "B",
      hint: "💡 提示：查医疗器械的正规注册信息，得去国家药品监督管理局官网哦~",
      wrongHint: "选错啦，请重新选择官方平台。",
      fail: {
        A: {
          title: "上当受骗了！",
          text: "你打开这个网站，首页写着“代办医疗器械注册证，包过审”。这不是官方查询平台。你没能有效劝阻住大家，大家还是兴冲冲买了所谓神奇的理疗仪，结果用了一个月，除了钱包变瘦，血压和血糖一点没变。客服还从“健康顾问”变成了“已读不回”。",
        },
        C: {
          title: "上当受骗了！",
          text: "你输入编号后，它弹出了“领取理疗课程”的窗口。这明显是卖课引流，不是官方查询。你没能有效劝阻住大家，大家还是兴冲冲买了所谓神奇的理疗仪，结果用了一个月，除了钱包变瘦，血压和血糖一点没变。客服还从“健康顾问”变成了“已读不回”。",
        },
      },
    },
  },

  finalCertificate: {
    title: "银发群真相守护者",
    subtitle: "守住了叔叔阿姨们的钱包，也让他们看清了理疗仪骗局的真相！",
    lines: [
      "查账号主体，别被健康号名字带偏。",
      "看广告红线，警惕“包治根治、患者案例证明疗效”。",
      "核专利类型与药监注册，认准国家知识产权局和国家药监局官方平台。",
    ],
    footer: "数字素养，从社区群、家庭群、养生群开始。",
  },
};
