// 全局游戏进度：localStorage 持久化 + 关卡卡片数据
// 对应原 src/composables/useGameProgress.js

const STORAGE_KEY = "truth-magnifier-standalone-progress";

// 经典脚本：资源路径相对于站点根目录（所有 HTML 页面均位于根目录）
const game1TitleImg = "assets/common/game1_title.png";
const game2TitleImg = "assets/common/game2_title.png";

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
      desc: "今天是周末，你正准备睡个懒觉，突然手机狂震，家族群里消息像连珠炮一样弹出来——你必须在他们受骗前，逐一击破这些骗局。",
      status: "active",
      tags: ["AI图片识别", "钓鱼网站辨认", "共享屏幕诈骗"],
      cards: [
        {
          title: "绝不共享屏幕",
          content:
            "官方客服绝不会要求你使用外部会议软件进行“屏幕共享”。一旦开启，你的验证码和密码将完全透明！",
        },
        {
          title: "没有所谓的安全账户",
          content: "没有任何转入“安全账户”或“验资账户”的操作。",
        },
        {
          title: "警惕奇怪域名",
          content:
            "正规域名不会包含 free、xyz、vip 等后缀。点击链接前，务必仔细核对域名。",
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
      desc: "本是家长里短的小区业主群，藏着冒充张阿姨的骗子，虚假推文藏着钓鱼陷阱,快来帮妈妈识破骗局！",
      status: "active",
      tags: ["隐私防护", "权限管理", "数据安全"],
      cards: [
        {
          title: "最小权限原则",
          content:
            "APP 申请的权限必须与其核心功能直接相关。例如，一个手电筒APP如果申请“通讯录”权限，请果断拒绝！",
        },
        {
          title: "警惕剪贴板读取",
          content:
            "许多APP在启动时会偷偷读取你的剪贴板，这可能泄露你刚刚复制的密码、身份证号或私人地址。",
        },
      ],
    },
    {
      id: "game3",
      title: "神奇理疗仪",
      icon: "",
      time: "4 分钟",
      level: 3,
      titleImg: "",
      iconImg: "",
      desc: "幸福银发大学群里，刘姨转发了“量子暗物质太赫兹理疗仪”的爆款文章，大家被“照一照，高血压糖尿病全跑掉”的神器吸引，纷纷准备团购。快帮叔叔阿姨们拆穿这场养生骗局！",
      status: "active",
      tags: ["健康号主体", "广告红线", "专利与器械核查"],
      cards: [
        {
          title: "健康号先看主体",
          content:
            "看到“养生堂”“健康研究院”这类名字，不要先信。要看公众号主体类型、认证信息、名称变更记录和发布内容是否专业。",
        },
        {
          title: "伪科学缝合怪",
          content:
            "把量子、暗物质、太赫兹、自愈力等词堆在一起，却没有明确证据和作用机制，往往是用科学词汇包装营销话术。",
        },
        {
          title: "警惕疗效承诺",
          content:
            "“包治”“根治”“全跑掉”“一个疗程见效”等说法，是健康广告中的高风险表达。身体问题应咨询正规医疗机构。",
        },
        {
          title: "患者案例不能当证据",
          content:
            "“别人用了有效”不等于产品对所有人有效，更不能证明产品有治疗作用。个人隐私案例还可能是编造或拼接的。",
        },
        {
          title: "专利不等于疗效",
          content:
            "有专利号不等于产品被国家认证有效。要看专利类型、专利名称、专利权人和保护内容。",
        },
        {
          title: "外观设计专利",
          content:
            "外观设计专利只保护产品形状、图案、色彩等外观美感设计，不保护治疗效果，也不代表技术先进。",
        },
        {
          title: "查专利认准官方平台",
          content:
            "专利查询应使用国家知识产权局专利检索及分析系统，不要去代办专利、包通过、领补贴的广告网站。",
        },
        {
          title: "械字号",
          content:
            "医疗器械注册信息应在国家药监局官网查询。查不到、产品名不一致、适用范围不一致，都不能当作购买依据。",
        },
        {
          title: "注册证不是万能背书",
          content:
            "即使产品有注册证，也要看批准的适用范围。不能因为有一串编号，就相信它能治高血压、糖尿病等所有疾病。",
        },
      ],
    },
    {
      id: "game4",
      title: "邻里节风波",
      icon: "",
      time: "4 分钟",
      level: 3,
      titleImg: "",
      iconImg: "",
      desc: "梧桐里邻里节准备开张，群里却突然冒出“食物相克表”“街道紧急收费通知”“气象台内部龙卷风预警”。作为群里的年轻志愿者，你要在大家把摊位、钱包和活动计划全部搞乱之前，找出消息里的问题，并用大家能接受的方式提醒他们。",
      status: "active",
      tags: ["健康谣言识别", "假政策通知", "气象预警核查", "理性辟谣"],
      cards: [
        {
          title: "健康谣言的“恐吓套装”",
          content: "“一口致癌”“绝对中毒”“关键时刻保命”这类表达，常常故意制造恐慌。判断是否可信，要看有没有权威来源、剂量条件、适用人群和科学解释。",
        },
        {
          title: "食物相克别轻信",
          content: "不能仅凭一张“食物相克表”判断饮食安全。普通食物搭配是否健康，要看总体饮食结构、摄入量和个体情况。",
        },
        {
          title: "假通知常缺公文要素",
          content: "正规政策通知一般有明确发布机关、文件名称、文号、发布日期、适用范围和官方原文。只有截图、没有来源的通知要谨慎。",
        },
        {
          title: "警惕“红头截图”",
          content: "红头、公章、紧急语气都不能证明通知真实。尤其涉及交钱、登记、处罚时，必须通过官网、官方群或服务窗口核实。",
        },
        {
          title: "气象预警不是“内部消息”",
          content: "公共气象预警需要公开发布。看到“内部通知、看完删除”的天气消息，要先查气象局官网、官方政务号或权威媒体。",
        },
        {
          title: "预警颜色有顺序",
          content: "常见气象预警颜色包括蓝、黄、橙、红，通常表示由低到高的预警等级。截图里如果颜色、等级、描述混乱，可信度很低。",
        },
        {
          title: "辟谣别只会说“假的”",
          content: "有效辟谣三步：先说结论，再指出具体疑点，最后告诉大家可以查哪里、怎么做。这样更容易被接受。",
        },
      ],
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
